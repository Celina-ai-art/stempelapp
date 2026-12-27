import crypto from 'node:crypto';
import { applyCors } from './_lib/cors.js';
import { methodNotAllowed, readJsonBody, sendJson } from './_lib/http.js';
import { ApiError, handleApiError } from './_lib/errors.js';
import { isValidRequestId, listJson, loadJson, saveJson } from './_lib/store.js';
import { requireChef, requireSessionUser } from './_lib/users.js';

const FEEDBACK_PREFIX = 'feedback/';
const CATEGORIES = ['idee', 'verbesserung', 'erfahrung', 'fehler'];
const STATUSES = ['open', 'done'];
const TITLE_MAX = 120;
const TEXT_MIN = 5;
const TEXT_MAX = 2000;

function feedbackPath(id) {
  return `${FEEDBACK_PREFIX}${id}.json`;
}

function normalizeCategory(value) {
  return CATEGORIES.includes(value) ? value : null;
}

function normalizeStatus(value) {
  return STATUSES.includes(value) ? value : 'open';
}

/** Öffentliche Sicht auf einen Eintrag – ohne interne Speicherfelder. */
export function publicFeedback(item) {
  return {
    id: item.id,
    category: CATEGORIES.includes(item.category) ? item.category : 'idee',
    title: typeof item.title === 'string' ? item.title : '',
    text: typeof item.text === 'string' ? item.text : '',
    authorId: item.authorId,
    authorName: typeof item.authorName === 'string' ? item.authorName : '',
    authorRole: item.authorRole === 'chef' ? 'chef' : 'mitarbeiter',
    createdAt: item.createdAt,
    updatedAt: item.updatedAt ?? item.createdAt,
    status: normalizeStatus(item.status),
    response: typeof item.response === 'string' ? item.response : '',
    respondedAt: typeof item.respondedAt === 'string' ? item.respondedAt : null,
    respondedByName: typeof item.respondedByName === 'string' ? item.respondedByName : '',
  };
}

function sortNewestFirst(items) {
  return [...items].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

async function loadAllFeedback() {
  const loaded = await listJson(FEEDBACK_PREFIX);
  return loaded
    .map((entry) => entry.data)
    .filter((item) => item && item.deleted !== true && typeof item.id === 'string' && typeof item.authorId === 'string')
    .map(publicFeedback);
}

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  try {
    const me = await requireSessionUser(request);
    const isChef = me.role === 'chef';

    if (request.method === 'GET') {
      const all = await loadAllFeedback();
      const items = isChef ? all : all.filter((item) => item.authorId === me.id);
      return sendJson(response, 200, { ok: true, items: sortNewestFirst(items), isChef });
    }

    if (request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
      }
      const category = normalizeCategory(body.category);
      if (!category) throw new ApiError(400, 'Bitte wähle eine Kategorie aus.');
      const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ') : '';
      if (title.length > TITLE_MAX) {
        throw new ApiError(400, `Der Titel darf höchstens ${TITLE_MAX} Zeichen lang sein.`);
      }
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (text.length < TEXT_MIN) {
        throw new ApiError(400, 'Bitte beschreibe deine Idee oder Erfahrung mit mindestens 5 Zeichen.');
      }
      if (text.length > TEXT_MAX) {
        throw new ApiError(400, 'Dein Feedback darf höchstens 2.000 Zeichen lang sein.');
      }

      const nowIso = new Date().toISOString();
      const item = {
        id: crypto.randomUUID(),
        category,
        title,
        text,
        authorId: me.id,
        authorName: me.name,
        authorRole: me.role === 'chef' ? 'chef' : 'mitarbeiter',
        createdAt: nowIso,
        updatedAt: nowIso,
        status: 'open',
        response: '',
        respondedAt: null,
        respondedByName: '',
      };
      await saveJson(feedbackPath(item.id), item);
      return sendJson(response, 201, { ok: true, item: publicFeedback(item) });
    }

    if (request.method === 'PATCH') {
      const chef = await requireChef(request);
      const body = await readJsonBody(request);
      if (!body || typeof body !== 'object') {
        return sendJson(response, 400, { ok: false, error: 'Ungültige Anfrage.' });
      }
      const id = typeof body.id === 'string' ? body.id : '';
      if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Feedback-ID.');
      const existing = await loadJson(feedbackPath(id));
      if (!existing || existing.deleted === true || typeof existing.id !== 'string') {
        throw new ApiError(404, 'Dieser Eintrag wurde nicht gefunden.');
      }

      const nowIso = new Date().toISOString();
      const updated = { ...existing };
      if ('response' in body) {
        const reply = typeof body.response === 'string' ? body.response.trim() : '';
        if (reply.length > TEXT_MAX) {
          throw new ApiError(400, 'Die Antwort darf höchstens 2.000 Zeichen lang sein.');
        }
        updated.response = reply;
        updated.respondedAt = reply ? nowIso : null;
        updated.respondedByName = reply ? chef.name : '';
      }
      if ('status' in body) {
        if (!STATUSES.includes(body.status)) throw new ApiError(400, 'Unbekannter Status.');
        updated.status = body.status;
      }
      updated.updatedAt = nowIso;
      await saveJson(feedbackPath(id), updated);
      return sendJson(response, 200, { ok: true, item: publicFeedback(updated) });
    }

    if (request.method === 'DELETE') {
      const rawId = request.query?.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!isValidRequestId(id)) throw new ApiError(400, 'Ungültige Feedback-ID.');
      const existing = await loadJson(feedbackPath(id));
      if (!existing || existing.deleted === true || typeof existing.id !== 'string') {
        throw new ApiError(404, 'Dieser Eintrag wurde nicht gefunden.');
      }
      if (existing.authorId !== me.id && !isChef) {
        throw new ApiError(403, 'Nur eigene Einträge können gelöscht werden.');
      }
      await saveJson(feedbackPath(id), { ...existing, deleted: true, updatedAt: new Date().toISOString() });
      return sendJson(response, 200, { ok: true });
    }

    return methodNotAllowed(response, ['GET', 'POST', 'PATCH', 'DELETE']);
  } catch (error) {
    return handleApiError(response, error, 'Feedback-API');
  }
}
