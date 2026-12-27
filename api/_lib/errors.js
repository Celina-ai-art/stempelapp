import { sendJson } from './http.js';

export const STORAGE_UNAVAILABLE_MESSAGE =
  'Der Datenspeicher ist gerade nicht erreichbar. Deine bestehenden Daten werden nicht überschrieben – bitte versuche es in Kürze erneut.';

export class ApiError extends Error {
  constructor(status, message, extra = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.extra = extra;
  }
}

/**
 * Ausfall des zugrunde liegenden Speichers (z. B. gesperrter Blob-Store, Netzwerkfehler).
 * Darf NIEMALS als „leerer Speicher / kein Konto vorhanden“ interpretiert werden.
 */
export class StorageUnavailableError extends Error {
  constructor(message = STORAGE_UNAVAILABLE_MESSAGE, cause = null) {
    super(message);
    this.name = 'StorageUnavailableError';
    this.status = 503;
    this.storageUnavailable = true;
    if (cause) this.cause = cause;
  }
}

export function isStorageUnavailable(error) {
  if (!error) return false;
  if (error instanceof StorageUnavailableError || error.storageUnavailable === true) return true;
  const msg = String(error.message || '');
  return /store has been suspended|Failed to fetch blob|blob.*(error|unavailable|quota|limit)/i.test(msg);
}

export function handleApiError(response, error, label = 'API') {
  if (error instanceof ApiError) {
    return sendJson(response, error.status, { ok: false, error: error.message, ...(error.extra ?? {}) });
  }
  if (isStorageUnavailable(error)) {
    console.error(`${label} (Speicher):`, error instanceof Error ? error.message : error);
    return sendJson(response, 503, {
      ok: false,
      storageUnavailable: true,
      setupRequired: false,
      error: error instanceof StorageUnavailableError ? error.message : STORAGE_UNAVAILABLE_MESSAGE,
    });
  }
  console.error(`${label}:`, error instanceof Error ? error.message : error);
  return sendJson(response, 500, {
    ok: false,
    error: 'Der Server konnte die Anfrage nicht verarbeiten. Bitte versuche es später erneut.',
  });
}
