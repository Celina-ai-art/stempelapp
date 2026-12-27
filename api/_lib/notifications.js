import crypto from 'node:crypto';
import { isValidRequestId, listJson, loadJson, saveJson } from './store.js';

const PREFIX = 'notifications/';
export const NOTIFICATION_TYPES = [
  'vacation-requested',
  'vacation-approved',
  'vacation-rejected',
  'vacation-withdrawn',
  'time-corrected',
];

function notificationBoxPath(userId) {
  return `notification-box/${userId}.json`;
}

const MAX_BOX_ITEMS = 150;

function sortNewest(items) {
  return [...items].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/**
 * Benachrichtigungen eines Kontos liegen gemeinsam in EINER Box-Datei.
 * Damit kostet das regelmäßige Abfragen nur noch 1 `get` statt `list` + N `get`.
 * Beim ersten Zugriff werden vorhandene Einzel-Benachrichtigungen übernommen.
 */
async function readNotificationBox(userId) {
  const doc = await loadJson(notificationBoxPath(userId));
  if (doc && Array.isArray(doc.items)) return doc.items;
  const legacy = await listJson(`${PREFIX}${userId}/`);
  const items = legacy
    .map((entry) => entry.data)
    .filter((item) => item && item.userId === userId && isValidRequestId(item.id));
  const trimmed = sortNewest(items).slice(0, MAX_BOX_ITEMS);
  await saveJson(notificationBoxPath(userId), { version: 1, items: trimmed });
  return trimmed;
}

async function writeNotificationBox(userId, items) {
  const trimmed = sortNewest(items).slice(0, MAX_BOX_ITEMS);
  await saveJson(notificationBoxPath(userId), { version: 1, items: trimmed });
}

/** Sichtbare Felder einer Benachrichtigung – ohne fremde Benutzer-IDs. */
export function sanitizeNotification(item) {
  const type = NOTIFICATION_TYPES.includes(item.type) ? item.type : 'vacation-requested';
  return {
    id: item.id,
    type,
    title: typeof item.title === 'string' ? item.title : 'Benachrichtigung',
    message: typeof item.message === 'string' ? item.message : '',
    link: typeof item.link === 'string' && item.link.startsWith('/') ? item.link : '/abwesenheiten',
    requestId: typeof item.requestId === 'string' ? item.requestId : null,
    createdAt: item.createdAt,
    readAt: typeof item.readAt === 'string' ? item.readAt : null,
  };
}

/** 28.–30. Dez. 2026 – kompakte Datumsangabe für Benachrichtigungen. */
export function formatVacationRange(startDate, endDate) {
  const parse = (value) => {
    const [year, month, day] = String(value ?? '').split('-').map(Number);
    if (!year || !month || !day) return null;
    const date = new Date(Date.UTC(year, month - 1, day, 12));
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const start = parse(startDate);
  const end = parse(endDate);
  if (!start || !end) return `${startDate ?? ''} – ${endDate ?? ''}`.trim();
  const dayMonth = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const year = new Intl.DateTimeFormat('de-DE', { year: 'numeric', timeZone: 'UTC' });
  if (startDate === endDate) return `${dayMonth.format(start)} ${year.format(start)}`;
  if (start.getUTCFullYear() === end.getUTCFullYear()) {
    return `${dayMonth.format(start)}–${dayMonth.format(end)} ${year.format(end)}`;
  }
  return `${dayMonth.format(start)} ${year.format(start)}–${dayMonth.format(end)} ${year.format(end)}`;
}

export async function createNotification(userId, data) {
  if (!isValidRequestId(userId)) return null;
  const nowIso = new Date().toISOString();
  const item = {
    id: crypto.randomUUID(),
    userId,
    type: NOTIFICATION_TYPES.includes(data?.type) ? data.type : 'vacation-requested',
    title: typeof data?.title === 'string' ? data.title.slice(0, 120) : 'Benachrichtigung',
    message: typeof data?.message === 'string' ? data.message.slice(0, 500) : '',
    link: typeof data?.link === 'string' && data.link.startsWith('/') ? data.link.slice(0, 200) : '/abwesenheiten',
    requestId: typeof data?.requestId === 'string' ? data.requestId : null,
    createdAt: nowIso,
    readAt: null,
  };
  const current = await readNotificationBox(userId);
  await writeNotificationBox(userId, [item, ...current]);
  return sanitizeNotification(item);
}

export async function listNotifications(userId) {
  if (!isValidRequestId(userId)) return [];
  const items = await readNotificationBox(userId);
  return sortNewest(items).map(sanitizeNotification);
}

export async function markNotificationRead(userId, id) {
  if (!isValidRequestId(userId) || !isValidRequestId(id)) return null;
  const items = await readNotificationBox(userId);
  const existing = items.find((entry) => entry.id === id && entry.userId === userId);
  if (!existing) return null;
  if (!existing.readAt) {
    existing.readAt = new Date().toISOString();
    await writeNotificationBox(userId, items);
  }
  return sanitizeNotification(existing);
}

export async function markAllNotificationsRead(userId) {
  if (!isValidRequestId(userId)) return 0;
  const items = await readNotificationBox(userId);
  const nowIso = new Date().toISOString();
  let updated = 0;
  for (const item of items) {
    if (!item.userId || item.userId !== userId || item.readAt) continue;
    item.readAt = nowIso;
    updated += 1;
  }
  if (updated > 0) await writeNotificationBox(userId, items);
  return updated;
}
