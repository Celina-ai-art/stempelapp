export function sendJson(response, status, payload) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(payload));
}

export function methodNotAllowed(response, allowed) {
  response.setHeader('Allow', allowed.join(', '));
  return sendJson(response, 405, { ok: false, error: 'Methode nicht erlaubt.' });
}

/** Liest einen JSON-Body – funktioniert mit Vercel-Parsing und rohen Node-Requests. */
export async function readJsonBody(request) {
  const raw = request.body;
  if (raw !== undefined && raw !== null) {
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }
    if (Buffer.isBuffer(raw)) {
      try {
        return JSON.parse(raw.toString('utf8'));
      } catch {
        return null;
      }
    }
    if (typeof raw === 'object') return raw;
    return null;
  }

  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of request) {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      total += buffer.length;
      if (total > 64 * 1024) return null;
      chunks.push(buffer);
    }
    if (chunks.length === 0) return null;
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}
