import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDayStats, getRangeStats } from '../lib/time';
import { cloneDefaultSettings, createInitialState } from '../lib/seed';
import type { AppState, TimeEntry } from '../types';

const store = vi.hoisted(() => new Map<string, unknown>());
const currentViewer = vi.hoisted(() => ({ user: null as null | { id: string; role: string; name: string } }));

vi.mock('../../api/_lib/store.js', () => {
  const isValidRequestId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
  return {
    isValidRequestId,
    saveJson: async (pathname: string, data: unknown) => {
      store.set(pathname, structuredClone(data));
    },
    loadJson: async (pathname: string) => (store.has(pathname) ? structuredClone(store.get(pathname)) : null),
    listJson: async (prefix: string) =>
      Array.from(store.entries())
        .filter(([key]) => key.startsWith(prefix))
        .map(([pathname, data]) => ({ pathname, data: structuredClone(data) })),
    deleteJson: async (pathname: string) => {
      store.delete(pathname);
    },
  };
});

vi.mock('../../api/_lib/users.js', async () => {
  // @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
  const { ApiError } = await import('../../api/_lib/errors.js');
  const chef = { id: 'chef-00000001', name: 'Leitung', role: 'chef' };
  return {
    requireSessionUser: async () => {
      const u = currentViewer.user;
      if (!u) throw new ApiError(401, 'Nicht angemeldet.');
      return u;
    },
    sanitizeAdminUser: (u: unknown) => u,
    getUser: async (id: string) => (id === chef.id ? chef : { id: 'emp-00000001', name: 'Mitarbeiter', role: 'mitarbeiter' }),
    requireChef: async () => {
      const u = currentViewer.user;
      if (!u || u.role !== 'chef') throw new ApiError(403, 'Nur die Studioleitung.');
      return chef;
    },
  };
});

// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import timesheetHandler from '../../api/timesheet.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import employerHandler from '../../api/employer.js';

function mockResponse() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    setHeader() {},
    end(chunk?: string) {
      if (chunk) res.body += chunk;
    },
  };
  return res;
}

async function putTimesheet(baseRevision: number, entries: unknown[]) {
  const res = mockResponse();
  await timesheetHandler({ method: 'PUT', query: {}, body: { baseRevision, entries, projects: [] }, headers: {} }, res);
  return { status: res.statusCode, data: JSON.parse(res.body) };
}

const baseEntry = {
  id: 'entry-00000001',
  type: 'work',
  start: '2026-12-26T08:00:00.000Z',
  end: '2026-12-26T16:00:00.000Z',
  projectId: null,
  note: '',
};

describe('Nur die Leitung darf Stundeneinträge löschen (Server-Schutz)', () => {
  beforeEach(async () => {
    store.clear();
    currentViewer.user = { id: 'emp-00000001', role: 'mitarbeiter', name: 'Mitarbeiter' };
    const r = await putTimesheet(0, [baseEntry]);
    expect(r.status).toBe(200);
  });

  it('verweigert das Löschen vorhandener Einträge durch Mitarbeiter:innen beim Sync (403)', async () => {
    // Leeres Array würde den Eintrag löschen → verboten.
    const drop = await putTimesheet(1, []);
    expect(drop.status).toBe(403);
    expect(drop.data.forbiddenDelete).toBe(true);

    // Eintrag steht weiterhin auf dem Server (Leitung sieht Mitarbeiter-Stand).
    currentViewer.user = { id: 'chef-00000001', role: 'chef', name: 'Leitung' };
    const res = mockResponse();
    await employerHandler({ method: 'GET', query: { view: 'timesheet', userId: 'emp-00000001' }, headers: {} }, res);
    expect(JSON.parse(res.body).timesheet.entries).toHaveLength(1);
  });

  it('erlaubt Mitarbeiter:innen weiterhin neue Einträge und Änderungen (ohne Löschung)', async () => {
    const edited = { ...baseEntry, end: '2026-12-26T17:00:00.000Z' };
    const added = { ...baseEntry, id: 'entry-00000002', start: '2026-12-27T08:00:00.000Z', end: '2026-12-27T10:00:00.000Z' };
    const ok = await putTimesheet(1, [edited, added]);
    expect(ok.status).toBe(200);

    // Veraltete baseRevision liefert weiterhin 409 (Konfliktprüfung vor Löschprüfung).
    const stale = await putTimesheet(1, [edited]);
    expect(stale.status).toBe(409);
  });

  it('erlaubt der Leitung (chef) das Löschen von Mitarbeiter-Einträgen über den Arbeitgeberbereich', async () => {
    currentViewer.user = { id: 'chef-00000001', role: 'chef', name: 'Leitung' };
    const res = mockResponse();
    await employerHandler(
      {
        method: 'POST',
        query: {},
        headers: {},
        body: {
          action: 'correct-entry',
          userId: 'emp-00000001',
          baseRevision: 1,
          correction: { action: 'delete', entryId: 'entry-00000001', reason: 'Falsch gestempelt – von der Leitung korrigiert' },
        },
      },
      res,
    );
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.timesheet.entries).toHaveLength(0);
  });
});

describe('Genehmigter Urlaub: automatisch 8 Stunden pro Arbeitstag', () => {
  const monday = '2026-12-21'; // Montag
  const saturday = '2026-12-26';

  function makeState(overrides: Partial<AppState> = {}): AppState {
    const settings = cloneDefaultSettings();
    return { ...createInitialState(settings), trackingStartDate: '2026-12-14', ...overrides };
  }

  const vacation = {
    id: 'abs-urlaub-1',
    type: 'urlaub' as const,
    startDate: monday,
    endDate: monday,
    note: '',
    requestId: 'req-1',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  it('rechnet an Urlaubstagen fest 8 Stunden an, auch wenn Wochenplan anders oder noch keine Zeiten existieren', () => {
    // Wochenplan auf 6 Std. Mo gestellt -> Urlaub rechnet trotzdem 8 Std. an.
    const customHours = makeState({
      absences: [vacation],
      settings: { ...cloneDefaultSettings(), dailyHours: [6, 6, 6, 6, 6, 0, 0] },
    });
    const day = getDayStats(monday, customHours, Date.parse('2026-12-21T18:00:00'));
    expect(day.creditSeconds).toBe(8 * 3600);
    expect(day.workSeconds + day.creditSeconds).toBe(8 * 3600);

    // Noch keinerlei Stempel-Eintrag im Konto (trackingStartDate null)
    const beforeStart = makeState({ trackingStartDate: null, absences: [vacation] });
    const dayEarly = getDayStats(monday, beforeStart, Date.parse('2026-12-21T18:00:00'));
    expect(dayEarly.creditSeconds).toBe(8 * 3600);
    expect(dayEarly.saldoSeconds).toBe(0);

    // Samstag ohne Tages-Soll -> keine 8 Std. Urlaubsanrechnung
    const satVacation = makeState({ absences: [{ ...vacation, startDate: saturday, endDate: saturday }] });
    expect(getDayStats(saturday, satVacation).creditSeconds).toBe(0);
  });

  it('zeigt Urlaubsstunden in der Jahres-/Wochensumme an', () => {
    const state = makeState({ absences: [vacation], entries: [] as TimeEntry[] });
    const range = getRangeStats(monday, '2026-12-24', state, Date.parse('2026-12-28T18:00:00'), true);
    expect(range.creditSeconds).toBe(8 * 3600);
    // Inkl. 25.12. (1. Weihnachtsfeiertag) kommen 8 Std. Feiertagsgutschrift dazu.
    const withHoliday = getRangeStats(monday, '2026-12-25', state, Date.parse('2026-12-28T18:00:00'), true);
    expect(withHoliday.creditSeconds).toBe(2 * 8 * 3600);
  });
});
