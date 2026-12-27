import { beforeEach, describe, expect, it, vi } from 'vitest';

const blobState = vi.hoisted(() => ({
  blobs: new Map<string, string>(),
  deletedPaths: [] as string[],
}));

vi.mock('@vercel/blob', () => ({
  list: async ({ prefix = '' }: { prefix?: string }) => ({
    blobs: Array.from(blobState.blobs.keys())
      .filter((pathname) => pathname.startsWith(prefix))
      .map((pathname) => ({ pathname, url: `mock://${pathname}`, size: 10, uploadedAt: new Date() })),
  }),
  get: async (pathname: string) => {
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
    blobState.blobs.set(pathname, String(body));
    return { pathname };
  },
  del: async (pathOrPaths: string | string[]) => {
    const paths = Array.isArray(pathOrPaths) ? pathOrPaths : [pathOrPaths];
    for (const p of paths) {
      blobState.deletedPaths.push(p);
      blobState.blobs.delete(p);
    }
  },
}));

// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import teamHandler from '../../api/team.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import authHandler from '../../api/auth.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import timesheetHandler from '../../api/timesheet.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import employerHandler from '../../api/employer.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { createUserRecord, saveUser } from '../../api/_lib/users.js';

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

function cookieFrom(res: ReturnType<typeof mockResponse>): string {
  const raw = res.headers['set-cookie'] || '';
  return raw.split(';')[0];
}

async function call(handler: unknown, method: string, body?: unknown, cookie?: string, query: Record<string, unknown> = {}) {
  const res = mockResponse();
  const headers: Record<string, string> = cookie ? { cookie } : {};
  await (handler as (req: unknown, res: unknown) => Promise<void>)(
    { method, body, headers, query },
    res,
  );
  return { status: res.statusCode, data: JSON.parse(res.body || '{}'), raw: res };
}

describe('Mitarbeiter:innen löschen – API & Schutzregeln', () => {
  let chefCookie: string;
  let chefId: string;

  beforeEach(async () => {
    blobState.blobs.clear();
    blobState.deletedPaths.length = 0;
    const chef = createUserRecord({
      name: 'Kim Chef',
      email: 'chef@studio.test',
      password: 'ChefPasswort123',
      role: 'chef',
      existingCount: 0,
    });
    await saveUser(chef);
    chefId = chef.id;
    const login = await call(authHandler, 'POST', { action: 'login', email: 'chef@studio.test', password: 'ChefPasswort123' });
    chefCookie = cookieFrom(login.raw);
  });

  it('legt Mitarbeiter an, löscht sie auf Wunsch mit Zeiten und sperrt deren Login sofort', async () => {
    const created = await call(teamHandler, 'POST', { name: 'Maya Mitarbeit', email: 'maya@studio.test', password: 'MayaPass123', role: 'mitarbeiter' }, chefCookie);
    expect(created.status).toBe(201);
    const mayaId = created.data.user.id as string;

    // Maya meldet sich an und synchronisiert Arbeitszeiten auf den Server.
    const mayaLogin = await call(authHandler, 'POST', { action: 'login', email: 'maya@studio.test', password: 'MayaPass123' });
    const mayaCookie = cookieFrom(mayaLogin.raw);
    const tsSave = await call(timesheetHandler, 'PUT', {
      baseRevision: 0,
      projects: [],
      entries: [{ id: 'entry-00000001', type: 'work', start: '2026-12-20T08:00:00.000Z', end: '2026-12-20T12:00:00.000Z' }],
    }, mayaCookie);
    expect(tsSave.status).toBe(200);

    // Mitarbeiterin selbst darf niemanden löschen.
    const denied = await call(teamHandler, 'DELETE', { id: chefId }, mayaCookie);
    expect(denied.status).toBe(403);

    // Chef löscht Maya (Standard: inkl. Server-Zeiten).
    const del = await call(teamHandler, 'DELETE', { id: mayaId }, chefCookie);
    expect(del.status).toBe(200);
    expect(del.data.deletedId).toBe(mayaId);

    // Konto- und Zeiten-Datei sind aus dem Store gelöscht.
    expect(blobState.deletedPaths).toContain(`users/${mayaId}.json`);
    expect(blobState.deletedPaths).toContain(`timesheets/${mayaId}.json`);
    expect(blobState.blobs.has(`timesheets/${mayaId}.json`)).toBe(false);

    // Maya ist aus Team, Verzeichnis und Arbeitgeberliste verschwunden.
    const teamAfter = await call(teamHandler, 'GET', undefined, chefCookie);
    expect(teamAfter.data.members.map((u: { id: string }) => u.id)).toEqual([chefId]);
    expect(teamAfter.data.directory.map((u: { id: string }) => u.id)).toEqual([chefId]);
    const empMembers = await call(employerHandler, 'GET', undefined, chefCookie);
    expect(empMembers.data.members).toHaveLength(1);

    // Bestehende Session von Maya gilt nicht mehr und Login schlägt fehl.
    const sessionAfter = await call(authHandler, 'GET', undefined, mayaCookie);
    expect(sessionAfter.data.user).toBeNull();
    const relogin = await call(authHandler, 'POST', { action: 'login', email: 'maya@studio.test', password: 'MayaPass123' });
    expect(relogin.status).toBe(401);

    // Protokoll im Arbeitgeberbereich enthält den Löschvorgang mit verantwortlicher Person.
    const auditTeam = await call(employerHandler, 'GET', undefined, chefCookie, { view: 'audit', kind: 'team' });
    expect(auditTeam.status).toBe(200);
    const events = auditTeam.data.events.filter((e: { action: string }) => e.action === 'user-deleted');
    expect(events).toHaveLength(1);
    expect(events[0].actorName).toBe('Kim Chef');
    expect(events[0].employeeName).toBe('Maya Mitarbeit');
  });

  it('kann Server-Zeiten auf Wunsch behalten und verbietet Selbst-Löschung', async () => {
    // Selbst-Löschung blockieren
    const selfDel = await call(teamHandler, 'DELETE', { id: chefId }, chefCookie);
    expect(selfDel.status).toBe(400);
    expect(selfDel.data.error).toMatch(/eigenes Konto/);

    const created = await call(teamHandler, 'POST', { name: 'Leo Kurz', email: 'leo@studio.test', password: 'LeoPass12345', role: 'mitarbeiter' }, chefCookie);
    const leoId = created.data.user.id as string;
    const leoCookie = cookieFrom((await call(authHandler, 'POST', { action: 'login', email: 'leo@studio.test', password: 'LeoPass12345' })).raw);
    await call(timesheetHandler, 'PUT', {
      baseRevision: 0,
      projects: [],
      entries: [{ id: 'entry-00000009', type: 'work', start: '2026-12-20T08:00:00.000Z', end: '2026-12-20T12:00:00.000Z' }],
    }, leoCookie);

    // Ohne Zeiten-Löschung (deleteTimes: false) bleibt die Zeitendatei erhalten.
    const del = await call(teamHandler, 'DELETE', { id: leoId, deleteTimes: false }, chefCookie);
    expect(del.status).toBe(200);
    expect(blobState.blobs.has(`timesheets/${leoId}.json`)).toBe(true);

    // Unbekannte ID → 404.
    const again = await call(teamHandler, 'DELETE', { id: leoId }, chefCookie);
    expect(again.status).toBe(404);
  });
});
