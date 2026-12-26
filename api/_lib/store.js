import { get, put } from '@vercel/blob';

const PREFIX = 'vacation-requests';

function pathFor(id) {
  return `${PREFIX}/${id}.json`;
}

export function isValidRequestId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(id);
}

export async function saveRequest(request) {
  await put(pathFor(request.id), JSON.stringify(request), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

export async function loadRequest(id) {
  if (!isValidRequestId(id)) return null;
  const result = await get(pathFor(id), { access: 'private', useCache: false });
  if (!result) return null;
  const text = await new Response(result.stream).text();
  const parsed = JSON.parse(text);
  return parsed && typeof parsed === 'object' ? parsed : null;
}
