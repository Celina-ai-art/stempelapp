import crypto from 'node:crypto';
import {
  APPROVAL_TOKEN_TTL_MS,
  getBaseUrl,
  getTokenSecret,
} from './config.js';
import {
  buildApprovalRequestEmail,
  buildDecisionEmail,
  buildSubmissionEmail,
  sendEmail,
} from './email.js';
import { loadRequest, saveRequest, isValidRequestId } from './store.js';
import { signToken, verifyToken } from './tokens.js';

export class ApiError extends Error {
  constructor(status, message, extra = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.extra = extra;
  }
}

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

export async function createVacationRequest(request, rawBody) {
  const secret = requireSecret();
  const input = normalizeVacationInput(rawBody);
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
    emailStatus: {},
  };

  try {
    await saveRequest(record);
  } catch (error) {
    throw safeLoadError(error);
  }

  const baseUrl = getBaseUrl(request);
  const token = signToken({ rid: id, typ: 'vacation-approval' }, secret, APPROVAL_TOKEN_TTL_MS);
  const approvalUrl = `${baseUrl}/urlaub/genehmigen?token=${encodeURIComponent(token)}`;

  const [submitted, approvalRequested] = await Promise.all([
    sendEmail(buildSubmissionEmail(record, baseUrl)),
    sendEmail(buildApprovalRequestEmail(record, approvalUrl, baseUrl)),
  ]);

  record.emailStatus = {
    submitted: submitted.status,
    approvalRequested: approvalRequested.status,
  };
  record.updatedAt = new Date().toISOString();
  try {
    await saveRequest(record);
  } catch (error) {
    // Der Antrag ist bereits gespeichert; der Status wird beim nächsten Sync nachgezogen.
    console.error('E-Mail-Status konnte nicht gespeichert werden:', error instanceof Error ? error.message : error);
  }

  return {
    request: sanitizeRequest(record),
    approvalUrl,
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

export async function getDecisionPreview(token) {
  const id = requireTokenRequest(token);
  const record = await loadOrThrow(id);
  return { request: sanitizeRequest(record) };
}

async function persistOrThrow(record) {
  try {
    await saveRequest(record);
  } catch (error) {
    throw safeLoadError(error);
  }
}

export async function decideRequest(request, rawBody) {
  if (!rawBody || typeof rawBody !== 'object') throw new ApiError(400, 'Ungültige Anfrage.');
  const id = requireTokenRequest(rawBody.token);
  const decision = rawBody.decision === 'approved' || rawBody.decision === 'rejected' ? rawBody.decision : null;
  if (!decision) throw new ApiError(400, 'Bitte wähle „genehmigen“ oder „ablehnen“.');
  const reason = typeof rawBody.reason === 'string' ? rawBody.reason.trim() : '';
  if (reason.length > 280) throw new ApiError(400, 'Die Begründung darf höchstens 280 Zeichen lang sein.');

  const record = await loadOrThrow(id);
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

  const baseUrl = getBaseUrl(request);
  const delivery = await sendEmail(buildDecisionEmail(record, decision, baseUrl));
  record.emailStatus = { ...(record.emailStatus || {}), decision: delivery.status };
  await persistOrThrow(record);

  return { request: sanitizeRequest(record) };
}

export async function withdrawRequest(rawBody) {
  if (!rawBody || typeof rawBody !== 'object') throw new ApiError(400, 'Ungültige Anfrage.');
  const id = typeof rawBody.id === 'string' ? rawBody.id : '';
  const manageToken = typeof rawBody.manageToken === 'string' ? rawBody.manageToken : '';
  if (!isValidRequestId(id) || !manageToken) throw new ApiError(400, 'Ungültige Anfrage.');

  const record = await loadOrThrow(id);
  const expected = Buffer.from(String(record.manageToken || ''));
  const provided = Buffer.from(manageToken);
  if (expected.length === 0 || expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    throw new ApiError(403, 'Dieser Antrag kann nicht zurückgezogen werden.');
  }
  if (record.status !== 'pending') {
    throw new ApiError(409, 'Nur offene Urlaubsanträge können zurückgezogen werden.');
  }
  const nowIso = new Date().toISOString();
  record.status = 'withdrawn';
  record.updatedAt = nowIso;
  await persistOrThrow(record);
  return { request: sanitizeRequest(record) };
}
