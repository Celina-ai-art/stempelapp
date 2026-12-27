import crypto from 'node:crypto';
import { appendAuditEvent } from './audit.js';
import { ApiError } from './errors.js';
import { createNotification } from './notifications.js';
import { isValidRequestId, loadJson, saveJson } from './store.js';

/**
 * Geräteunabhängige Zeiterfassung pro Konto:
 * - Jedes angemeldete Konto gleicht seine Einträge und Kategorien unter
 *   `timesheets/<userId>.json` ab (eigene GET/PUT-API mit Revisionsschutz).
 * - Die Arbeitgeber:in (Studioleitung) kann die Zeiten ihrer Mitarbeiter:innen
 *   über die Arbeitgeber-API korrigieren. Jede Korrektur erhöht die Revision,
 *   wird im Protokoll festgehalten und der Person in der App gemeldet.
 */
const PREFIX = 'timesheets/';
export const MAX_TIMESHEET_ENTRIES = 3000;
export const MAX_TIMESHEET_PROJECTS = 200;
export const MAX_ENTRY_MS = 24 * 60 * 60 * 1000;
export const MAX_NOTE_LENGTH = 280;
export const MAX_PROJECT_NOTE_LENGTH = 300;
export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 280;
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
export const PROJECT_COLORS = ['coral', 'sage', 'sun', 'sky', 'lilac', 'rose', 'teal', 'slate'];
const BERLIN_TIME_ZONE = 'Europe/Berlin';

function timesheetPath(userId) {
  return `${PREFIX}${userId}.json`;
}

function toIso(ms) {
  return new Date(ms).toISOString();
}

function parseTimestamp(value) {
  if (typeof value !== 'string' || !value) return NaN;
  return Date.parse(value);
}

function berlinDateKey(input) {
  const date = typeof input === 'number' ? new Date(input) : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  // en-CA liefert das ISO-nahe Format YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BERLIN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Kompakte, menschenlesbare Beschreibung eines Eintrags für Protokoll & Benachrichtigung. */
export function formatEntryForLog(entry) {
  if (!entry) return '—';
  const startMs = parseTimestamp(entry.start);
  if (!Number.isFinite(startMs)) return entry.type === 'break' ? 'Pause' : 'Arbeit';
  const dayFormat = new Intl.DateTimeFormat('de-DE', {
    timeZone: BERLIN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeFormat = new Intl.DateTimeFormat('de-DE', {
    timeZone: BERLIN_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });
  const startLabel = `${dayFormat.format(new Date(startMs))}, ${timeFormat.format(new Date(startMs))}`;
  const endMs = entry.end ? parseTimestamp(entry.end) : NaN;
  const endLabel = Number.isFinite(endMs) ? timeFormat.format(new Date(endMs)) : 'läuft';
  const kind = entry.type === 'break' ? 'Pause' : 'Arbeit';
  return `${kind} ${startLabel}–${endLabel}`;
}

/** Grund einer Korrektur – Pflicht, damit jede Änderung nachvollziehbar bleibt. */
export function normalizeReason(value) {
  const reason = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (reason.length < MIN_REASON_LENGTH) {
    throw new ApiError(400, 'Bitte gib einen Grund für die Änderung an (mindestens 3 Zeichen).');
  }
  if (reason.length > MAX_REASON_LENGTH) {
    throw new ApiError(400, `Der Grund darf höchstens ${MAX_REASON_LENGTH} Zeichen lang sein.`);
  }
  return reason;
}

function sanitizeProject(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ApiError(400, 'Ungültige Kategorie in den Zeiten.');
  }
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Kategorie-ID in den Zeiten.');
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  if (!name) throw new ApiError(400, 'Eine Kategorie in den Zeiten hat keinen Namen.');
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, MAX_PROJECT_NOTE_LENGTH) : '';
  const createdMs = parseTimestamp(raw.createdAt);
  return {
    id,
    name,
    note,
    color: PROJECT_COLORS.includes(raw.color) ? raw.color : 'slate',
    archived: raw.archived === true,
    createdAt: Number.isFinite(createdMs) ? toIso(createdMs) : new Date().toISOString(),
  };
}

/** Prüft und normalisiert einen einzelnen Zeiteintrag. */
export function sanitizeEntry(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ApiError(400, 'Ungültiger Zeiteintrag.');
  }
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Eintrags-ID.');
  const type = raw.type === 'break' ? 'break' : raw.type === 'work' ? 'work' : null;
  if (!type) throw new ApiError(400, 'Unbekannter Eintragstyp.');

  const startMs = parseTimestamp(raw.start);
  if (!Number.isFinite(startMs)) throw new ApiError(400, 'Bitte gib einen gültigen Beginn an.');
  let endMs = null;
  if (raw.end !== null && raw.end !== undefined) {
    endMs = parseTimestamp(raw.end);
    if (!Number.isFinite(endMs)) throw new ApiError(400, 'Bitte gib ein gültiges Ende an.');
    const duration = endMs - startMs;
    if (duration <= 0) throw new ApiError(400, 'Das Ende muss nach dem Beginn liegen.');
    if (duration > MAX_ENTRY_MS) throw new ApiError(400, 'Ein Eintrag darf höchstens 24 Stunden lang sein.');
    if (endMs > nowMs + FUTURE_TOLERANCE_MS) throw new ApiError(400, 'Das Ende darf nicht in der Zukunft liegen.');
  }
  if (startMs > nowMs + FUTURE_TOLERANCE_MS) throw new ApiError(400, 'Der Beginn darf nicht in der Zukunft liegen.');

  const note = typeof raw.note === 'string' ? raw.note.trim() : '';
  if (note.length > MAX_NOTE_LENGTH) {
    throw new ApiError(400, `Die Notiz darf höchstens ${MAX_NOTE_LENGTH} Zeichen lang sein.`);
  }

  let projectId = typeof raw.projectId === 'string' && raw.projectId ? raw.projectId : null;
  if (projectId && !isValidRequestId(projectId)) throw new ApiError(400, 'Ungültige Kategorie-ID.');
  if (type === 'break') projectId = null;

  let linkedWorkId =
    type === 'break' && typeof raw.linkedWorkId === 'string' && raw.linkedWorkId ? raw.linkedWorkId : null;
  if (linkedWorkId && !isValidRequestId(linkedWorkId)) linkedWorkId = null;

  const createdMs = parseTimestamp(raw.createdAt);
  const updatedMs = parseTimestamp(raw.updatedAt);
  return {
    id,
    type,
    start: toIso(startMs),
    end: endMs === null ? null : toIso(endMs),
    projectId,
    note,
    linkedWorkId,
    createdAt: Number.isFinite(createdMs) ? toIso(createdMs) : toIso(nowMs),
    updatedAt: Number.isFinite(updatedMs) ? toIso(updatedMs) : toIso(nowMs),
  };
}

/** Validiert den kompletten Zeitenstand eines Kontos (eigener Abgleich). */
export function sanitizeTimesheetInput(body, nowMs = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Ungültige Anfrage.');
  }
  if (!Array.isArray(body.entries) || !Array.isArray(body.projects)) {
    throw new ApiError(400, 'Ungültige Zeiten.');
  }
  if (body.entries.length > MAX_TIMESHEET_ENTRIES) throw new ApiError(400, 'Zu viele Zeiteinträge.');
  if (body.projects.length > MAX_TIMESHEET_PROJECTS) throw new ApiError(400, 'Zu viele Kategorien.');

  const entries = [];
  const entryIds = new Set();
  for (const raw of body.entries) {
    const entry = sanitizeEntry(raw, nowMs);
    if (entryIds.has(entry.id)) throw new ApiError(400, 'Doppelte Eintrags-ID.');
    entryIds.add(entry.id);
    entries.push(entry);
  }

  const projects = [];
  const projectIds = new Set();
  for (const raw of body.projects) {
    const project = sanitizeProject(raw);
    if (projectIds.has(project.id)) continue;
    projectIds.add(project.id);
    projects.push(project);
  }
  return { entries, projects };
}

/** Öffentliche Form eines Zeitenstands (ohne interne Besitzer-/Akteur-IDs). */
export function publicTimesheet(doc) {
  if (!doc) return null;
  return {
    revision: doc.revision,
    entries: doc.entries,
    projects: doc.projects,
    updatedAt: doc.updatedAt,
  };
}

export async function getTimesheet(userId) {
  if (!isValidRequestId(userId)) return null;
  const raw = await loadJson(timesheetPath(userId));
  if (!raw || !Array.isArray(raw.entries)) return null;
  return {
    userId,
    revision: Number.isInteger(raw.revision) && raw.revision > 0 ? raw.revision : 1,
    entries: raw.entries.filter((entry) => entry && typeof entry.id === 'string'),
    projects: Array.isArray(raw.projects) ? raw.projects.filter((project) => project && typeof project.id === 'string') : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : null,
  };
}

function parseRevision(value) {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isInteger(numeric) && numeric >= 0 ? numeric : null;
}

/**
 * Speichert den eigenen Zeitenstand. `baseRevision` muss zur aktuellen Revision
 * passen; sonst 409 mit dem aktuellen Stand (Konflikt auflösen).
 */
export async function saveTimesheet(userId, input, { baseRevision, actorId = null } = {}) {
  const current = await getTimesheet(userId);
  const currentRevision = current?.revision ?? 0;
  const expected = parseRevision(baseRevision);
  if (expected === null) throw new ApiError(400, 'Ungültige Anfrage.');
  if (expected !== currentRevision) {
    throw new ApiError(409, 'Die Zeiten wurden inzwischen geändert. Bitte lade den aktuellen Stand und versuche es erneut.', {
      conflict: true,
      timesheet: current ? publicTimesheet(current) : null,
    });
  }
  const next = {
    userId,
    revision: currentRevision + 1,
    entries: input.entries,
    projects: input.projects,
    updatedAt: new Date().toISOString(),
    updatedBy: actorId,
  };
  await saveJson(timesheetPath(userId), next);
  return next;
}

/** Kurzübersicht eines Zeitenstands für die Mitarbeiterliste der Arbeitgeber:in. */
export function summarizeTimesheet(userId, doc) {
  if (!doc) {
    return {
      userId,
      revision: 0,
      entryCount: 0,
      activeEntry: false,
      lastEntryDate: null,
      timesheetUpdatedAt: null,
    };
  }
  let lastEntryDate = null;
  let activeEntry = false;
  for (const entry of doc.entries) {
    const startMs = parseTimestamp(entry.start);
    if (!Number.isFinite(startMs)) continue;
    const key = berlinDateKey(startMs);
    if (!lastEntryDate || key > lastEntryDate) lastEntryDate = key;
    if (entry.end === null) activeEntry = true;
  }
  return {
    userId,
    revision: doc.revision,
    entryCount: doc.entries.length,
    activeEntry,
    lastEntryDate,
    timesheetUpdatedAt: doc.updatedAt,
  };
}

export async function listTimesheetSummaries(userIds) {
  const result = {};
  await Promise.all(
    userIds.map(async (userId) => {
      const doc = await getTimesheet(userId).catch(() => null);
      result[userId] = summarizeTimesheet(userId, doc);
    }),
  );
  return result;
}

/**
 * Wendet eine Korrektur (create/update/delete) auf einen Zeitenstand an –
 * ohne Speichern, damit die Logik einzeln testbar ist. Liefert den neuen
 * Stand sowie die Daten für Protokoll und Benachrichtigung.
 */
export function applyEntryCorrection(current, payload, nowMs = Date.now()) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(400, 'Ungültige Anfrage.');
  }
  const action = payload.action;
  if (action !== 'create' && action !== 'update' && action !== 'delete') {
    throw new ApiError(400, 'Unbekannte Aktion.');
  }
  const reason = normalizeReason(payload.reason);
  const existingEntries = Array.isArray(current?.entries) ? current.entries : [];
  const projects = Array.isArray(current?.projects) ? current.projects : [];
  const nowIso = toIso(nowMs);
  const projectIds = new Set(projects.map((project) => project.id));

  const validatePlacement = (draft, ignoreIds) => {
    if (draft.type === 'work' && draft.projectId && !projectIds.has(draft.projectId)) {
      throw new ApiError(400, 'Die gewählte Kategorie existiert nicht mehr.');
    }
    const ignored = new Set(ignoreIds);
    // Verknüpfte Pausen liegen absichtlich innerhalb ihres Arbeitsblocks und
    // zählen deshalb nicht als Überschneidung.
    for (const entry of existingEntries) {
      if (entry.type === 'break' && entry.linkedWorkId && entry.linkedWorkId === draft.id) ignored.add(entry.id);
    }
    const startMs = parseTimestamp(draft.start);
    const endMs = draft.end ? parseTimestamp(draft.end) : null;
    const draftEnd = endMs ?? nowMs;
    const conflict = existingEntries.find((entry) => {
      if (ignored.has(entry.id)) return false;
      const otherStart = parseTimestamp(entry.start);
      const otherEnd = entry.end ? parseTimestamp(entry.end) : nowMs;
      if (!Number.isFinite(otherStart) || !Number.isFinite(otherEnd)) return false;
      return startMs < otherEnd && draftEnd > otherStart;
    });
    if (conflict) {
      throw new ApiError(
        400,
        `Der Zeitraum überschneidet sich mit einem anderen Eintrag (${formatEntryForLog(conflict)}).`,
      );
    }
  };

  if (action === 'create') {
    const raw = payload.entry;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new ApiError(400, 'Bitte gib die Zeiten des neuen Eintrags an.');
    }
    const id = typeof raw.id === 'string' && isValidRequestId(raw.id) ? raw.id : crypto.randomUUID();
    if (existingEntries.some((entry) => entry.id === id)) {
      throw new ApiError(409, 'Diese Eintrags-ID gibt es bereits.');
    }
    const candidate = sanitizeEntry(
      { ...raw, id, linkedWorkId: null, createdAt: nowIso, updatedAt: nowIso },
      nowMs,
    );
    validatePlacement(candidate, []);
    return {
      entries: [...existingEntries, candidate],
      projects,
      event: {
        kind: 'time',
        action,
        entryId: candidate.id,
        reason,
        before: null,
        after: candidate,
        removed: [],
        summary: `Neuer Eintrag: ${formatEntryForLog(candidate)}`,
      },
    };
  }

  const entryId = typeof payload.entryId === 'string' ? payload.entryId : '';
  const existing = existingEntries.find((entry) => entry.id === entryId);
  if (!existing) throw new ApiError(404, 'Der Eintrag wurde nicht gefunden.');

  if (action === 'update') {
    const raw = payload.entry;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new ApiError(400, 'Bitte gib die geänderten Zeiten an.');
    }
    const keepLink = existing.type === 'break' && raw.type !== 'work' ? existing.linkedWorkId ?? null : null;
    const candidate = sanitizeEntry(
      { ...raw, id: existing.id, linkedWorkId: keepLink, createdAt: existing.createdAt, updatedAt: nowIso },
      nowMs,
    );
    const changed = ['type', 'start', 'end', 'projectId', 'note'].some(
      (key) => (existing[key] ?? null) !== (candidate[key] ?? null),
    );
    if (!changed) throw new ApiError(400, 'Es gibt keine Änderung zum Speichern.');
    validatePlacement(candidate, [existing.id]);
    return {
      entries: existingEntries.map((entry) => (entry.id === existing.id ? candidate : entry)),
      projects,
      event: {
        kind: 'time',
        action,
        entryId: existing.id,
        reason,
        before: existing,
        after: candidate,
        removed: [],
        summary: `Geändert: ${formatEntryForLog(existing)} → ${formatEntryForLog(candidate)}`,
      },
    };
  }

  // delete: Verknüpfte Pausen verschwinden wie in der App gemeinsam mit dem Arbeitsblock.
  const removedExtras = existingEntries.filter(
    (entry) => entry.type === 'break' && entry.linkedWorkId === existing.id,
  );
  const removedIds = new Set([existing.id, ...removedExtras.map((entry) => entry.id)]);
  const extraText =
    removedExtras.length > 0
      ? ` (inkl. ${removedExtras.length} verknüpfter Pause${removedExtras.length === 1 ? '' : 'n'})`
      : '';
  return {
    entries: existingEntries.filter((entry) => !removedIds.has(entry.id)),
    projects,
    event: {
      kind: 'time',
      action,
      entryId: existing.id,
      reason,
      before: existing,
      after: null,
      removed: removedExtras,
      summary: `Gelöscht: ${formatEntryForLog(existing)}${extraText}`,
    },
  };
}

/**
 * Korrektur durch die Arbeitgeber:in: prüft die Revision, speichert den neuen
 * Zeitenstand, schreibt das Protokoll und benachrichtigt die Mitarbeiter:in.
 */
export async function applyEmployerCorrection(actor, employee, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError(400, 'Ungültige Anfrage.');
  }
  const baseRevision = parseRevision(payload.baseRevision);
  if (baseRevision === null) throw new ApiError(400, 'Ungültige Anfrage.');
  const current = await getTimesheet(employee.id);
  const currentRevision = current?.revision ?? 0;
  if (baseRevision !== currentRevision) {
    throw new ApiError(409, 'Die Zeiten wurden inzwischen geändert. Bitte lade den aktuellen Stand neu.', {
      conflict: true,
      timesheet: current ? publicTimesheet(current) : null,
    });
  }

  const nowMs = Date.now();
  const result = applyEntryCorrection(current ?? { entries: [], projects: [] }, payload, nowMs);
  const next = {
    userId: employee.id,
    revision: currentRevision + 1,
    entries: result.entries,
    projects: result.projects,
    updatedAt: toIso(nowMs),
    updatedBy: actor.id,
  };
  await saveJson(timesheetPath(employee.id), next);

  let event = null;
  try {
    event = await appendAuditEvent({
      ...result.event,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      employeeId: employee.id,
      employeeName: employee.name,
    });
  } catch (error) {
    console.error('Protokoll (Zeiten) konnte nicht gespeichert werden:', error instanceof Error ? error.message : error);
  }

  try {
    await createNotification(employee.id, {
      type: 'time-corrected',
      title: 'Arbeitszeit angepasst',
      message: `${actor.name} hat deine Arbeitszeit angepasst: ${result.event.summary}. Grund: ${result.event.reason}`,
      link: '/zeiten',
    });
  } catch (error) {
    console.error(
      'Benachrichtigung (Zeiten) konnte nicht gespeichert werden:',
      error instanceof Error ? error.message : error,
    );
  }

  return { timesheet: publicTimesheet(next), event: event ?? result.event };
}
