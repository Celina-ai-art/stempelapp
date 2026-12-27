/**
 * CORS für die native Capacitor-App (Android/iOS). Die Web-App läuft auf
 * derselben Origin wie die API und braucht kein CORS; die gebündelte App läuft
 * unter https://localhost (Android) bzw. capacitor://localhost (iOS) und ruft
 * die Vercel-API mit Sitzungs-Cookies auf.
 */
export const NATIVE_APP_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost'];

export function isNativeAppOrigin(origin) {
  return typeof origin === 'string' && NATIVE_APP_ORIGINS.includes(origin);
}

/** Setzt CORS-Header für erlaubte App-Origins und beantwortet Preflight-Anfragen. */
export function applyCors(request, response) {
  const origin = request?.headers?.origin;
  if (isNativeAppOrigin(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    response.setHeader('Access-Control-Max-Age', '600');
    const existingVary = response.getHeader('Vary');
    response.setHeader('Vary', existingVary ? `${existingVary}, Origin` : 'Origin');
  }
  if (request?.method === 'OPTIONS') {
    response.statusCode = 204;
    response.end();
    return true;
  }
  return false;
}
