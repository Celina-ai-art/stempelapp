import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './_lib/notifications.js';
import { isValidRequestId } from './_lib/store.js';
import { requireSessionUser } from './_lib/users.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    const me = await requireSessionUser(request);

    if (request.method === 'GET') {
      const notifications = await listNotifications(me.id);
      return sendJson(response, 200, {
        ok: true,
        notifications,
        unreadCount: notifications.filter((item) => !item.readAt).length,
      });
    }

    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
      }
      if (body.all === true) {
        const updated = await markAllNotificationsRead(me.id);
        return sendJson(response, 200, { ok: true, updated });
      }
      const id = typeof body.id === 'string' ? body.id : '';
      if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Benachrichtigungs-ID.');
      const notification = await markNotificationRead(me.id, id);
      if (!notification) throw new ApiError(404, 'Die Benachrichtigung wurde nicht gefunden.');
      return sendJson(response, 200, { ok: true, notification });
    }

    return methodNotAllowed(response, ['GET', 'POST']);
  } catch (error) {
    return handleApiError(response, error, 'Benachrichtigungs-API');
  }
}
