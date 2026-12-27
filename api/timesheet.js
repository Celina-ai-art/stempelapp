import { ApiError } from './_lib/errors.js';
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
      if (me.role !== 'chef') {
        // Nur die Leitung darf Stundeneinträge löschen: Beim Abgleich von
        // Mitarbeiter:innen darf kein bereits auf dem Server vorhandener Eintrag
        // verschwinden (neue Einträge und Änderungen bleiben erlaubt).
        const existing = await getTimesheet(me.id);
        const expectedBase = Number.isInteger(Number(body.baseRevision)) ? Number(body.baseRevision) : -1;
        if (
          existing &&
          Array.isArray(existing.entries) &&
          existing.entries.length > 0 &&
          (existing.revision ?? 0) === expectedBase
        ) {
          const incomingIds = new Set(input.entries.map((entry) => entry.id));
          const dropped = existing.entries.filter((entry) => !incomingIds.has(entry.id));
          if (dropped.length > 0) {
            throw new ApiError(
              403,
              'Nur die Leitung (Studioleitung) kann Stundeneinträge löschen. Bitte wende dich bei falsch gestempelten Zeiten an deine Studioleitung.',
              { forbiddenDelete: true },
            );
          }
        }
      }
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
