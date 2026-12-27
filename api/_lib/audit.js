import crypto from 'node:crypto';
import { listJson, saveJson } from './store.js';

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
  const kind = event.kind === 'vacation' ? 'vacation' : 'time';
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

/** Hängt einen neuen, unveränderlichen Protokolleintrag an. */
export async function appendAuditEvent(event) {
  const record = sanitizeAuditEvent({
    ...event,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  await saveJson(`${PREFIX}${record.createdAt.replace(/[:.]/g, '-')}-${record.id}.json`, record);
  return record;
}

/** Lädt das Protokoll – neueste Einträge zuerst, optional gefiltert. */
export async function listAuditEvents({ limit = 100, employeeId = null, kind = null } = {}) {
  const loaded = await listJson(PREFIX);
  let events = loaded
    .map((entry) => sanitizeAuditEvent(entry.data))
    .filter((event) => event && event.id);
  if (typeof employeeId === 'string' && employeeId) {
    events = events.filter((event) => event.employeeId === employeeId);
  }
  if (kind === 'time' || kind === 'vacation') {
    events = events.filter((event) => event.kind === kind);
  }
  events.sort(
    (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)),
  );
  const safeLimit = Math.min(MAX_AUDIT_EVENTS, Math.max(1, Math.trunc(Number(limit) || 100)));
  return events.slice(0, safeLimit);
}
