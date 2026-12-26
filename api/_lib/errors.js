import { sendJson } from './http.js';

export class ApiError extends Error {
  constructor(status, message, extra = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.extra = extra;
  }
}

export function handleApiError(response, error, label = 'API') {
  if (error instanceof ApiError) {
    return sendJson(response, error.status, { ok: false, error: error.message, ...(error.extra ?? {}) });
  }
  console.error(`${label}:`, error instanceof Error ? error.message : error);
  return sendJson(response, 500, {
    ok: false,
    error: 'Der Server konnte die Anfrage nicht verarbeiten. Bitte versuche es später erneut.',
  });
}
