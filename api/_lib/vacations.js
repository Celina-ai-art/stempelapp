import crypto from 'node:crypto';
import {
  APPROVAL_TOKEN_TTL_MS,
  getBaseUrl,
  getTokenSecret,
} from './config.js';
import { appendAuditEvent } from './audit.js';
import { ApiError } from './errors.js';
import {
  buildApprovalRequestEmail,
  buildDecisionEmail,
  buildSubmissionEmail,
  sendEmail,
} from './email.js';
import { createNotification, formatVacationRange } from './notifications.js';
import { listJson, loadJson, loadRequest, saveJson, saveRequest, isValidRequestId } from './store.js';
import { signToken, verifyToken } from './tokens.js';
import { getSessionUser, getUser, listUsers, requireChef } from './users.js';

export { ApiError };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validateEmail(value, label) {
  const email = typeof value === 'string' ? value.trim() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, `Bitte gib eine gültige E-Mail-Adresse für ${label} an.`);
  }
  return email;
}

export function normalizeVacationInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Ungültige Anfrage.');
  }
  const startDate = body.startDate;
  const endDate = body.endDate;
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    throw new ApiError(400, 'Bitte wähle einen gültigen Zeitraum.');
  }
  if (startDate > endDate) {
    throw new ApiError(400, 'Das Ende muss am oder nach dem Beginn liegen.');
  }
  const start = Date.UTC(...startDate.split('-').map((part, index) => (index === 1 ? Number(part) - 1 : Number(part))));
  const end = Date.UTC(...endDate.split('-').map((part, index) => (index === 1 ? Number(part) - 1 : Number(part))));
  if (end - start > 370 * 24 * 60 * 60 * 1000) {
    throw new ApiError(400, 'Ein Urlaubsantrag darf höchstens ein Jahr umfassen.');
  }

  const employeeName = typeof body.employeeName === 'string' ? body.employeeName.trim() : '';
  if (employeeName.length < 1 || employeeName.length > 80) {
    throw new ApiError(400, 'Bitte gib deinen Namen an (maximal 80 Zeichen).');
  }
  const employeeEmail = validateEmail(body.employeeEmail, 'die Bestätigung');
  const approverEmail = validateEmail(body.approverEmail, 'die Genehmigung');
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (note.length > 280) throw new ApiError(400, 'Die Notiz darf höchstens 280 Zeichen lang sein.');
  const workingDays = Number(body.workingDays);
  if (!Number.isInteger(workingDays) || workingDays < 1 || workingDays > 366) {
    throw new ApiError(400, 'Die Anzahl der Arbeitstage ist ungültig.');
  }

  return {
    startDate,
    endDate,
    note,
    employeeName,
    employeeEmail,
    approverEmail,
    workingDays,
  };
}

/** Entfernt interne Tokens, bevor ein Antrag an den Browser zurückgeht. */
export function sanitizeRequest(request) {
  return {
    id: request.id,
    startDate: request.startDate,
    endDate: request.endDate,
    note: request.note,
    employeeName: request.employeeName,
    employeeEmail: request.employeeEmail,
    approverEmail: request.approverEmail,
    workingDays: request.workingDays,
    status: request.status,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    decidedAt: request.decidedAt ?? null,
    rejectionReason: request.rejectionReason ?? null,
    emailStatus: request.emailStatus ?? {},
    // Von einem angemeldeten Konto eingereicht: Entscheidung nur durch die Studioleitung.
    ownerBound: Boolean(request.ownerId),
    decidedByName: typeof request.decidedByName === 'string' ? request.decidedByName : '',
  };
}

function safeLoadError(error) {
  console.error('Urlaubsantrag-Speicherfehler:', error instanceof Error ? error.message : error);
  return new ApiError(
    503,
    'Urlaubsanträge können gerade nicht gespeichert oder geladen werden. Bitte versuche es in ein paar Minuten erneut.',
  );
}

function requireSecret() {
  const secret = getTokenSecret();
  if (!secret) {
    throw new ApiError(503, 'Der Urlaubsantrag-Dienst ist noch nicht vollständig eingerichtet.');
  }
  return secret;
}

/** Aktive Studioleitungskonten – Empfänger der Genehmigungsanfragen. */
async function loadActiveChefs() {
  try {
    const users = await listUsers();
    return users.filter((user) => user.role === 'chef' && user.active !== false && typeof user.email === 'string' && user.email);
  } catch (error) {
    console.error('Studioleitung konnte nicht geladen werden:', error instanceof Error ? error.message : error);
    return [];
  }
}

async function notifyUsers(userIds, data) {
  const unique = Array.from(new Set(userIds.filter((id) => typeof id === 'string' && id)));
  if (unique.length === 0) return;
  const results = await Promise.allSettled(unique.map((userId) => createNotification(userId, data)));
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Benachrichtigung konnte nicht gespeichert werden:', result.reason instanceof Error ? result.reason.message : result.reason);
    }
  }
}

export async function createVacationRequest(request, rawBody) {
  const secret = requireSecret();
  // Angemeldete Mitarbeiter:innen: Der Antrag gehört zu ihrem Konto und kann
  // ausschließlich von der Studioleitung entschieden werden. Name und E-Mail
  // stammen aus dem Konto; die Studioleitung wird automatisch benachrichtigt.
  // Gäste-Anträge (lokaler Modus) bleiben über den signierten Link entscheidbar.
  const sessionUser = await getSessionUser(request).catch(() => null);
  const activeChefs = sessionUser ? await loadActiveChefs() : [];
  const chefEmails = activeChefs.map((chef) => chef.email);
  const normalizedRaw = sessionUser
    ? {
        ...rawBody,
        employeeName: sessionUser.name,
        employeeEmail: sessionUser.email,
        approverEmail: chefEmails[0] || rawBody?.approverEmail || sessionUser.email,
      }
    : rawBody;
  const input = normalizeVacationInput(normalizedRaw);

  const id = crypto.randomUUID();
  const manageToken = crypto.randomBytes(24).toString('base64url');
  const nowIso = new Date().toISOString();

  const record = {
    id,
    ...input,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
    decidedAt: null,
    rejectionReason: null,
    manageToken,
    ownerId: sessionUser?.id ?? null,
    ownerRole: sessionUser?.role ?? null,
    emailStatus: {},
  };

  await persistOrThrow(record);

  const baseUrl = getBaseUrl(request);
  const token = signToken({ rid: id, typ: 'vacation-approval' }, secret, APPROVAL_TOKEN_TTL_MS);
  const approvalUrl = `${baseUrl}/urlaub/genehmigen?token=${encodeURIComponent(token)}`;
  const approvalRecipients = sessionUser
    ? Array.from(new Set(chefEmails.length > 0 ? chefEmails : [record.approverEmail]))
    : [record.approverEmail];

  const [submitted, ...approvalResults] = await Promise.all([
    sendEmail(buildSubmissionEmail(record, baseUrl)),
    ...approvalRecipients.map((email) =>
      sendEmail(buildApprovalRequestEmail({ ...record, approverEmail: email }, approvalUrl, baseUrl)),
    ),
  ]);

  const approvalStatuses = approvalResults.map((result) => result.status);
  const approvalRequestedStatus =
    approvalStatuses.length === 0 || approvalStatuses.every((status) => status === 'not_configured')
      ? 'not_configured'
      : approvalStatuses.includes('sent')
        ? 'sent'
        : 'failed';

  record.emailStatus = {
    submitted: submitted.status,
    approvalRequested: approvalRequestedStatus,
  };
  record.updatedAt = new Date().toISOString();
  try {
    await persistOrThrow(record);
  } catch (error) {
    // Der Antrag ist bereits gespeichert; der Status wird beim nächsten Sync nachgezogen.
    console.error('E-Mail-Status konnte nicht gespeichert werden:', error instanceof Error ? error.message : error);
  }

  // Benachrichtigungen für das Dashboard: Bestätigung für die antragstellende
  // Person und offene Anfrage für die Studioleitung.
  if (sessionUser) {
    const range = formatVacationRange(record.startDate, record.endDate);
    const days = `${record.workingDays} ${record.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`;
    await notifyUsers([sessionUser.id], {
      type: 'vacation-requested',
      title: 'Urlaubsantrag eingereicht',
      message: `Dein Antrag für ${range} (${days}) ist eingegangen und wartet auf die Entscheidung der Studioleitung.`,
      link: '/abwesenheiten',
      requestId: record.id,
    });
    const chefIds = activeChefs.map((chef) => chef.id).filter((chefId) => chefId !== sessionUser.id);
    await notifyUsers(chefIds, {
      type: 'vacation-requested',
      title: 'Neuer Urlaubsantrag',
      message: `${record.employeeName} beantragt Urlaub: ${range} (${days}).`,
      link: '/arbeitgeber',
      requestId: record.id,
    });
  }

  return {
    request: sanitizeRequest(record),
    // Der Genehmigungslink wird bei kontogebundenen Anträgen nicht an den
    // Browser der antragstellenden Person zurückgegeben (kein Selbst-Genehmigen).
    approvalUrl: record.ownerId ? undefined : approvalUrl,
    manageToken,
  };
}

export async function listRequests(ids) {
  const uniqueIds = Array.from(new Set((Array.isArray(ids) ? ids : []).filter((id) => isValidRequestId(id)))).slice(0, 50);
  if (uniqueIds.length === 0) return [];
  let loaded;
  try {
    loaded = await Promise.all(uniqueIds.map((id) => loadRequest(id).catch(() => null)));
  } catch (error) {
    throw safeLoadError(error);
  }
  return loaded.filter(Boolean).map(sanitizeRequest);
}

/** Eigene Urlaubsanträge des angemeldeten Kontos (auch von anderen Geräten). */
export async function listOwnRequests(userId) {
  if (!isValidRequestId(userId)) return [];
  let items;
  try {
    items = await readVacationIndex();
  } catch (error) {
    if (error?.storageUnavailable) throw error;
    throw safeLoadError(error);
  }
  return items
    .filter((item) => item.ownerId === userId)
    .map(sanitizeRequest)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function requireTokenRequest(token) {
  const secret = requireSecret();
  const payload = verifyToken(token, secret);
  if (!payload || payload.typ !== 'vacation-approval' || typeof payload.rid !== 'string') {
    throw new ApiError(401, 'Dieser Genehmigungslink ist ungültig oder abgelaufen.');
  }
  return payload.rid;
}

async function loadOrThrow(id) {
  let found;
  try {
    found = await loadRequest(id);
  } catch (error) {
    throw safeLoadError(error);
  }
  if (!found) throw new ApiError(404, 'Der Urlaubsantrag wurde nicht gefunden.');
  return found;
}

/** Alle Urlaubsanträge (offen, entschieden, zurückgezogen) für die Arbeitgeber:in – ohne Tokens. */
export async function listAllRequests(viewer = null) {
  let loaded;
  try {
    loaded = await readVacationIndex();
  } catch (error) {
    if (error?.storageUnavailable) throw error;
    throw safeLoadError(error);
  }
  return loaded
    .filter(Boolean)
    .map((item) => ({
      ...sanitizeRequest(item),
      ownRequest: Boolean(viewer && item.ownerId && item.ownerId === viewer.id),
    }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

/** Anzahl offener Urlaubsanträge pro Konto-ID (für die Mitgliederliste der Arbeitgeber:in). */
export async function countPendingByOwner() {
  const loaded = await readVacationIndex();
  const counts = {};
  for (const item of loaded) {
    if (!item || item.status !== 'pending' || !isValidRequestId(item.id)) continue;
    if (typeof item.ownerId !== 'string' || !item.ownerId) continue;
    counts[item.ownerId] = (counts[item.ownerId] || 0) + 1;
  }
  return counts;
}

/** Alle offenen Urlaubsanträge für die Studioleitung (ohne Tokens). */
export async function listPendingRequests(viewer = null) {
  let loaded;
  try {
    loaded = await readVacationIndex();
  } catch (error) {
    if (error?.storageUnavailable) throw error;
    throw safeLoadError(error);
  }
  return loaded
    .filter((item) => item && item.status === 'pending' && isValidRequestId(item.id))
    .map((item) => ({
      ...sanitizeRequest(item),
      // Eigene Anträge der Studioleitung dürfen nicht selbst entschieden werden.
      ownRequest: Boolean(viewer && item.ownerId && item.ownerId === viewer.id),
    }))
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)) || String(a.createdAt).localeCompare(String(b.createdAt)));
}

export function canDecideRequest(sessionUser, record) {
  if (!record?.ownerId) return true;
  if (sessionUser?.role !== 'chef') return false;
  if (sessionUser.id === record.ownerId) return false;
  return true;
}

export async function getDecisionPreview(request, token) {
  const id = requireTokenRequest(token);
  const record = await loadOrThrow(id);
  const sessionUser = await getSessionUser(request).catch(() => null);
  return {
    request: sanitizeRequest(record),
    canDecide: canDecideRequest(sessionUser, record),
    viewerRole: sessionUser?.role ?? null,
    viewerIsOwner: Boolean(sessionUser && record.ownerId && sessionUser.id === record.ownerId),
  };
}

const VACATION_INDEX_PATH = 'vacation-index/all.json';

/**
 * Sammel-Dokument aller Urlaubsanträge: Lesezugriffe für Listen (`mine`,
 * `pending`, `all`, Team-Zähler) brauchen nur noch ein einziges `get` statt
 * `list` + vieler Einzeldateien. Beim ersten Zugriff wird aus den bestehenden
 * Einzelanträgen migriert, sodass kein Antrag verloren geht.
 */
async function readVacationIndex() {
  const doc = await loadJson(VACATION_INDEX_PATH);
  if (doc && Array.isArray(doc.items)) {
    return doc.items.filter((item) => item && isValidRequestId(item.id));
  }
  const legacy = await listJson('vacation-requests/');
  const items = legacy.map((entry) => entry.data).filter((item) => item && isValidRequestId(item.id));
  await saveJson(VACATION_INDEX_PATH, { version: 1, items });
  return items;
}

async function persistOrThrow(record) {
  try {
    await saveRequest(record);
    const items = await readVacationIndex();
    const next = items.filter((item) => item.id !== record.id);
    next.push(record);
    await saveJson(VACATION_INDEX_PATH, { version: 1, items: next });
  } catch (error) {
    if (error?.storageUnavailable) throw error;
    throw safeLoadError(error);
  }
}

export async function decideRequest(request, rawBody) {
  if (!rawBody || typeof rawBody !== 'object') throw new ApiError(400, 'Ungültige Anfrage.');
  const decision = rawBody.decision === 'approved' || rawBody.decision === 'rejected' ? rawBody.decision : null;
  if (!decision) throw new ApiError(400, 'Bitte wähle „genehmigen“ oder „ablehnen“.');
  const reason = typeof rawBody.reason === 'string' ? rawBody.reason.trim() : '';
  if (reason.length > 280) throw new ApiError(400, 'Die Begründung darf höchstens 280 Zeichen lang sein.');

  let id;
  let chef = null;
  if (typeof rawBody.token === 'string' && rawBody.token) {
    id = requireTokenRequest(rawBody.token);
    if (isValidRequestId(id)) {
      const preview = await loadOrThrow(id).catch(() => null);
      if (preview?.ownerId) {
        const sessionUser = await getSessionUser(request).catch(() => null);
        if (sessionUser?.role !== 'chef') {
          throw new ApiError(403, 'Nur die Studioleitung kann Urlaubsanträge genehmigen oder ablehnen.');
        }
        chef = sessionUser;
      }
    }
  } else {
    // Entscheidung direkt aus der App – ausschließlich für die Studioleitung.
    chef = await requireChef(request, 'Nur die Studioleitung kann Urlaubsanträge genehmigen oder ablehnen.');
    id = typeof rawBody.id === 'string' ? rawBody.id : '';
    if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Anfrage.');
  }

  const record = await loadOrThrow(id);
  if (chef && record.ownerId && chef.id === record.ownerId) {
    throw new ApiError(403, 'Du kannst deinen eigenen Urlaubsantrag nicht selbst genehmigen oder ablehnen.');
  }
  if (!canDecideRequest(chef, record)) {
    throw new ApiError(403, 'Nur die Studioleitung kann Urlaubsanträge genehmigen oder ablehnen.');
  }
  if (record.status !== 'pending') {
    const label =
      record.status === 'approved'
        ? 'bereits genehmigt'
        : record.status === 'rejected'
          ? 'bereits abgelehnt'
          : 'bereits zurückgezogen';
    throw new ApiError(409, `Dieser Urlaubsantrag wurde ${label}.`, { request: sanitizeRequest(record) });
  }

  const nowIso = new Date().toISOString();
  record.status = decision;
  record.decidedAt = nowIso;
  record.updatedAt = nowIso;
  record.rejectionReason = decision === 'rejected' ? reason || null : null;
  if (chef?.name) record.decidedByName = chef.name;

  const baseUrl = getBaseUrl(request);
  let recipientEmail = record.employeeEmail;
  if (record.ownerId) {
    try {
      const owner = await getUser(record.ownerId);
      if (owner?.email) recipientEmail = owner.email;
    } catch {
      // Fallback auf die im Antrag eingetragene Adresse
    }
  }
  const delivery = await sendEmail(buildDecisionEmail({ ...record, employeeEmail: recipientEmail }, decision, baseUrl));
  record.emailStatus = { ...(record.emailStatus || {}), decision: delivery.status };
  await persistOrThrow(record);

  // „Alles wird dokumentiert“: Jede Urlaubsentscheidung landet im Änderungsprotokoll.
  try {
    const approved = decision === 'approved';
    await appendAuditEvent({
      kind: 'vacation',
      action: decision,
      actorId: chef?.id ?? null,
      actorName: chef?.name || 'Studioleitung',
      actorRole: chef?.role || 'chef',
      employeeId: record.ownerId ?? null,
      employeeName: record.employeeName,
      requestId: record.id,
      reason: record.rejectionReason || '',
      before: { status: 'pending' },
      after: {
        status: record.status,
        startDate: record.startDate,
        endDate: record.endDate,
        workingDays: record.workingDays,
      },
      summary: `Urlaubsantrag ${formatVacationRange(record.startDate, record.endDate)} (${
        record.workingDays
      } ${record.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}) ${approved ? 'genehmigt' : 'abgelehnt'}`,
    });
  } catch (error) {
    console.error(
      'Protokoll (Urlaub) konnte nicht gespeichert werden:',
      error instanceof Error ? error.message : error,
    );
  }

  if (record.ownerId) {
    const range = formatVacationRange(record.startDate, record.endDate);
    const decidedBy = record.decidedByName || 'der Studioleitung';
    const approved = decision === 'approved';
    const reasonNote = !approved && record.rejectionReason ? ` Begründung: ${record.rejectionReason}` : '';
    await notifyUsers([record.ownerId], {
      type: approved ? 'vacation-approved' : 'vacation-rejected',
      title: approved ? 'Urlaubsantrag genehmigt' : 'Urlaubsantrag abgelehnt',
      message: approved
        ? `Dein Antrag für ${range} wurde von ${decidedBy} genehmigt und als bezahlte Abwesenheit angerechnet.`
        : `Dein Antrag für ${range} wurde von ${decidedBy} abgelehnt.${reasonNote}`,
      link: '/abwesenheiten',
      requestId: record.id,
    });
  }

  return { request: sanitizeRequest(record) };
}

export async function withdrawRequest(request, rawBody) {
  if (!rawBody || typeof rawBody !== 'object') throw new ApiError(400, 'Ungültige Anfrage.');
  const id = typeof rawBody.id === 'string' ? rawBody.id : '';
  const manageToken = typeof rawBody.manageToken === 'string' ? rawBody.manageToken : '';
  if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Anfrage.');

  const record = await loadOrThrow(id);
  const expected = Buffer.from(String(record.manageToken || ''));
  const provided = Buffer.from(manageToken);
  let allowed = Boolean(
    manageToken && expected.length > 0 && expected.length === provided.length && crypto.timingSafeEqual(expected, provided),
  );
  if (!allowed && record.ownerId) {
    const sessionUser = await getSessionUser(request).catch(() => null);
    allowed = Boolean(sessionUser && sessionUser.id === record.ownerId);
  }
  if (!allowed) {
    throw new ApiError(403, 'Dieser Antrag kann nicht zurückgezogen werden.');
  }
  if (record.status !== 'pending') {
    throw new ApiError(409, 'Nur offene Urlaubsanträge können zurückgezogen werden.');
  }
  const nowIso = new Date().toISOString();
  record.status = 'withdrawn';
  record.updatedAt = nowIso;
  await persistOrThrow(record);

  if (record.ownerId) {
    const activeChefs = await loadActiveChefs();
    const chefIds = activeChefs.map((chef) => chef.id).filter((chefId) => chefId !== record.ownerId);
    await notifyUsers(chefIds, {
      type: 'vacation-withdrawn',
      title: 'Urlaubsantrag zurückgezogen',
      message: `${record.employeeName} hat den Antrag für ${formatVacationRange(record.startDate, record.endDate)} zurückgezogen.`,
      link: '/abwesenheiten',
      requestId: record.id,
    });
  }

  return { request: sanitizeRequest(record) };
}
