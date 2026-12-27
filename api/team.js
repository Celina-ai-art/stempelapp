import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import { deleteJson, isValidRequestId } from './_lib/store.js';
import { appendAuditEvent } from './_lib/audit.js';
import {
  createUserRecord,
  deleteUser,
  getUser,
  hashPassword,
  listUsers,
  requireChef,
  requireSessionUser,
  sanitizeAdminUser,
  sanitizeDirectoryUser,
  saveUser,
  validateDailyHours,
  validateEmail,
  validateEmploymentType,
  validateName,
  validatePassword,
  validateRole,
  validateVacationDays,
  DEFAULT_DAILY_HOURS,
} from './_lib/users.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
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

    if (!['POST', 'PATCH', 'DELETE'].includes(request.method)) {
      return methodNotAllowed(response, ['GET', 'POST', 'PATCH', 'DELETE']);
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
      const vacationDays =
        body.vacationDays === undefined || body.vacationDays === null ? undefined : validateVacationDays(body.vacationDays);
      const dailyHours =
        body.dailyHours === undefined || body.dailyHours === null ? undefined : validateDailyHours(body.dailyHours);
      if (users.some((user) => user.email === email)) {
        throw new ApiError(409, 'Für diese E-Mail-Adresse gibt es bereits ein Konto.');
      }
      const user = createUserRecord({
        name,
        email,
        password,
        role,
        employmentType,
        vacationDays,
        dailyHours,
        color: body.color,
        existingCount: users.length,
      });
      await saveUser(user);
      return sendJson(response, 201, { ok: true, user: sanitizeAdminUser(user) });
    }

    if (request.method === 'DELETE') {
      // Konto dauerhaft löschen – z. B. wenn eine Person das Studio verlässt.
      // (Deaktivieren bleibt weiterhin über PATCH möglich, um den Zugang zu sperren.)
      const id = typeof body.id === 'string' ? body.id : '';
      if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Konto-ID.');
      if (id === chef.id) throw new ApiError(400, 'Du kannst dein eigenes Konto nicht löschen.');
      const users = await listUsers();
      const existing = users.find((user) => user.id === id) ?? (await getUser(id));
      if (!existing) throw new ApiError(404, 'Das Konto wurde nicht gefunden.');

      const remainingActiveChefs = users.filter(
        (user) => user.id !== id && user.role === 'chef' && user.active !== false,
      ).length;
      if (remainingActiveChefs === 0) {
        throw new ApiError(400, 'Mindestens eine aktive Studioleitung muss bestehen bleiben.');
      }

      const deleteTimes = body.deleteTimes !== false;
      await deleteUser(existing.id);
      if (deleteTimes) {
        await deleteJson(`timesheets/${existing.id}.json`);
      }

      // Löschvorgang im Arbeitgeber-Protokoll dokumentieren.
      try {
        await appendAuditEvent({
          kind: 'team',
          action: 'user-deleted',
          actorId: chef.id,
          actorName: chef.name,
          actorRole: chef.role,
          employeeId: existing.id,
          employeeName: existing.name,
          reason: deleteTimes ? 'Konto und Server-Zeiten gelöscht' : 'Konto gelöscht, Server-Zeiten aufbewahrt',
          before: { name: existing.name, email: existing.email, role: existing.role },
          after: null,
          removed: [],
          summary: `Mitarbeiterkonto gelöscht: ${existing.name} (${existing.email})`,
        });
      } catch (auditError) {
        console.error('Lösch-Protokoll konnte nicht geschrieben werden:', auditError?.message || auditError);
      }

      return sendJson(response, 200, { ok: true, deletedId: existing.id });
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
    if ('employmentType' in body) {
      const nextEmploymentType = validateEmploymentType(body.employmentType);
      // Wechselt der Mitarbeiter-Typ, gilt wieder die Vorgabe (40 Std., Mo–Fr 8 Std.),
      // sofern die Studioleitung nicht zugleich individuelle Arbeitszeiten mitschickt.
      if (nextEmploymentType !== (existing.employmentType || 'vollzeit') && !('dailyHours' in body)) {
        updated.dailyHours = [...DEFAULT_DAILY_HOURS];
      }
      updated.employmentType = nextEmploymentType;
    }
    if ('vacationDays' in body) updated.vacationDays = validateVacationDays(body.vacationDays);
    if ('dailyHours' in body) updated.dailyHours = validateDailyHours(body.dailyHours);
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
