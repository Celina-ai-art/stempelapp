import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { handleApiError } from './_lib/errors.js';
import {
  getTimesheet,
  publicTimesheet,
  sanitizeTimesheetInput,
  saveTimesheet,
} from './_lib/timesheets.js';
import { requireSessionUser } from './_lib/users.js';

/**
 * Geräteunabhängige Zeiterfassung des angemeldeten Kontos.
 * GET liefert den eigenen Zeitenstand (inkl. Revision); PUT speichert ihn,
 * sofern `baseRevision` zur aktuellen Revision passt (sonst 409 mit dem
 * aktuellen Stand, damit der Client den Konflikt auflösen kann).
 */
export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    const me = await requireSessionUser(request);

    if (request.method === 'GET') {
      const doc = await getTimesheet(me.id);
      return sendJson(response, 200, {
        ok: true,
        timesheet: publicTimesheet(doc),
        revision: doc?.revision ?? 0,
      });
    }

    if (request.method === 'PUT') {
      const body = await readJsonBody(request);
      const input = sanitizeTimesheetInput(body, Date.now());
      const saved = await saveTimesheet(me.id, input, {
        baseRevision: body.baseRevision,
        actorId: me.id,
      });
      return sendJson(response, 200, {
        ok: true,
        timesheet: publicTimesheet(saved),
        revision: saved.revision,
      });
    }

    return methodNotAllowed(response, ['GET', 'PUT']);
  } catch (error) {
    return handleApiError(response, error, 'Zeiten-API');
  }
}
