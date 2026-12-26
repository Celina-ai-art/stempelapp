import { get, list, put } from '@vercel/blob';

const VACATION_PREFIX = 'vacation-requests';

function vacationPath(id) {
  return `${VACATION_PREFIX}/${id}.json`;
}

export function isValidRequestId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
}

/** Speichert beliebiges JSON privat im Blob-Store (überschreibt vorhandene Dateien). */
export async function saveJson(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

export async function loadJson(pathname) {
  const result = await get(pathname, { access: 'private', useCache: false });
  if (!result) return null;
  const text = await new Response(result.stream).text();
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** Lädt alle JSON-Dateien unter einem Präfix (z. B. `users/` oder `conversations/`). */
export async function listJson(prefix) {
  const result = await list({ prefix, limit: 1000, mode: 'expanded' });
  const blobs = Array.isArray(result.blobs) ? result.blobs : [];
  const loaded = await Promise.all(
    blobs.map(async (blob) => {
      try {
        const data = await loadJson(blob.pathname);
        return data ? { pathname: blob.pathname, data } : null;
      } catch {
        return null;
      }
    }),
  );
  return loaded.filter(Boolean);
}

export async function saveRequest(request) {
  await saveJson(vacationPath(request.id), request);
}

export async function loadRequest(id) {
  if (!isValidRequestId(id)) return null;
  return loadJson(vacationPath(id));
}
