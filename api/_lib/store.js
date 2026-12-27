import { del, get, list, put } from '@vercel/blob';
import { StorageUnavailableError } from './errors.js';

const VACATION_PREFIX = 'vacation-requests';

function vacationPath(id) {
  return `${VACATION_PREFIX}/${id}.json`;
}

export function isValidRequestId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
}

function toStorageError(cause, action) {
  const detail = cause instanceof Error ? cause.message : String(cause ?? '');
  // Technisches Detail nur im Server-Log behalten, UI bekommt die ruhige Meldung.
  console.error(`Blob ${action} fehlgeschlagen:`, detail);
  return new StorageUnavailableError(undefined, cause);
}

/** Speichert beliebiges JSON privat im Blob-Store (überschreibt vorhandene Dateien). */
export async function saveJson(pathname, data) {
  try {
    await put(pathname, JSON.stringify(data), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  } catch (cause) {
    throw toStorageError(cause, 'put');
  }
}

export async function loadJson(pathname) {
  let result;
  try {
    result = await get(pathname, { access: 'private', useCache: false });
  } catch (cause) {
    throw toStorageError(cause, 'get');
  }
  if (!result) return null;
  const text = await new Response(result.stream).text();
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Lädt alle JSON-Dateien unter einem Präfix (z. B. `users/` oder `conversations/`).
 * Wichtig: Ein Lese-Ausfall des Speichers wird geworfen und niemals zu einer
 * leeren Liste gemacht – sonst wirkt ein defekter Store wie „keine Konten“.
 */
export async function listJson(prefix) {
  let result;
  try {
    result = await list({ prefix, limit: 1000, mode: 'expanded' });
  } catch (cause) {
    throw toStorageError(cause, 'list');
  }
  const blobs = Array.isArray(result.blobs) ? result.blobs : [];
  const loaded = await Promise.all(
    blobs.map(async (blob) => {
      const data = await loadJson(blob.pathname);
      return data ? { pathname: blob.pathname, data } : null;
    }),
  );
  return loaded.filter(Boolean);
}

export async function deleteJson(pathname) {
  try {
    await del(pathname);
  } catch (cause) {
    throw toStorageError(cause, 'delete');
  }
}

export async function saveRequest(request) {
  await saveJson(vacationPath(request.id), request);
}

export async function loadRequest(id) {
  if (!isValidRequestId(id)) return null;
  return loadJson(vacationPath(id));
}
