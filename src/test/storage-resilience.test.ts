import { beforeEach, describe, expect, it, vi } from 'vitest';

const blobState = vi.hoisted(() => ({
  fail: true,
  blobs: new Map<string, string>(),
}));

vi.mock('@vercel/blob', () => {
  const ensureHealthy = () => {
    if (blobState.fail) throw new Error('Vercel Blob: This store has been suspended.');
  };
  return {
    list: async ({ prefix = '' }: { prefix?: string }) => {
      ensureHealthy();
      return {
        blobs: Array.from(blobState.blobs.keys())
          .filter((pathname) => pathname.startsWith(prefix))
          .map((pathname) => ({ pathname, url: `mock://${pathname}`, size: 10, uploadedAt: new Date() })),
      };
    },
    get: async (pathname: string) => {
      ensureHealthy();
      const text = blobState.blobs.get(pathname);
      if (!text) return null;
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(text));
            controller.close();
          },
        }),
      };
    },
    put: async (pathname: string, body: string) => {
      ensureHealthy();
      blobState.blobs.set(pathname, String(body));
      return { pathname };
    },
  };
});

// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import { listJson, saveJson } from '../../api/_lib/store.js';
// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import { listUsers } from '../../api/_lib/users.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import authHandler from '../../api/auth.js';

function mockResponse() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    setHeader(name: string, value: string) {
      res.headers[name.toLowerCase()] = value;
    },
    end(chunk?: string) {
      if (chunk) res.body += chunk;
    },
  };
  return res;
}

async function callAuth(method: string, body?: unknown) {
  const res = mockResponse();
  await authHandler({ method, body, headers: {} }, res);
  return { status: res.statusCode, data: JSON.parse(res.body) };
}

describe('Datenspeicher-Ausfall (Schutz vor falschem Erststart)', () => {
  beforeEach(() => {
    blobState.fail = true;
    blobState.blobs.clear();
  });

  it('gibt bei suspendiertem Blob niemals eine leere Kundenliste vor', async () => {
    blobState.blobs.set(
      'users/11111111-1111-4111-8111-111111111111.json',
      JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', name: 'Kim', email: 'kim@studio.de', role: 'chef' }),
    );
    await expect(listJson('users/')).rejects.toMatchObject({ status: 503, storageUnavailable: true });
    await expect(listUsers()).rejects.toMatchObject({ status: 503 });
    await expect(saveJson('users/test.json', {})).rejects.toMatchObject({ status: 503 });
  });

  it('meldet bei Speicher-Ausfall setupRequired=false statt Studio-Registrierung', async () => {
    const status = await callAuth('GET');
    expect(status.status).toBe(503);
    expect(status.data.storageUnavailable).toBe(true);
    expect(status.data.setupRequired).toBe(false);

    // Auch eine öffentliche Registrierung wird abgelehnt und legt keinen Account an.
    const reg = await callAuth('POST', {
      action: 'register',
      name: 'Test Person',
      email: 'test@studio.test',
      password: 'Passwort12345',
    });
    expect(reg.status).toBe(503);
    expect(reg.data.storageUnavailable).toBe(true);
    expect(blobState.blobs.size).toBe(0);
  });

  it('funktioniert im Normalfall weiterhin (Erststart nur bei wirklich leerem Store)', async () => {
    blobState.fail = false;
    const empty = await callAuth('GET');
    expect(empty.status).toBe(200);
    expect(empty.data.setupRequired).toBe(true);
    expect(empty.data.storageUnavailable).toBeUndefined();

    const reg = await callAuth('POST', {
      action: 'register',
      name: 'Kim Studio',
      email: 'chef@studio.test',
      password: 'Passwort12345',
    });
    expect(reg.status).toBe(201);
    expect(reg.data.user.role).toBe('chef');

    // Danach ist die Registrierung geschlossen (409).
    const second = await callAuth('POST', {
      action: 'register',
      name: 'Zweite Person',
      email: 'zwei@studio.test',
      password: 'Passwort12345',
    });
    expect(second.status).toBe(409);
  });
});
