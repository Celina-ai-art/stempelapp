import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
const currentViewer = vi.hoisted(() => ({ user: null as null | { id: string; role: string; name: string } }));

vi.mock('../../api/_lib/store.js', () => {
  const isValidRequestId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
  return {
    isValidRequestId,
    deleteJson: async (pathname: string) => {
      store.delete(pathname);
    },
    saveJson: async (pathname: string, data: unknown) => {
      store.set(pathname, structuredClone(data));
    },
    loadJson: async (pathname: string) => (store.has(pathname) ? structuredClone(store.get(pathname)) : null),
    listJson: async (prefix: string) =>
      Array.from(store.entries())
        .filter(([key]) => key.startsWith(prefix))
        .map(([pathname, data]) => ({ pathname, data: structuredClone(data) })),
    saveRequest: async (request: { id: string }) => {
      store.set(`vacation-requests/${request.id}.json`, structuredClone(request));
    },
    loadRequest: async (id: string) =>
      store.has(`vacation-requests/${id}.json`) ? structuredClone(store.get(`vacation-requests/${id}.json`)) : null,
  };
});

vi.mock('../../api/_lib/users.js', async () => {
  // @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
  const { ApiError } = await import('../../api/_lib/errors.js');
  const chefUser = { id: 'chef-00000001', name: 'Kim Chef', email: 'kim@studio.de', role: 'chef', color: '#2b3bff', active: true, createdAt: '2026-01-01T00:00:00.000Z' };
  const employeeUser = { id: 'emp-00000001', name: 'Mia Mitarbeit', email: 'mia@studio.de', role: 'mitarbeiter', color: '#ff5c35', active: true, createdAt: '2026-01-02T00:00:00.000Z', employmentType: 'vollzeit', vacationDays: 28, dailyHours: [8, 8, 8, 8, 8, 0, 0] };
  const users = [chefUser, employeeUser];
  const sanitizeAdminUser = (u: (typeof users)[number]) => ({ ...u });
  const requireSessionUser = async () => {
    if (!currentViewer.user) throw new ApiError(401, 'Bitte melde dich an.');
    return users.find((u) => u.id === currentViewer.user?.id) ?? currentViewer.user;
  };
  const requireChef = async (_request: unknown, message?: string) => {
    const me = await requireSessionUser();
    if (me.role !== 'chef') throw new ApiError(403, message || 'Nur die Studioleitung.');
    return me;
  };
  return {
    sanitizeAdminUser,
    requireSessionUser,
    requireChef,
    getSessionUser: async () => users.find((u) => u.id === currentViewer.user?.id) ?? null,
    listUsers: async () => users.map((u) => ({ ...u })),
    getUser: async (id: string) => users.find((u) => u.id === id) ?? null,
  };
});

// Die Fehlerbehandlung prüft `instanceof ApiError` aus errors.js – hier mitgeben, damit Statuscodes greifen.
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import employerHandler from '../../api/employer.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import timesheetHandler from '../../api/timesheet.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import vacationsHandler from '../../api/vacations.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import vacationDecisionHandler from '../../api/vacation-decision.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { decideRequest } from '../../api/_lib/vacations.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { listNotifications } from '../../api/_lib/notifications.js';

function mockResponse() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    headers,
    body: '',
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    end(chunk?: string) {
      if (chunk) res.body += chunk;
    },
  };
  return res;
}

async function call(handler: unknown, { method = 'GET', query = {}, body, origin }: Record<string, unknown> = {}) {
  const res = mockResponse();
  const req = { method, query, body, headers: origin ? { origin } : {} };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (handler as any)(req, res);
  return { status: res.statusCode, data: JSON.parse(res.body || '{}'), headers: res.headers };
}

describe('Arbeitgeber-API & Zeiten-Sync (Endpunkte mit Speicher-Mock)', () => {
  beforeEach(() => {
    store.clear();
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
  });

  it('blockiert Mitarbeiter:innen und Gäste im Arbeitgeberbereich', async () => {
    const asEmployee = await call(employerHandler);
    expect(asEmployee.status).toBe(403);

    currentViewer.user = null;
    const asGuest = await call(employerHandler);
    expect(asGuest.status).toBe(401);

    const vacationScope = await call(vacationsHandler, { query: { scope: 'all' } });
    expect(vacationScope.status).toBe(401);
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
    const vacationScopeEmp = await call(vacationsHandler, { query: { scope: 'all' } });
    expect(vacationScopeEmp.status).toBe(403);
  });

  it('synchronisiert Zeiten pro Konto mit Revisions-Schutz', async () => {
    const first = await call(timesheetHandler, {
      method: 'PUT',
      body: {
        baseRevision: 0,
        projects: [{ id: 'proj-00000001', name: 'Schulen', color: 'sage' }],
        entries: [
          {
            id: 'entry-00000001',
            type: 'work',
            start: '2026-12-26T08:00:00.000Z',
            end: '2026-12-26T16:00:00.000Z',
            projectId: 'proj-00000001',
          },
        ],
      },
    });
    expect(first.status).toBe(200);
    expect(first.data.timesheet.revision).toBe(1);

    const conflict = await call(timesheetHandler, {
      method: 'PUT',
      body: { baseRevision: 0, projects: [], entries: [] },
    });
    expect(conflict.status).toBe(409);
    expect(conflict.data.conflict).toBe(true);
    expect(conflict.data.timesheet.revision).toBe(1);

    // Anderes Konto hat eigenen Zeitenstand.
    currentViewer.user = { id: 'chef-00000001', role: 'chef', name: 'Kim Chef' };
    const other = await call(timesheetHandler, { method: 'GET' });
    expect(other.data.timesheet).toBeNull();
    expect(other.data.revision).toBe(0);
  });

  it('lässt die Arbeitgeber:in Zeiten korrigieren, dokumentiert und benachrichtigt die Person', async () => {
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
    await call(timesheetHandler, {
      method: 'PUT',
      body: {
        baseRevision: 0,
        projects: [],
        entries: [
          {
            id: 'entry-00000001',
            type: 'work',
            start: '2026-12-26T08:00:00.000Z',
            end: '2026-12-26T16:00:00.000Z',
            projectId: null,
          },
        ],
      },
    });

    currentViewer.user = { id: 'chef-00000001', role: 'chef', name: 'Kim Chef' };
    // Ohne Grund schlägt die Korrektur fehl.
    const noReason = await call(employerHandler, {
      method: 'POST',
      body: {
        action: 'correct-entry',
        userId: 'emp-00000001',
        baseRevision: 1,
        correction: { action: 'update', entryId: 'entry-00000001', entry: { type: 'work', start: '2026-12-26T09:00:00.000Z', end: '2026-12-26T17:00:00.000Z' } },
      },
    });
    expect(noReason.status).toBe(400);

    // Veraltete Revision → 409 mit frischem Zeitenstand.
    const stale = await call(employerHandler, {
      method: 'POST',
      body: {
        action: 'correct-entry',
        userId: 'emp-00000001',
        baseRevision: 0,
        correction: { action: 'delete', entryId: 'entry-00000001', reason: 'Alt' },
      },
    });
    expect(stale.status).toBe(409);

    // Eigene Zeiten werden nicht über den Arbeitgeberbereich bearbeitet.
    const selfEdit = await call(employerHandler, {
      method: 'POST',
      body: {
        action: 'correct-entry',
        userId: 'chef-00000001',
        baseRevision: 0,
        correction: { action: 'delete', entryId: 'entry-00000001', reason: 'Eigene Zeit' },
      },
    });
    expect(selfEdit.status).toBe(400);

    const fixed = await call(employerHandler, {
      method: 'POST',
      body: {
        action: 'correct-entry',
        userId: 'emp-00000001',
        baseRevision: 1,
        correction: {
          action: 'update',
          entryId: 'entry-00000001',
          entry: { type: 'work', start: '2026-12-26T08:30:00.000Z', end: '2026-12-26T16:30:00.000Z', projectId: null, note: '' },
          reason: 'Vernünftig: falsche Uhrzeit eingestempelt',
        },
      },
    });
    expect(fixed.status).toBe(200);
    expect(fixed.data.timesheet.revision).toBe(2);

    // Audit-Protokoll enthält die Änderung.
    const audit = await call(employerHandler, { query: { view: 'audit', kind: 'time' } });
    expect(audit.status).toBe(200);
    expect(audit.data.events).toHaveLength(1);
    expect(audit.data.events[0].action).toBe('update');
    expect(audit.data.events[0].actorName).toBe('Kim Chef');
    expect(audit.data.events[0].employeeName).toBe('Mia Mitarbeit');
    expect(audit.data.events[0].reason).toContain('falsche Uhrzeit');

    // Mitarbeiter:in hat eine Benachrichtigung vom Typ time-corrected erhalten.
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
    const own = await call(timesheetHandler, { method: 'GET' });
    expect(own.data.timesheet.entries[0].start).toBe('2026-12-26T08:30:00.000Z');
    const notifications = await listNotifications('emp-00000001');
    expect(notifications.filter((item: { type: string }) => item.type === 'time-corrected')).toHaveLength(1);
    expect(notifications[0].link).toBe('/zeiten');
  });

  it('protokolliert Urlaubsentscheidungen und verbietet Selbstgenehmigung', async () => {
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
    const created = await call(vacationsHandler, {
      method: 'POST',
      body: {
        startDate: '2026-12-28',
        endDate: '2026-12-29',
        workingDays: 2,
        note: 'Kurzurlaub',
        employeeName: 'Mia Mitarbeit',
        employeeEmail: 'mia@studio.de',
        approverEmail: 'kim@studio.de',
      },
    });
    expect(created.status).toBe(201);
    const requestId = created.data.request.id as string;

    // Selbstgenehmigung durch eine Mitarbeiterin ist verboten.
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
    await expect(
      decideRequest({ headers: {}, method: 'POST' }, { id: requestId, decision: 'approved' }),
    ).rejects.toMatchObject({ status: 403 });
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mia Mitarbeit' };
    const selfApproveHttp = await call(vacationDecisionHandler, { method: 'POST', body: { id: requestId, decision: 'approved' } });
    expect(selfApproveHttp.status).toBe(403);

    // Chef-Liste zeigt den offenen Antrag.
    currentViewer.user = { id: 'chef-00000001', role: 'chef', name: 'Kim Chef' };
    const all = await call(vacationsHandler, { query: { scope: 'all' } });
    expect(all.status).toBe(200);
    expect(all.data.requests).toHaveLength(1);

    await expect(
      decideRequest({ headers: {}, method: 'POST' }, { id: requestId, decision: 'approved' }),
    ).resolves.toMatchObject({ request: { status: 'approved' } });

    // Eigener Antrag des Chefs: Selbstgenehmigung blockiert.
    store.set(
      `vacation-requests/chef-own-req-1.json`,
      {
        id: 'chef-own-req-1',
        startDate: '2027-01-11',
        endDate: '2027-01-12',
        workingDays: 2,
        note: 'Eigen',
        employeeName: 'Kim Chef',
        employeeEmail: 'kim@studio.de',
        approverEmail: 'kim@studio.de',
        status: 'pending',
        ownerId: 'chef-00000001',
        createdAt: '2026-12-27T08:00:00.000Z',
        updatedAt: '2026-12-27T08:00:00.000Z',
      },
    );
    await expect(
      decideRequest({ headers: {}, method: 'POST' }, { id: 'chef-own-req-1', decision: 'approved' }),
    ).rejects.toMatchObject({ status: 403 });

    const audit = await call(employerHandler, { query: { view: 'audit', kind: 'vacation' } });
    expect(audit.data.events).toHaveLength(1);
    expect(audit.data.events[0]).toMatchObject({ kind: 'vacation', action: 'approved', employeeName: 'Mia Mitarbeit' });
  });

  it('antwortet mit CORS-Headern für native App-Origins', async () => {
    const res = await call(timesheetHandler, { method: 'GET', origin: 'https://localhost' });
    expect(res.headers['access-control-allow-origin']).toBe('https://localhost');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});
