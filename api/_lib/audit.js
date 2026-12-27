import crypto from 'node:crypto';
import { listJson, loadJson, saveJson } from './store.js';

/**
 * Zentrales Änderungsprotokoll („alles wird dokumentiert“): Jede Korrektur an
 * Zeiten und jede Urlaubsentscheidung der Arbeitgeber:in (Studioleitung) wird
 * als eigener Eintrag im privaten Blob-Store abgelegt.
 */
const PREFIX = 'audit-log/';
export const MAX_AUDIT_EVENTS = 200;

/** Sichtbare, vollständig normalisierte Form eines Protokolleintrags. */
export function sanitizeAuditEvent(event) {
  if (!event || typeof event !== 'object') return null;
  const kind = event.kind === 'vacation' || event.kind === 'team' ? event.kind : 'time';
  return {
    id: typeof event.id === 'string' ? event.id : '',
    kind,
    action: typeof event.action === 'string' ? event.action : 'update',
    createdAt: typeof event.createdAt === 'string' ? event.createdAt : new Date(0).toISOString(),
    actorId: typeof event.actorId === 'string' ? event.actorId : null,
    actorName: typeof event.actorName === 'string' && event.actorName ? event.actorName : 'Studioleitung',
    actorRole: typeof event.actorRole === 'string' ? event.actorRole : 'chef',
    employeeId: typeof event.employeeId === 'string' ? event.employeeId : null,
    employeeName: typeof event.employeeName === 'string' && event.employeeName ? event.employeeName : 'Unbekannt',
    entryId: typeof event.entryId === 'string' ? event.entryId : null,
    requestId: typeof event.requestId === 'string' ? event.requestId : null,
    reason: typeof event.reason === 'string' ? event.reason : '',
    before: event.before && typeof event.before === 'object' ? event.before : null,
    after: event.after && typeof event.after === 'object' ? event.after : null,
    removed: Array.isArray(event.removed) ? event.removed : [],
    summary: typeof event.summary === 'string' ? event.summary : '',
    detail: typeof event.detail === 'string' ? event.detail : '',
  };
}

const ROLLING_PATH = `${PREFIX}rolling.json`;

function sortEvents(items) {
  return [...items].sort(
    (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)),
  );
}

/**
 * Das Protokoll liegt in einer gemeinsamen Sammeldatei (die letzten 200 Ereignisse).
 * Lesen kostet nur 1 `get` statt `list` + vieler Einzeldateien. Beim ersten
 * Zugriff werden vorhandene Einzel-Logs einmalig zusammengeführt.
 */
async function readAuditLog() {
  const doc = await loadJson(ROLLING_PATH);
  if (doc && Array.isArray(doc.items)) {
    return sortEvents(doc.items.map(sanitizeAuditEvent).filter((event) => event && event.id));
  }
  const legacy = await listJson(PREFIX);
  const items = legacy
    .filter((entry) => entry.pathname !== ROLLING_PATH)
    .map((entry) => sanitizeAuditEvent(entry.data))
    .filter((event) => event && event.id);
  const sorted = sortEvents(items).slice(0, MAX_AUDIT_EVENTS);
  await saveJson(ROLLING_PATH, { version: 1, items: sorted });
  return sorted;
}

/** Hängt einen neuen, unveränderlichen Protokolleintrag an. */
export async function appendAuditEvent(event) {
  const record = sanitizeAuditEvent({
    ...event,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  const current = await readAuditLog();
  await saveJson(ROLLING_PATH, {
    version: 1,
    items: sortEvents([record, ...current]).slice(0, MAX_AUDIT_EVENTS),
  });
  return record;
}

/** Lädt das Protokoll – neueste Einträge zuerst, optional gefiltert. */
export async function listAuditEvents({ limit = 100, employeeId = null, kind = null } = {}) {
  let events = await readAuditLog();
  if (typeof employeeId === 'string' && employeeId) {
    events = events.filter((event) => event.employeeId === employeeId);
  }
  if (kind === 'time' || kind === 'vacation' || kind === 'team') {
    events = events.filter((event) => event.kind === kind);
  }
  const safeLimit = Math.min(MAX_AUDIT_EVENTS, Math.max(1, Math.trunc(Number(limit) || 100)));
  return events.slice(0, safeLimit);
}
