import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, handleApiError, isStorageUnavailable } from './_lib/errors.js';
import {
  clearSessionCookie,
  createUserRecord,
  getSessionUser,
  hashPassword,
  listUsers,
  requireSessionUser,
  sanitizeSelf,
  saveUser,
  setSessionCookie,
  validateEmail,
  validateName,
  validatePassword,
  verifyPassword,
} from './_lib/users.js';

const loginAttempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 20;

function rateLimitKey(request, email) {
  const forwarded = String(request.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return `${forwarded || 'local'}:${email}`;
}

function checkLoginRateLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
  if (entry.count > MAX_ATTEMPTS) {
    throw new ApiError(429, 'Zu viele Anmeldeversuche. Bitte warte ein paar Minuten und versuche es dann erneut.');
  }
}

function clearLoginRateLimit(key) {
  loginAttempts.delete(key);
}

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    if (request.method === 'GET') {
      try {
        const user = await getSessionUser(request);
        const users = await listUsers();
        return sendJson(response, 200, {
          ok: true,
          user: user ? sanitizeSelf(user) : null,
          setupRequired: users.length === 0,
        });
      } catch (error) {
        if (isStorageUnavailable(error)) {
          // Bei einem Speicher-Ausfall niemals setupRequired=true melden:
          // Das Studio besteht weiter, nur der Speicher ist gerade nicht erreichbar.
          return handleApiError(response, error, 'Auth-API (Speicherstatus)');
        }
        throw error;
      }
    }

    if (request.method !== 'POST') return methodNotAllowed(response, ['GET', 'POST']);

    const body = await readJsonBody(request);
    if (!body || typeof body !== 'object') {
      return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
    }
    const action = typeof body.action === 'string' ? body.action : '';

    if (action === 'setup' || action === 'register') {
      // Öffentliche Registrierung gibt es ausschließlich für die erste Arbeitgeber:in.
      // Sobald ein Studio besteht, legt die Studioleitung weitere Konten im Team an.
      const existing = await listUsers();
      if (existing.length > 0) {
        throw new ApiError(409, 'Die Registrierung ist nur beim ersten Einrichten möglich. Euer Studio ist bereits eingerichtet – bitte melde dich an.');
      }
      const user = createUserRecord({
        name: validateName(body.name),
        email: validateEmail(body.email),
        password: validatePassword(body.password),
        role: 'chef',
        existingCount: 0,
      });
      await saveUser(user);
      setSessionCookie(response, request, user);
      return sendJson(response, 201, { ok: true, user: sanitizeSelf(user), setupRequired: false });
    }

    if (action === 'login') {
      const email = validateEmail(body.email);
      const password = typeof body.password === 'string' ? body.password : '';
      const key = rateLimitKey(request, email);
      checkLoginRateLimit(key);
      const users = await listUsers();
      const user = users.find((item) => item.email === email);
      if (!user || !verifyPassword(password, user)) {
        throw new ApiError(401, 'E-Mail-Adresse oder Passwort ist falsch.');
      }
      if (user.active === false) {
        throw new ApiError(403, 'Dieses Konto ist deaktiviert. Wende dich an deine Studioleitung.');
      }
      clearLoginRateLimit(key);
      setSessionCookie(response, request, user);
      return sendJson(response, 200, { ok: true, user: sanitizeSelf(user), setupRequired: false });
    }

    if (action === 'logout') {
      clearSessionCookie(response, request);
      return sendJson(response, 200, { ok: true });
    }

    if (action === 'change-password') {
      const user = await requireSessionUser(request);
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      if (!verifyPassword(currentPassword, user)) {
        throw new ApiError(400, 'Das aktuelle Passwort ist falsch.');
      }
      const newPassword = validatePassword(body.newPassword);
      const hashed = hashPassword(newPassword);
      user.passwordSalt = hashed.passwordSalt;
      user.passwordHash = hashed.passwordHash;
      user.sessionVersion = (user.sessionVersion || 1) + 1;
      user.updatedAt = new Date().toISOString();
      await saveUser(user);
      setSessionCookie(response, request, user);
      return sendJson(response, 200, { ok: true, user: sanitizeSelf(user) });
    }

    throw new ApiError(400, 'Unbekannte Aktion.');
  } catch (error) {
    return handleApiError(response, error, 'Auth-API');
  }
}
