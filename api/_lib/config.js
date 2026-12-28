export const APP_NAME = 'Stempel';
export const APP_RELEASE = '1.12.1';
export const APPROVAL_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function getBaseUrl(request) {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const forwardedProto = String(request.headers['x-forwarded-proto'] ?? '').split(',')[0].trim();
  const forwardedHost = String(request.headers['x-forwarded-host'] ?? '').split(',')[0].trim();
  const proto = forwardedProto || (process.env.VERCEL ? 'https' : 'http');
  const host = forwardedHost || request.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

export function getTokenSecret() {
  const secret = process.env.VACATION_TOKEN_SECRET?.trim();
  if (secret) return secret;
  // Lokale Entwicklung ohne Vercel-Umgebung erlauben; in Produktion muss das Secret gesetzt sein.
  if (process.env.VERCEL_ENV === 'production') return null;
  return 'stempel-local-development-secret';
}

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET?.trim() || process.env.VACATION_TOKEN_SECRET?.trim();
  if (secret) return secret;
  if (process.env.VERCEL_ENV === 'production') return null;
  return 'stempel-local-auth-secret';
}

export function getMailFrom() {
  return process.env.MAIL_FROM?.trim() || 'Stempel <onboarding@resend.dev>';
}

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isStorageConfigured() {
  return Boolean(process.env.BLOB_STORE_ID?.trim() || process.env.BLOB_READ_WRITE_TOKEN?.trim());
}
