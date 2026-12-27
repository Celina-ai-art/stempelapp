import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { handleApiError } from './_lib/errors.js';
import { ApiError, withdrawRequest } from './_lib/vacations.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    if (request.method !== 'POST') return methodNotAllowed(response, ['POST']);
    const body = await readJsonBody(request);
    if (!body || typeof body !== 'object') {
      return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
    }
    const result = await withdrawRequest(request, body);
    return sendJson(response, 200, { ok: true, ...result });
  } catch (error) {
    if (error instanceof ApiError) {
      return sendJson(response, error.status, { ok: false, error: error.message, ...(error.extra ?? {}) });
    }
    return handleApiError(response, error, 'Urlaub-API');
  }
}
