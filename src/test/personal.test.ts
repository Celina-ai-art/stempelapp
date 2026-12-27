import { describe, expect, it } from 'vitest';
import type { Absence, AppState, Project, TimeEntry, VacationRequest } from '../types';
import { cloneDefaultSettings } from '../lib/seed';
import { buildActivityLog, getPersonalStats, getVacationSummary } from '../lib/personal';

function at(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString();
}

function project(id: string, name: string, createdAt = at('2026-12-01', '08:00')): Project {
  return {
    id,
    name,
    note: '',
    color: 'coral',
    archived: false,
    createdAt,
  };
}

function entry(partial: Partial<TimeEntry> & Pick<TimeEntry, 'start'>): TimeEntry {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    type: partial.type ?? 'work',
    start: partial.start,
    end: partial.end === undefined ? at('2026-12-21', '12:00') : partial.end,
    projectId: partial.projectId ?? null,
    note: partial.note ?? '',
    linkedWorkId: partial.linkedWorkId,
    createdAt: partial.createdAt ?? partial.start,
    updatedAt: partial.updatedAt ?? partial.createdAt ?? partial.start,
  };
}

function absence(
  id: string,
  type: Absence['type'],
  startDate: string,
  endDate: string,
  createdAt = at('2026-12-01', '09:00'),
): Absence {
  return { id, type, startDate, endDate, note: '', createdAt, updatedAt: createdAt };
}

function request(
  id: string,
  status: VacationRequest['status'],
  startDate: string,
  endDate: string,
  workingDays: number,
  createdAt = at('2026-12-10', '10:00'),
  updatedAt = createdAt,
): VacationRequest {
  return {
    id,
    startDate,
    endDate,
    note: '',
    employeeName: 'Maya Schneider',
    employeeEmail: 'maya@studio.test',
    approverEmail: 'chef@studio.test',
    workingDays,
    status,
    createdAt,
    updatedAt,
    decidedAt: status === 'pending' ? null : updatedAt,
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    version: 2,
    settings: cloneDefaultSettings(),
    projects: [],
    entries: [],
    absences: [],
    vacationRequests: [],
    trackingStartDate: '2026-12-21',
    ...overrides,
  };
}

describe('Persönliche Urlaubsübersicht', () => {
  it('zählt genehmigten Urlaub, reserviert offene Anträge und ignoriert abgelehnte', () => {
    const state = makeState({
      settings: { ...cloneDefaultSettings(), vacationDays: 20 },
      absences: [absence('a1', 'urlaub', '2026-12-28', '2026-12-29')],
      vacationRequests: [
        request('v1', 'pending', '2026-12-28', '2026-12-29', 2),
        request('v2', 'approved', '2026-12-28', '2026-12-29', 2),
        request('v3', 'rejected', '2026-12-24', '2026-12-25', 2),
        request('v4', 'withdrawn', '2026-12-24', '2026-12-25', 2),
        request('v5', 'pending', '2027-01-04', '2027-01-08', 5),
      ],
    });
    const summary = getVacationSummary(state, 2026);
    expect(summary).toMatchObject({
      year: 2026,
      entitlement: 20,
      used: 2,
      planned: 2,
      open: 16,
      progress: 20,
    });
  });

  it('kürzt Anträge und Abwesenheiten am Jahresrand auf Arbeitstage im Jahr', () => {
    const state = makeState({
      absences: [absence('a1', 'urlaub', '2025-12-29', '2026-01-02')],
      vacationRequests: [request('v1', 'pending', '2026-12-30', '2027-01-04', 4)],
    });
    const summary = getVacationSummary(state, 2026);
    // 29.12.2025–2.1.2026: Arbeitstage im Jahr 2026 sind 1.1. (Feiertag zählt als Werktag) und 2.1. → 2 Tage.
    expect(summary.used).toBe(2);
    // 30.12.2026–4.1.2027: Arbeitstage im Jahr 2026 sind 30. und 31.12. → 2 Tage.
    expect(summary.planned).toBe(2);
  });

  it('bleibt bei 0 Urlaubstagen und ohne Anspruch stabil', () => {
    const state = makeState({ settings: { ...cloneDefaultSettings(), vacationDays: 0 } });
    const summary = getVacationSummary(state, 2026);
    expect(summary).toMatchObject({ entitlement: 0, used: 0, planned: 0, open: 0, progress: 0 });
  });
});

describe('Meine Statistik', () => {
  it('berechnet Netto-Arbeitszeit, Soll, Saldo, Top-Projekt und Abwesenheitstage', () => {
    const state = makeState({
      projects: [project('p1', 'Website Relaunch'), project('p2', 'Branding')],
      entries: [
        entry({
          id: 'w1',
          start: at('2026-12-21', '09:00'),
          end: at('2026-12-21', '17:00'),
          projectId: 'p1',
          createdAt: at('2026-12-21', '08:55'),
        }),
        entry({
          id: 'b1',
          type: 'break',
          start: at('2026-12-21', '12:00'),
          end: at('2026-12-21', '12:30'),
          linkedWorkId: 'w1',
          createdAt: at('2026-12-21', '13:00'),
        }),
        entry({
          id: 'w2',
          start: at('2026-12-22', '09:00'),
          end: at('2026-12-22', '10:00'),
          projectId: 'p2',
        }),
      ],
      absences: [
        absence('a1', 'urlaub', '2026-12-28', '2026-12-29'),
        absence('a2', 'krank', '2026-12-30', '2026-12-30'),
      ],
    });
    const now = Date.parse(at('2026-12-22', '18:00'));
    const stats = getPersonalStats(state, 2026, now);
    expect(stats.workSeconds).toBe(8.5 * 3600);
    expect(stats.targetSeconds).toBe(16 * 3600);
    expect(stats.saldoSeconds).toBe(-7.5 * 3600);
    expect(stats.vacationDays).toBe(2);
    expect(stats.sickDays).toBe(1);
    expect(stats.topProject).toMatchObject({ id: 'p1', name: 'Website Relaunch', seconds: 7.5 * 3600 });
  });

  it('liefert ohne Einträge Nullwerte und kein Top-Projekt', () => {
    const state = makeState({ trackingStartDate: null });
    const stats = getPersonalStats(state, 2026, Date.parse(at('2026-12-22', '18:00')));
    expect(stats.workSeconds).toBe(0);
    expect(stats.targetSeconds).toBe(0);
    expect(stats.saldoSeconds).toBe(0);
    expect(stats.topProject).toBeNull();
  });

  it('rechnet Azubispot-Einträge mit 12 Stunden an', () => {
    const state = makeState({
      projects: [project('p1', 'Azubispot'), project('p2', 'PowerPoint')],
      entries: [
        entry({
          id: 'w1',
          start: at('2026-12-21', '09:00'),
          end: at('2026-12-21', '10:00'),
          projectId: 'p1',
        }),
        entry({
          id: 'w2',
          start: at('2026-12-21', '11:00'),
          end: at('2026-12-21', '12:00'),
          projectId: 'p2',
        }),
      ],
    });
    const stats = getPersonalStats(state, 2026, Date.parse(at('2026-12-22', '18:00')));
    expect(stats.workSeconds).toBe(13 * 3600);
    expect(stats.topProject).toMatchObject({ id: 'p1', name: 'Azubispot', seconds: 12 * 3600 });
  });
});

describe('Protokoll', () => {
  it('führt Aktionen chronologisch und enthält Statuswechsel von Anträgen', () => {
    const state = makeState({
      projects: [project('p1', 'Website Relaunch', at('2026-12-01', '08:00'))],
      entries: [
        entry({
          id: 'w1',
          start: at('2026-12-21', '09:00'),
          end: at('2026-12-21', '12:00'),
          projectId: 'p1',
          createdAt: at('2026-12-21', '08:50'),
          updatedAt: at('2026-12-21', '12:05'),
        }),
      ],
      absences: [absence('a1', 'krank', '2026-12-22', '2026-12-22', at('2026-12-22', '08:00'))],
      vacationRequests: [
        request(
          'v1',
          'approved',
          '2026-12-28',
          '2026-12-29',
          2,
          at('2026-12-10', '10:00'),
          at('2026-12-12', '09:00'),
        ),
      ],
    });
    const events = buildActivityLog(state);
    const titles = events.map((event) => event.title);
    expect(titles).toContain('Projekt angelegt');
    expect(titles).toContain('Arbeitszeit erfasst');
    expect(titles).toContain('Eintrag bearbeitet');
    expect(titles).toContain('Krankmeldung eingetragen');
    expect(titles).toContain('Urlaubsantrag eingereicht');
    expect(titles).toContain('Urlaubsantrag genehmigt');
    // Neueste Aktion zuerst.
    expect(Date.parse(events[0].at)).toBeGreaterThanOrEqual(Date.parse(events[events.length - 1].at));
    expect(events[0].title).toBe('Krankmeldung eingetragen');
    const approved = events.find((event) => event.title === 'Urlaubsantrag genehmigt');
    expect(approved?.at).toBe(at('2026-12-12', '09:00'));
    expect(approved?.detail).toContain('2 Arbeitstage');
  });

  it('erzeugt ohne Daten ein leeres Protokoll', () => {
    expect(buildActivityLog(makeState())).toEqual([]);
  });
});
