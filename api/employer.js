import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import { listAuditEvents } from './_lib/audit.js';
import { getUser, listUsers, requireChef, sanitizeAdminUser } from './_lib/users.js';
import { countPendingByOwner } from './_lib/vacations.js';
import {
  applyEmployerCorrection,
  getTimesheet,
  listTimesheetSummaries,
  publicTimesheet,
} from './_lib/timesheets.js';

const DENIED = 'Nur die Arbeitgeber:in (Studioleitung) kann den Arbeitgeberbereich nutzen.';

function firstQuery(value) {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Arbeitgeberbereich (nur Rolle `chef`):
 * - GET ?view=members               → Team mit Zeiten-Kurzübersicht & offenen Anträgen
 * - GET ?view=timesheet&userId=…    → kompletter Zeitenstand eines Mitglieds
 * - GET ?view=audit&employeeId=&kind=&limit= → Änderungsprotokoll
 * - POST { action: 'correct-entry', userId, baseRevision, correction } → Korrektur
 *   an einem Zeiteintrag (mit Pflicht-Grund, Protokoll & Benachrichtigung)
 */
export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    const chef = await requireChef(request, DENIED);

    if (request.method === 'GET') {
      const view = String(firstQuery(request.query?.view) ?? 'members');

      if (view === 'timesheet') {
        const userId = String(firstQuery(request.query?.userId) ?? '');
        const member = await getUser(userId);
        if (!member) throw new ApiError(404, 'Das Teammitglied wurde nicht gefunden.');
        const doc = await getTimesheet(member.id);
        return sendJson(response, 200, {
          ok: true,
          member: sanitizeAdminUser(member),
          timesheet: publicTimesheet(doc),
          revision: doc?.revision ?? 0,
          isSelf: member.id === chef.id,
        });
      }

      if (view === 'audit') {
        const employeeIdRaw = firstQuery(request.query?.employeeId);
        const kindRaw = firstQuery(request.query?.kind);
        const limitRaw = firstQuery(request.query?.limit);
        const events = await listAuditEvents({
          employeeId: typeof employeeIdRaw === 'string' && employeeIdRaw ? employeeIdRaw : null,
          kind: kindRaw === 'time' || kindRaw === 'vacation' || kindRaw === 'team' ? kindRaw : null,
          limit: Number(limitRaw) || 100,
        });
        return sendJson(response, 200, { ok: true, events });
      }

      if (view !== 'members') throw new ApiError(400, 'Unbekannte Ansicht.');

      const users = await listUsers();
      const [summaries, pending] = await Promise.all([
        listTimesheetSummaries(users.map((user) => user.id)),
        countPendingByOwner().catch(() => ({})),
      ]);
      const members = users.map((user) => ({
        ...sanitizeAdminUser(user),
        timesheet: summaries[user.id],
        pendingVacations: pending[user.id] || 0,
        isSelf: user.id === chef.id,
      }));
      return sendJson(response, 200, { ok: true, members });
    }

    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new ApiError(400, 'Ungültige Anfrage.');
      }
      if (body.action !== 'correct-entry') throw new ApiError(400, 'Unbekannte Aktion.');
      const userId = typeof body.userId === 'string' ? body.userId : '';
      const employee = await getUser(userId);
      if (!employee) throw new ApiError(404, 'Das Teammitglied wurde nicht gefunden.');
      if (employee.id === chef.id) {
        throw new ApiError(400, 'Deine eigenen Zeiten bearbeitest du direkt unter „Zeiten“.');
      }
      const correction = body.correction && typeof body.correction === 'object' ? body.correction : {};
      const result = await applyEmployerCorrection(chef, employee, {
        baseRevision: body.baseRevision,
        action: correction.action,
        entryId: correction.entryId,
        entry: correction.entry,
        reason: correction.reason,
      });
      return sendJson(response, 200, { ok: true, ...result });
    }

    return methodNotAllowed(response, ['GET', 'POST']);
  } catch (error) {
    return handleApiError(response, error, 'Arbeitgeber-API');
  }
}
