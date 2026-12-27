import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import { findUserOrThrow, getOverview, getThread, sendMessage } from './_lib/messaging.js';
import { listUsers, requireSessionUser } from './_lib/users.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    const me = await requireSessionUser(request);

    if (request.method === 'GET') {
      const users = await listUsers();
      const rawWith = request.query?.with;
      const withId = Array.isArray(rawWith) ? rawWith[0] : rawWith;

      if (withId) {
        const peer = await findUserOrThrow(users, String(withId));
        if (peer.id === me.id) throw new ApiError(400, 'Bitte wähle eine andere Person für den Chat.');
        const thread = await getThread(me.id, peer);
        return sendJson(response, 200, { ok: true, meId: me.id, ...thread });
      }

      const overview = await getOverview(me.id, users);
      return sendJson(response, 200, { ok: true, meId: me.id, ...overview });
    }

    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        throw new ApiError(400, 'Ungültige Anfrage.');
      }
      const users = await listUsers();
      const recipient = await findUserOrThrow(users, typeof body.to === 'string' ? body.to : '');
      const message = await sendMessage(me.id, recipient, body.text);
      return sendJson(response, 201, { ok: true, message });
    }

    return methodNotAllowed(response, ['GET', 'POST']);
  } catch (error) {
    return handleApiError(response, error, 'Nachrichten-API');
  }
}
