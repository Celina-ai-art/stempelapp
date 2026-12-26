import { APP_RELEASE, isEmailConfigured, isStorageConfigured } from './_lib/config.js';

export default function handler(_request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.status(200).json({
    ok: true,
    app: 'stempel',
    version: APP_RELEASE,
    emailConfigured: isEmailConfigured(),
    storageConfigured: isStorageConfigured(),
  });
}
