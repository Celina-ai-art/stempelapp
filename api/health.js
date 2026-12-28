import { APP_RELEASE, isStorageConfigured } from './_lib/config.js';
import { applyCors } from './_lib/cors.js';
import { sendJson } from './_lib/http.js';
import { getMailStatus } from './_lib/mail-config.js';

export default async function handler(request, response) {
  if (applyCors(request, response)) return;
  response.setHeader('Cache-Control', 'no-store');
  let emailConfigured = false;
  let mailProvider = null;
  try {
    const status = await getMailStatus();
    emailConfigured = Boolean(status.effective.configured);
    mailProvider = status.effective.provider || null;
  } catch {
    emailConfigured = false;
  }
  return sendJson(response, 200, {
    ok: true,
    app: 'stempel',
    version: APP_RELEASE,
    emailConfigured,
    mailProvider,
    storageConfigured: isStorageConfigured(),
  });
}
