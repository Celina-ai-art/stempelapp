import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { ApiError, createVacationRequest, listRequests } from './_lib/vacations.js';

export default async function handler(request, response) {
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
