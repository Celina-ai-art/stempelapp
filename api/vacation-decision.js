import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, decideRequest, getDecisionPreview } from './_lib/vacations.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    if (request.method === 'GET') {
      const rawToken = request.query?.token;
      const token = Array.isArray(rawToken) ? rawToken[0] : String(rawToken ?? '');
      const result = await getDecisionPreview(request, token);
      return sendJson(response, 200, { ok: true, ...result });
    }

    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
      }
      const result = await decideRequest(request, body);
      return sendJson(response, 200, { ok: true, ...result });
    }

    return methodNotAllowed(response, ['GET', 'POST']);
  } catch (error) {
    if (error instanceof ApiError) {
      return sendJson(response, error.status, { ok: false, error: error.message, ...(error.extra ?? {}) });
    }
    console.error('Urlaubsentscheidung-API:', error instanceof Error ? error.message : error);
    return sendJson(response, 500, {
      ok: false,
      error: 'Die Entscheidung konnte nicht gespeichert werden. Bitte versuche es später erneut.',
    });
  }
}
