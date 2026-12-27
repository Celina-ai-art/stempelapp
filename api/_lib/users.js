import crypto from 'node:crypto';
import { isNativeAppOrigin } from './cors.js';
import { getAuthSecret } from './config.js';
import { ApiError } from './errors.js';
import { deleteJson, listJson, loadJson, saveJson, isValidRequestId } from './store.js';
import { signToken, verifyToken } from './tokens.js';

const USER_PREFIX = 'users/';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = 'stempel_session';
export const USER_COLORS = ['#2b3bff', '#ff5c35', '#0b9b78', '#8b5cf6', '#d98a00', '#d6457a', '#128a8a', '#5b6475'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ROLES = ['chef', 'mitarbeiter'];
const EMPLOYMENT_TYPES = ['vollzeit', 'student'];
export const DEFAULT_VACATION_DAYS = 25;
export const MAX_VACATION_DAYS = 365;
export const DEFAULT_DAILY_HOURS = [8, 8, 8, 8, 8, 0, 0];
export const MAX_WEEKLY_HOURS = 60;

function userPath(id) {
  return `${USER_PREFIX}${id}.json`;
}

export function validateName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 80) {
    throw new ApiError(400, 'Bitte gib einen Namen mit 2 bis 80 Zeichen an.');
  }
  return name;
}

export function validateEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, 'Bitte gib eine gültige E-Mail-Adresse an.');
  }
  return email;
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw new ApiError(400, 'Das Passwort muss mindestens 8 Zeichen lang sein.');
  }
  if (value.length > 200) {
    throw new ApiError(400, 'Das Passwort ist zu lang (maximal 200 Zeichen).');
  }
  return value;
}

export function validateRole(value) {
  if (!ROLES.includes(value)) throw new ApiError(400, 'Unbekannte Rolle.');
  return value;
}

export function validateEmploymentType(value) {
  if (!EMPLOYMENT_TYPES.includes(value)) throw new ApiError(400, 'Unbekannter Mitarbeiter-Typ.');
  return value;
}

/** Bestehende Konten ohne Angabe gelten als Vollzeit-Mitarbeiter:in. */
export function normalizeEmploymentType(value) {
  return EMPLOYMENT_TYPES.includes(value) ? value : 'vollzeit';
}

/** Urlaubsanspruch in Arbeitstagen (0–365, halbe Tage). Bestandskonten: 25 Tage. */
export function normalizeVacationDays(value) {
  const numeric =
    typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return DEFAULT_VACATION_DAYS;
  const clamped = Math.min(MAX_VACATION_DAYS, Math.max(0, numeric));
  return Math.round(clamped * 2) / 2;
}

export function validateVacationDays(value) {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new ApiError(400, 'Bitte gib einen gültigen Urlaubsanspruch an.');
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > MAX_VACATION_DAYS) {
    throw new ApiError(400, 'Der Urlaubsanspruch muss zwischen 0 und 365 Tagen liegen.');
  }
  return normalizeVacationDays(numeric);
}

/** Tägliche Soll-Stunden (Montag bis Sonntag); Bestandskonten: 40 Std. Mo–Fr. */
export function normalizeDailyHours(value) {
  if (!Array.isArray(value) || value.length !== 7) return [...DEFAULT_DAILY_HOURS];
  return value.map((entry) => {
    const numeric = typeof entry === 'number' ? entry : typeof entry === 'string' && entry.trim() !== '' ? Number(entry) : NaN;
    if (!Number.isFinite(numeric)) return 0;
    return Math.round(Math.min(24, Math.max(0, numeric)) * 100) / 100;
  });
}

export function validateDailyHours(value) {
  if (!Array.isArray(value) || value.length !== 7) {
    throw new ApiError(400, 'Bitte gib die Arbeitszeit für alle sieben Wochentage an.');
  }
  let total = 0;
  const normalized = value.map((entry, index) => {
    const numeric =
      typeof entry === 'number' ? entry : typeof entry === 'string' && entry.trim() !== '' ? Number(entry) : NaN;
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 24) {
      throw new ApiError(400, `Bitte gib für jeden Tag zwischen 0 und 24 Stunden an (Fehler bei Tag ${index + 1}).`);
    }
    total += numeric;
    return Math.round(numeric * 100) / 100;
  });
  if (total <= 0) {
    throw new ApiError(400, 'Bitte plane mindestens an einem Tag Arbeitsstunden ein.');
  }
  if (total > MAX_WEEKLY_HOURS) {
    throw new ApiError(400, `Die Wochenarbeitszeit darf höchstens ${MAX_WEEKLY_HOURS} Stunden betragen.`);
  }
  return normalized;
}

export function weeklyHoursOf(dailyHours) {
  return normalizeDailyHours(dailyHours).reduce((sum, hours) => sum + hours, 0);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { passwordSalt: salt.toString('hex'), passwordHash: hash };
}

export function verifyPassword(password, user) {
  try {
    const salt = Buffer.from(String(user.passwordSalt), 'hex');
    const expected = Buffer.from(String(user.passwordHash), 'hex');
    if (salt.length === 0 || expected.length === 0) return false;
    const actual = crypto.scryptSync(String(password), salt, expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function getUser(id) {
  if (!isValidRequestId(id)) return null;
  const data = await loadJson(userPath(id));
  return data && typeof data.id === 'string' ? data : null;
}

const USER_INDEX_PATH = 'collection-index/users.json';

/**
 * Liest die Teamliste aus einem Sammel-Dokument (ein einziger `get`-Zugriff statt
 * `list` + vieler Einzeldateien). Beim ersten Zugriff wird aus den vorhandenen
 * Einzeldateien migriert – bestehende Konten bleiben automatisch erhalten.
 */
async function readUsersIndex() {
  const doc = await loadJson(USER_INDEX_PATH);
  if (doc && Array.isArray(doc.items)) {
    return doc.items.filter((user) => user && typeof user.id === 'string');
  }
  const legacy = await listJson(USER_PREFIX);
  const items = legacy.map((entry) => entry.data).filter((user) => user && typeof user.id === 'string');
  await saveJson(USER_INDEX_PATH, { version: 1, items });
  return items;
}

export async function saveUser(user) {
  await saveJson(userPath(user.id), user);
  const items = await readUsersIndex();
  const next = items.filter((item) => item.id !== user.id);
  next.push(user);
  await saveJson(USER_INDEX_PATH, { version: 1, items: next });
}

export async function deleteUser(userId) {
  if (!isValidRequestId(userId)) throw new ApiError(400, 'Ungültige Konto-ID.');
  await deleteJson(userPath(userId));
  const items = await readUsersIndex();
  const next = items.filter((user) => user.id !== userId);
  await saveJson(USER_INDEX_PATH, { version: 1, items: next });
  // Persönliche Benachrichtigungs-Box des gelöschten Kontos aufräumen.
  await deleteJson(`notification-box/${userId}.json`);
}

export async function listUsers() {
  const items = await readUsersIndex();
  return [...items].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export function createUserRecord({
  name,
  email,
  password,
  role,
  employmentType,
  vacationDays,
  dailyHours,
  color,
  existingCount = 0,
}) {
  const nowIso = new Date().toISOString();
  const hashed = hashPassword(password);
  const chosenColor = USER_COLORS.includes(color) ? color : USER_COLORS[existingCount % USER_COLORS.length];
  return {
    id: crypto.randomUUID(),
    name: validateName(name),
    email: validateEmail(email),
    role: validateRole(role),
    employmentType: validateEmploymentType(employmentType ?? 'vollzeit'),
    vacationDays: vacationDays === undefined || vacationDays === null ? DEFAULT_VACATION_DAYS : validateVacationDays(vacationDays),
    dailyHours:
      dailyHours === undefined || dailyHours === null ? [...DEFAULT_DAILY_HOURS] : validateDailyHours(dailyHours),
    color: chosenColor,
    active: true,
    passwordSalt: hashed.passwordSalt,
    passwordHash: hashed.passwordHash,
    sessionVersion: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function sanitizeSelf(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    employmentType: normalizeEmploymentType(user.employmentType),
    vacationDays: normalizeVacationDays(user.vacationDays),
    dailyHours: normalizeDailyHours(user.dailyHours),
    color: user.color,
    active: user.active !== false,
    createdAt: user.createdAt,
  };
}

export function sanitizeDirectoryUser(user) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    color: user.color,
    active: user.active !== false,
  };
}

export function sanitizeAdminUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    employmentType: normalizeEmploymentType(user.employmentType),
    vacationDays: normalizeVacationDays(user.vacationDays),
    dailyHours: normalizeDailyHours(user.dailyHours),
    color: user.color,
    active: user.active !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/* ---------- Session-Cookies ---------- */

function parseCookies(request) {
  const header = String(request.headers?.cookie ?? '');
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function isSecureRequest(request) {
  return (
    process.env.VERCEL === '1' ||
    String(request.headers?.['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https'
  );
}

export function setSessionCookie(response, request, user) {
  const secret = getAuthSecret();
  if (!secret) throw new ApiError(503, 'Der Anmeldedienst ist noch nicht vollständig eingerichtet.');
  const token = signToken(
    { uid: user.id, sv: user.sessionVersion || 1, typ: 'session' },
    secret,
    SESSION_TTL_MS,
  );
  // Die native App läuft unter einer eigenen Origin (https://localhost) und
  // benötigt daher SameSite=None; Secure, damit das Sitzungs-Cookie bei
  // API-Aufrufen zur Vercel-Domain mitgesendet wird.
  const nativeApp = isNativeAppOrigin(request.headers?.origin);
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${nativeApp ? 'None' : 'Lax'}`,
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (nativeApp || isSecureRequest(request)) parts.push('Secure');
  response.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(response, request) {
  const nativeApp = isNativeAppOrigin(request?.headers?.origin);
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    `SameSite=${nativeApp ? 'None' : 'Lax'}`,
    'Max-Age=0',
  ];
  if (nativeApp || isSecureRequest(request)) parts.push('Secure');
  response.setHeader('Set-Cookie', parts.join('; '));
}

export async function getSessionUser(request) {
  const secret = getAuthSecret();
  if (!secret) return null;
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const payload = verifyToken(token, secret);
  if (!payload || payload.typ !== 'session' || typeof payload.uid !== 'string') return null;
  const user = await getUser(payload.uid);
  if (!user || user.active === false) return null;
  if ((payload.sv || 1) !== (user.sessionVersion || 1)) return null;
  return user;
}

export async function requireSessionUser(request) {
  const user = await getSessionUser(request);
  if (!user) throw new ApiError(401, 'Bitte melde dich zuerst an.');
  return user;
}

export async function requireChef(request, message = 'Nur die Studioleitung kann das Team verwalten.') {
  const user = await requireSessionUser(request);
  if (user.role !== 'chef') {
    throw new ApiError(403, message);
  }
  return user;
}
