import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockStore = vi.hoisted(() => ({
  data: new Map<string, unknown>(),
  listCalls: 0,
  reset() {
    mockStore.data.clear();
    mockStore.listCalls = 0;
  },
}));

vi.mock('../../api/_lib/store.js', () => {
  const isValidRequestId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
  return {
    isValidRequestId,
    deleteJson: async (pathname: string) => {
      mockStore.data.delete(pathname);
    },
    saveJson: async (pathname: string, value: unknown) => {
      mockStore.data.set(pathname, structuredClone(value));
    },
    loadJson: async (pathname: string) =>
      mockStore.data.has(pathname) ? structuredClone(mockStore.data.get(pathname)) : null,
    listJson: async (prefix: string) => {
      mockStore.listCalls += 1;
      return Array.from(mockStore.data.entries())
        .filter(([key]) => key.startsWith(prefix))
        .map(([pathname, value]) => ({ pathname, data: structuredClone(value) }));
    },
    saveRequest: async (request: { id: string }) => {
      mockStore.data.set(`vacation-requests/${request.id}.json`, structuredClone(request));
    },
    loadRequest: async (id: string) =>
      mockStore.data.has(`vacation-requests/${id}.json`)
        ? structuredClone(mockStore.data.get(`vacation-requests/${id}.json`))
        : null,
  };
});

// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import { listUsers, saveUser } from '../../api/_lib/users.js';
// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import { createNotification, listNotifications, markAllNotificationsRead } from '../../api/_lib/notifications.js';
// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import { countPendingByOwner, listOwnRequests, listPendingRequests } from '../../api/_lib/vacations.js';

const USER_A = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';

describe('Effiziente Sammel-Dokumente & automatische Migration', () => {
  beforeEach(() => {
    mockStore.reset();
  });

  it('übernimmt Bestandskonten beim ersten Lesen und listet danach ohne listJson', async () => {
    // Bestandsdaten liegen nur in den alten Einzeldateien vor (kein Index).
    mockStore.data.set(
      `users/${USER_A}.json`,
      { id: USER_A, name: 'Kim', email: 'kim@studio.de', role: 'chef', createdAt: '2026-12-01T10:00:00.000Z' },
    );
    mockStore.data.set(
      `users/${USER_B}.json`,
      { id: USER_B, name: 'Mia', email: 'mia@studio.de', role: 'mitarbeiter', createdAt: '2026-12-02T10:00:00.000Z' },
    );

    const first = await listUsers();
    expect(first.map((u: { id: string }) => u.id)).toEqual([USER_A, USER_B]);
    expect(mockStore.listCalls).toBe(1); // genau eine einmalige Migration

    for (let i = 0; i < 20; i += 1) {
      expect(await listUsers()).toHaveLength(2);
    }
    expect(mockStore.listCalls).toBe(1); // keine weiteren list-Aufrufe!

    // Neues Konto landet ohne listJson im Index.
    await saveUser({
      id: 'cccccccc-3333-4333-8333-cccccccccccc',
      name: 'Leo',
      email: 'leo@studio.de',
      role: 'mitarbeiter',
      createdAt: '2026-12-03T10:00:00.000Z',
    });
    const after = await listUsers();
    expect(after).toHaveLength(3);
    expect(mockStore.listCalls).toBe(1);
  });

  it('migriert Benachrichtigungen in eine Box und liest sie danach ohne listJson', async () => {
    mockStore.data.set(`notifications/${USER_B}/11111111-aaaa-4111-8111-111111111111.json`, {
      id: '11111111-aaaa-4111-8111-111111111111',
      userId: USER_B,
      type: 'vacation-approved',
      title: 'Urlaub genehmigt',
      message: 'Freu dich!',
      link: '/abwesenheiten',
      createdAt: '2026-12-20T10:00:00.000Z',
      readAt: null,
    });

    const migrated = await listNotifications(USER_B);
    expect(migrated).toHaveLength(1);
    expect(migrated[0]).toMatchObject({ type: 'vacation-approved', title: 'Urlaub genehmigt' });
    expect(mockStore.listCalls).toBe(1);

    await createNotification(USER_B, { type: 'time-corrected', title: 'Angepasst', message: 'Neu', link: '/zeiten' });
    const updated = await listNotifications(USER_B);
    expect(updated).toHaveLength(2);
    expect(updated[0].type).toBe('time-corrected');

    const readCount = await markAllNotificationsRead(USER_B);
    expect(readCount).toBe(2);
    expect(mockStore.listCalls).toBe(1); // immer noch keine weiteren list-Aufrufe
  });

  it('übernimmt bestehende Urlaubsanträge in den Sammel-Index', async () => {
    mockStore.data.set('vacation-requests/req-00000001.json', {
      id: 'req-00000001',
      ownerId: USER_B,
      startDate: '2027-02-01',
      endDate: '2027-02-02',
      workingDays: 2,
      employeeName: 'Mia',
      status: 'pending',
      createdAt: '2026-12-20T10:00:00.000Z',
    });

    const own = await listOwnRequests(USER_B);
    expect(own).toHaveLength(1);
    expect((await countPendingByOwner())[USER_B]).toBe(1);
    expect((await listPendingRequests(null)).map((r: { id: string }) => r.id)).toContain('req-00000001');
    expect(mockStore.listCalls).toBe(1); // einmal migriert, danach nur noch get

    await listOwnRequests(USER_B);
    await countPendingByOwner();
    expect(mockStore.listCalls).toBe(1);
  });
});
