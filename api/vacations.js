import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import {
  ApiError,
  createVacationRequest,
  listAllRequests,
  listOwnRequests,
  listPendingRequests,
  listRequests,
} from './_lib/vacations.js';
import { requireChef, requireSessionUser } from './_lib/users.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
      }
      const result = await createVacationRequest(request, body);
      return sendJson(response, 201, { ok: true, ...result });
    }

    if (request.method === 'GET') {
      const rawScope = request.query?.scope;
      const scope = Array.isArray(rawScope) ? rawScope[0] : rawScope;
      if (scope === 'pending') {
        // Nur die Studioleitung sieht alle offenen Anträge des Teams.
        const chef = await requireChef(request, 'Nur die Studioleitung kann offene Urlaubsanträge einsehen.');
        const requests = await listPendingRequests(chef);
        return sendJson(response, 200, { ok: true, requests });
      }
      if (scope === 'mine') {
        // Eigene Anträge des Kontos – geräteunabhängig, inklusive Entscheidungen.
        const me = await requireSessionUser(request);
        const requests = await listOwnRequests(me.id);
        return sendJson(response, 200, { ok: true, requests });
      }
      if (scope === 'all') {
        // Arbeitgeberbereich: alle Anträge des Teams (offen & Historie) – nur Arbeitgeber:in.
        const chef = await requireChef(
          request,
          'Nur die Arbeitgeber:in (Studioleitung) kann alle Urlaubsanträge einsehen.',
        );
        const requests = await listAllRequests(chef);
        return sendJson(response, 200, { ok: true, requests });
      }
      const rawIds = request.query?.ids;
      const idsString = Array.isArray(rawIds) ? rawIds.join(',') : String(rawIds ?? '');
      const ids = idsString.split(',').map((id) => id.trim()).filter(Boolean).slice(0, 50);
      const requests = await listRequests(ids);
      return sendJson(response, 200, { ok: true, requests });
    }

    return methodNotAllowed(response, ['GET', 'POST']);
  } catch (error) {
    if (error instanceof ApiError) {
      return sendJson(response, error.status, { ok: false, error: error.message, ...(error.extra ?? {}) });
    }
    console.error('Urlaubsantrag-API:', error instanceof Error ? error.message : error);
    return sendJson(response, 500, {
      ok: false,
      error: 'Der Urlaubsantrag konnte nicht verarbeitet werden. Bitte versuche es später erneut.',
    });
  }
}
