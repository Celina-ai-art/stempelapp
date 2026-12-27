/**
 * Zentrale API-Anbindung. In der Web-/PWA-Version bleiben die Aufrufe relativ
 * (`/api/...`). Für die gebündelte Android-/iOS-App (Capacitor) wird beim Build
 * `VITE_API_BASE_URL` auf die Live-Adresse gesetzt, damit Anmeldung, Team,
 * Urlaubsanträge, Nachrichten, Feedback und Benachrichtigungen weiterhin den
 * Vercel-Server erreichen.
 */
const configuredBase =
  typeof import.meta.env.VITE_API_BASE_URL === 'string' ? import.meta.env.VITE_API_BASE_URL.trim() : '';

export const API_BASE_URL = configuredBase.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

/** fetch mit absoluter API-Basis und Sitzungs-Cookies (auch über App-Origins hinweg). */
export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), {
    ...init,
    credentials: 'include',
  });
}

/** Erkennt die native Capacitor-App (Android/iOS) zur Laufzeit oder beim Mobile-Build. */
export function isNativeApp(): boolean {
  if (import.meta.env.VITE_MOBILE_APP === '1') return true;
  if (typeof window === 'undefined') return false;
  const capacitor = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(capacitor?.isNativePlatform?.());
}
