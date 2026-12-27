import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import { isValidRequestId } from './_lib/store.js';
import {
  createUserRecord,
  getUser,
  hashPassword,
  listUsers,
  requireChef,
  requireSessionUser,
  sanitizeAdminUser,
  sanitizeDirectoryUser,
  saveUser,
  validateEmail,
  validateEmploymentType,
  validateName,
  validatePassword,
  validateRole,
} from './_lib/users.js';

export default async function handler(request, response) {
  try {
    if (request.method === 'GET') {
      const me = await requireSessionUser(request);
      const users = await listUsers();
      return sendJson(response, 200, {
        ok: true,
        directory: users.filter((user) => user.active !== false).map(sanitizeDirectoryUser),
        members: me.role === 'chef' ? users.map(sanitizeAdminUser) : undefined,
      });
    }

    if (request.method !== 'POST' && request.method !== 'PATCH') {
      return methodNotAllowed(response, ['GET', 'POST', 'PATCH']);
    }

    const chef = await requireChef(request);
    const body = await readJsonBody(request);
    if (!body || typeof body !== 'object') {
      return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
    }

    if (request.method === 'POST') {
      const users = await listUsers();
      const name = validateName(body.name);
      const email = validateEmail(body.email);
      const password = validatePassword(body.password);
      const role = validateRole(body.role || 'mitarbeiter');
      const employmentType = validateEmploymentType(body.employmentType || 'vollzeit');
      if (users.some((user) => user.email === email)) {
        throw new ApiError(409, 'Für diese E-Mail-Adresse gibt es bereits ein Konto.');
      }
      const user = createUserRecord({
        name,
        email,
        password,
        role,
        employmentType,
        color: body.color,
        existingCount: users.length,
      });
      await saveUser(user);
      return sendJson(response, 201, { ok: true, user: sanitizeAdminUser(user) });
    }

    // PATCH: bestehendes Teammitglied bearbeiten
    const id = typeof body.id === 'string' ? body.id : '';
    if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Konto-ID.');
    const users = await listUsers();
    const existing = users.find((user) => user.id === id) ?? (await getUser(id));
    if (!existing) throw new ApiError(404, 'Das Konto wurde nicht gefunden.');

    const updated = { ...existing };
    if ('name' in body) updated.name = validateName(body.name);
    if ('role' in body) updated.role = validateRole(body.role);
    if ('employmentType' in body) updated.employmentType = validateEmploymentType(body.employmentType);
    if ('active' in body) updated.active = body.active === true;
    if ('email' in body && body.email !== existing.email) {
      const email = validateEmail(body.email);
      if (users.some((user) => user.id !== id && user.email === email)) {
        throw new ApiError(409, 'Für diese E-Mail-Adresse gibt es bereits ein Konto.');
      }
      updated.email = email;
    }
    if (typeof body.password === 'string' && body.password.length > 0) {
      const password = validatePassword(body.password);
      const hashed = hashPassword(password);
      updated.passwordSalt = hashed.passwordSalt;
      updated.passwordHash = hashed.passwordHash;
      updated.sessionVersion = (existing.sessionVersion || 1) + 1;
    }

    // Es muss immer mindestens eine aktive Studioleitung geben.
    const resultingUsers = users.map((user) => (user.id === id ? updated : user));
    const activeChefs = resultingUsers.filter((user) => user.role === 'chef' && user.active !== false);
    if (activeChefs.length === 0) {
      throw new ApiError(400, 'Mindestens eine aktive Studioleitung muss bestehen bleiben.');
    }
    if (existing.id === chef.id && updated.active === false) {
      throw new ApiError(400, 'Du kannst dein eigenes Konto nicht deaktivieren.');
    }

    updated.updatedAt = new Date().toISOString();
    await saveUser(updated);
    return sendJson(response, 200, { ok: true, user: sanitizeAdminUser(updated) });
  } catch (error) {
    return handleApiError(response, error, 'Team-API');
  }
}
