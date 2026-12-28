import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { applyCors } from './_lib/cors.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import { getEffectiveMailConfig, getMailStatus, resetMailConfig, saveMailConfig } from './_lib/mail-config.js';
import { sendTestEmail } from './_lib/email.js';
import { requireChef } from './_lib/users.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateTestRecipient(value) {
  const email = typeof value === 'string' ? value.trim() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, 'Bitte gib eine gültige E-Mail-Adresse für die Testnachricht an.');
  }
  return email;
}

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    const chef = await requireChef(request, 'Nur die Studioleitung kann den E-Mail-Versand einrichten.');

    if (request.method === 'GET') {
      const status = await getMailStatus();
      return sendJson(response, 200, { ok: true, ...status });
    }

    if (request.method === 'PUT') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
      }
      if (body.reset === true) {
        await resetMailConfig();
        const status = await getMailStatus();
        return sendJson(response, 200, { ok: true, ...status });
      }
      await saveMailConfig(body, chef);
      const status = await getMailStatus();
      return sendJson(response, 200, { ok: true, ...status });
    }

    if (request.method === 'DELETE') {
      await resetMailConfig();
      const status = await getMailStatus();
      return sendJson(response, 200, { ok: true, ...status });
    }

    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object' || body.action !== 'test') {
        return sendJson(response, 400, { ok: false, error: 'Unbekannte Aktion.' });
      }
      const effective = await getEffectiveMailConfig();
      if (!effective) {
        throw new ApiError(400, 'Bitte richte zuerst einen E-Mail-Versand ein und speichere die Angaben.');
      }
      const to = body.to ? validateTestRecipient(body.to) : effective.fromEmail;
      const delivery = await sendTestEmail(to);
      if (delivery.status === 'not_configured') {
        throw new ApiError(400, 'Bitte richte zuerst einen E-Mail-Versand ein und speichere die Angaben.');
      }
      return sendJson(response, 200, { ok: true, to, delivery });
    }

    return methodNotAllowed(response, ['GET', 'PUT', 'POST', 'DELETE']);
  } catch (error) {
    return handleApiError(response, error, 'E-Mail-Einstellungen');
  }
}
