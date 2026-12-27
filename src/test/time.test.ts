import { describe, expect, it } from 'vitest';
import type { Absence, AppState, Project, Settings, TimeEntry } from '../types';
import { DEFAULT_SETTINGS, cloneDefaultSettings } from '../lib/seed';
import { AZUBISPOT_SECONDS, getCategoryCreditSeconds } from '../lib/categories';
import {
  canShiftPeriodForward,
  entrySeconds,
  getActiveEntry,
  getDayStats,
  getPeriod,
  getPeriodBuckets,
  getProjectBreakdown,
  getProjectTotals,
  getRangeStats,
  rawEntrySeconds,
  roundSeconds,
  shiftPeriod,
  workEntrySeconds,
  workingDaysBetween,
} from '../lib/time';
import { formatDuration, formatDurationWords, formatSignedDuration, formatTimer } from '../lib/format';

function at(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString();
}

function entry(partial: Partial<TimeEntry> & Pick<TimeEntry, 'start'>): TimeEntry {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    type: partial.type ?? 'work',
    start: partial.start,
    end: partial.end === undefined ? at('2026-12-21', '12:00') : partial.end,
    projectId: partial.projectId ?? null,
    note: partial.note ?? '',
    createdAt: partial.start,
    updatedAt: partial.start,
  };
}

function project(id: string, overrides: Partial<Project> = {}): Project {
  return {
    id,
    name: `Projekt ${id}`,
    note: '',
    color: 'coral',
    archived: false,
    createdAt: at('2026-12-01', '08:00'),
    ...overrides,
  };
}

function absence(id: string, type: Absence['type'], startDate: string, endDate: string): Absence {
  return { id, type, startDate, endDate, note: '', createdAt: startDate, updatedAt: startDate };
}

function makeState(overrides: Partial<AppState> = {}, settings: Partial<Settings> = {}): AppState {
  return {
    version: 2,
    settings: { ...cloneDefaultSettings(), ...settings },
    projects: [],
    entries: [],
    absences: [],
    vacationRequests: [],
    trackingStartDate: '2026-12-01',
    ...overrides,
  };
}

describe('Formatierung', () => {
  it('formatiert Dauern, Timer und Salden deutsch', () => {
    expect(formatDuration(7 * 3600 + 42 * 60 + 59)).toBe('7:42 Std.');
    expect(formatDuration(0)).toBe('0:00 Std.');
    expect(formatTimer(3 * 3600 + 5 * 60 + 9)).toBe('03:05:09');
    expect(formatTimer(27 * 3600 + 61)).toBe('27:01:01');
    expect(formatSignedDuration(42 * 60)).toBe('+0:42 Std.');
    expect(formatSignedDuration(-(75 * 60))).toBe('−1:15 Std.');
    expect(formatSignedDuration(-30)).toBe('+0:00 Std.');
    expect(formatDurationWords(0)).toBe('0 Min.');
    expect(formatDurationWords(25)).toBe('< 1 Min.');
    expect(formatDurationWords(42 * 60)).toBe('42 Min.');
    expect(formatDurationWords(3 * 3600)).toBe('3 Std.');
    expect(formatDurationWords(3 * 3600 + 5 * 60)).toBe('3 Std. 5 Min.');
  });
});

describe('Rundung und Eintragsdauern', () => {
  it('rundet nur abgeschlossene Arbeitsblöcke', () => {
    expect(roundSeconds(7 * 60, 5)).toBe(300);
    expect(roundSeconds(8 * 60, 5)).toBe(600);
    expect(roundSeconds(12 * 60, 10)).toBe(600);
    expect(roundSeconds(12 * 60, 0)).toBe(720);

    const started = new Date('2026-12-21T10:00:00').getTime();
    const closed = entry({ start: new Date(started).toISOString(), end: new Date(started + 7 * 60 * 1000).toISOString() });
    const active = entry({ start: new Date(started).toISOString(), end: null });
    const pause = entry({
      type: 'break',
      start: new Date(started).toISOString(),
      end: new Date(started + 7 * 60 * 1000).toISOString(),
    });
    const now = started + 3 * 60 * 1000;

    expect(entrySeconds(closed, now, 5)).toBe(300);
    expect(entrySeconds(closed, now, 0)).toBe(420);
    expect(entrySeconds(active, now, 5)).toBe(180);
    expect(entrySeconds(pause, now, 5)).toBe(420);
    expect(rawEntrySeconds(active, now)).toBe(180);
  });

  it('liefert den laufenden Eintrag', () => {
    const active = entry({ id: 'aktiv', start: at('2026-12-21', '09:00'), end: null });
    expect(getActiveEntry([entry({ id: 'alt', start: at('2026-12-20', '09:00') }), active])?.id).toBe('aktiv');
    expect(getActiveEntry([])).toBeNull();
  });
});

describe('Tages- und Zeitraumskennzahlen', () => {
  it('berechnet Tagessoll nach Wochentag', () => {
    const state = makeState();
    expect(getDayStats('2026-12-21', state, Date.parse(at('2026-12-21', '18:00'))).targetSeconds).toBe(8 * 3600);
    expect(getDayStats('2026-12-26', state, Date.parse(at('2026-12-26', '18:00'))).targetSeconds).toBe(0);
  });

  it('berechnet ohne erfassten Eintrag und vor dem Erfassungsbeginn kein Soll (keine Minusstunden)', () => {
    const empty = makeState({ trackingStartDate: null });
    for (const dateKey of ['2026-12-21', '2026-12-22', '2026-12-26']) {
      const day = getDayStats(dateKey, empty, Date.parse(at('2026-12-26', '18:00')));
      expect(day.targetSeconds).toBe(0);
      expect(day.creditSeconds).toBe(0);
      expect(day.saldoSeconds).toBe(0);
    }
    const emptyRange = getRangeStats('2026-12-01', '2026-12-31', empty, Date.parse(at('2026-12-26', '18:00')), true);
    expect(emptyRange.days).toHaveLength(0);
    expect(emptyRange.targetSeconds).toBe(0);
    expect(emptyRange.saldoSeconds).toBe(0);

    const startedLater = makeState({ trackingStartDate: '2026-12-23' });
    const before = getDayStats('2026-12-22', startedLater, Date.parse(at('2026-12-26', '18:00')));
    expect(before.targetSeconds).toBe(0);
    expect(before.saldoSeconds).toBe(0);
    const onStart = getDayStats('2026-12-23', startedLater, Date.parse(at('2026-12-26', '18:00')));
    expect(onStart.targetSeconds).toBe(8 * 3600);
    expect(onStart.saldoSeconds).toBe(-8 * 3600);

    const month = getRangeStats('2026-12-01', '2026-12-31', startedLater, Date.parse(at('2026-12-26', '18:00')), true);
    // Nur 23.–25.12. sind Arbeitstage ab Erfassungsbeginn (3 × 8 Std.).
    expect(month.targetSeconds).toBe(3 * 8 * 3600);
    expect(month.days).toHaveLength(4);
  });

  it('summiert Arbeitszeit, Pausen und Saldo eines Tages', () => {
    const now = Date.parse(at('2026-12-21', '16:30'));
    const state = makeState({
      projects: [project('p1')],
      entries: [
        entry({ start: at('2026-12-21', '08:00'), end: at('2026-12-21', '12:00'), projectId: 'p1' }),
        entry({ type: 'break', start: at('2026-12-21', '12:00'), end: at('2026-12-21', '12:30') }),
        entry({ start: at('2026-12-21', '12:30'), end: at('2026-12-21', '16:30'), projectId: 'p1' }),
      ],
    });
    const day = getDayStats('2026-12-21', state, now);
    expect(day.workSeconds).toBe(8 * 3600);
    expect(day.breakSeconds).toBe(30 * 60);
    expect(day.targetSeconds).toBe(8 * 3600);
    expect(day.saldoSeconds).toBe(0);
    expect(day.workEntries).toHaveLength(2);
    expect(day.breakEntries).toHaveLength(1);
  });

  it('rechnet laufende Einträge live mit', () => {
    const state = makeState({
      entries: [entry({ start: at('2026-12-21', '08:00'), end: null })],
    });
    const day = getDayStats('2026-12-21', state, Date.parse(at('2026-12-21', '09:30')));
    expect(day.workSeconds).toBe(90 * 60);
    expect(day.activeEntry?.end).toBeNull();
    expect(day.saldoSeconds).toBe(-6.5 * 3600);
  });

  it('erkennt bezahlte Abwesenheiten als erfülltes Soll und neutrale als Soll-Ausfall', () => {
    const now = Date.parse(at('2026-12-22', '18:00'));
    const vacationState = makeState({ absences: [absence('a1', 'urlaub', '2026-12-21', '2026-12-21')] });
    const vacationDay = getDayStats('2026-12-21', vacationState, now);
    expect(vacationDay.creditSeconds).toBe(8 * 3600);
    expect(vacationDay.targetSeconds).toBe(8 * 3600);
    expect(vacationDay.saldoSeconds).toBe(0);
    expect(vacationDay.absenceType).toBe('urlaub');

    const sickState = makeState({ absences: [absence('a2', 'krank', '2026-12-21', '2026-12-21')] });
    const sickDay = getDayStats('2026-12-21', sickState, now);
    expect(sickDay.creditSeconds).toBe(8 * 3600);
    expect(sickDay.saldoSeconds).toBe(0);

    const unpaidState = makeState({ absences: [absence('a3', 'unbezahlt', '2026-12-21', '2026-12-21')] });
    const unpaidDay = getDayStats('2026-12-21', unpaidState, now);
    expect(unpaidDay.creditSeconds).toBe(0);
    expect(unpaidDay.targetSeconds).toBe(0);
    expect(unpaidDay.saldoSeconds).toBe(0);

    const workOnVacation = makeState({
      absences: [absence('a1', 'urlaub', '2026-12-21', '2026-12-21')],
      entries: [entry({ start: at('2026-12-21', '09:00'), end: at('2026-12-21', '11:00') })],
    });
    expect(getDayStats('2026-12-21', workOnVacation, now).saldoSeconds).toBe(2 * 3600);
  });

  it('kürzt laufende Zeiträume bis heute und lässt abgeschlossene unangetastet', () => {
    const state = makeState(
      {
        absences: [absence('a1', 'urlaub', '2026-12-23', '2026-12-23')],
        entries: [entry({ start: at('2026-12-21', '08:00'), end: at('2026-12-21', '16:00') })],
      },
    );
    const now = Date.parse(at('2026-12-23', '12:00'));
    const currentWeek = getRangeStats('2026-12-21', '2026-12-27', state, now, true);
    expect(currentWeek.effectiveEndKey).toBe('2026-12-23');
    expect(currentWeek.days).toHaveLength(3);
    expect(currentWeek.targetSeconds).toBe(3 * 8 * 3600);
    expect(currentWeek.creditSeconds).toBe(8 * 3600);
    expect(currentWeek.workSeconds).toBe(8 * 3600);
    // Montag 8 Std. gearbeitet, Dienstag fehlt (−8 Std.), Mittwoch Urlaub (anerkannt).
    expect(currentWeek.saldoSeconds).toBe(-8 * 3600);

    const pastWeek = getRangeStats('2026-12-14', '2026-12-20', state, now, true);
    expect(pastWeek.effectiveEndKey).toBe('2026-12-20');
    expect(pastWeek.targetSeconds).toBe(5 * 8 * 3600);
    expect(pastWeek.saldoSeconds).toBe(-5 * 8 * 3600);

    const future = getRangeStats('2026-12-28', '2027-01-03', state, now, true);
    expect(future.days).toHaveLength(0);
    expect(future.targetSeconds).toBe(0);
  });

  it('zählt Arbeitstage laut individuellem Wochenplan', () => {
    const state = makeState({}, { dailyHours: [8, 4, 8, 4, 8, 4, 0] });
    expect(workingDaysBetween('2026-12-21', '2026-12-27', state.settings)).toBe(6);
    expect(workingDaysBetween('2026-12-26', '2026-12-27', state.settings)).toBe(1);
    expect(workingDaysBetween('2026-12-27', '2026-12-27', state.settings)).toBe(0);
    expect(workingDaysBetween('2026-12-22', '2026-12-21', state.settings)).toBe(0);
  });
});

describe('Zeiträume und Chart-Buckets', () => {
  const now = Date.parse(at('2026-12-26', '15:00'));

  it('bildet Woche, Monat, Quartal und Jahr korrekt', () => {
    const anchor = new Date('2026-12-26T12:00:00');
    const week = getPeriod('week', anchor);
    expect(week.startKey).toBe('2026-12-21');
    expect(week.endKey).toBe('2026-12-27');
    expect(week.label).toBe('KW 52 · 21.–27. Dez. 2026');

    const month = getPeriod('month', anchor);
    expect(month.startKey).toBe('2026-12-01');
    expect(month.endKey).toBe('2026-12-31');
    expect(month.label).toBe('Dezember 2026');

    const quarter = getPeriod('quarter', anchor);
    expect(quarter.startKey).toBe('2026-10-01');
    expect(quarter.endKey).toBe('2026-12-31');
    expect(quarter.label).toBe('Q4 2026');

    const year = getPeriod('year', anchor);
    expect(year.startKey).toBe('2026-01-01');
    expect(year.endKey).toBe('2026-12-31');
    expect(year.label).toBe('2026');

    expect(canShiftPeriodForward('month', anchor, new Date(now))).toBe(false);
    expect(canShiftPeriodForward('month', shiftPeriod('month', anchor, -1), new Date(now))).toBe(true);
    expect(canShiftPeriodForward('week', shiftPeriod('week', anchor, -1), new Date(now))).toBe(true);
  });

  it('erzeugt für den aktuellen Monat Buckets bis heute', () => {
    const state = makeState({ absences: [absence('a1', 'krank', '2026-12-17', '2026-12-17')] });
    const period = getPeriod('month', new Date('2026-12-26T12:00:00'));
    const buckets = getPeriodBuckets(period, state, now);
    expect(buckets).toHaveLength(26);
    expect(buckets[25].key).toBe('2026-12-26');
    expect(buckets[25].isCurrent).toBe(true);
    expect(buckets[16].absenceType).toBe('krank');
    const total = buckets.reduce((sum, bucket) => sum + bucket.targetSeconds, 0);
    expect(total).toBe(getRangeStats(period.startKey, period.endKey, state, now, true).targetSeconds);
    expect(total).toBe(19 * 8 * 3600);
  });

  it('partitioniert Quartal und Jahr lückenlos bis heute', () => {
    const state = makeState({
      entries: [entry({ start: at('2026-12-21', '08:00'), end: at('2026-12-21', '16:00') })],
    });
    for (const kind of ['quarter', 'year'] as const) {
      const period = getPeriod(kind, new Date('2026-12-26T12:00:00'));
      const buckets = getPeriodBuckets(period, state, now);
      const range = getRangeStats(period.startKey, period.endKey, state, now, true);
      expect(buckets.reduce((sum, bucket) => sum + bucket.targetSeconds, 0)).toBe(range.targetSeconds);
      expect(buckets.reduce((sum, bucket) => sum + bucket.workSeconds, 0)).toBe(range.workSeconds);
      expect(buckets[buckets.length - 1].isCurrent).toBe(true);
      expect(buckets[0].key >= period.startKey).toBe(true);
    }
    const yearBuckets = getPeriodBuckets(getPeriod('year', new Date('2026-12-26T12:00:00')), state, now);
    expect(yearBuckets).toHaveLength(12);
    expect(yearBuckets[0].label).toBe('Jan.');
    expect(yearBuckets[11].label).toBe('Dez.');
  });
});

describe('Projektauswertung', () => {
  const now = Date.parse(at('2026-12-23', '18:00'));
  const state = makeState({
    projects: [
      project('p1', { name: 'Website', note: 'Relaunch & Pflege' }),
      project('p2', { name: 'Branding', note: 'Logo & Farbwelt' }),
      project('p3', { name: 'Intern' }),
    ],
    entries: [
      entry({ start: at('2026-12-21', '08:00'), end: at('2026-12-21', '12:00'), projectId: 'p1' }),
      entry({ start: at('2026-12-22', '08:00'), end: at('2026-12-22', '10:00'), projectId: 'p2' }),
      entry({ start: at('2026-12-23', '08:00'), end: at('2026-12-23', '09:00'), projectId: 'p1' }),
      entry({ start: at('2026-12-23', '09:00'), end: at('2026-12-23', '10:00'), projectId: null }),
      entry({ type: 'break', start: at('2026-12-23', '10:00'), end: at('2026-12-23', '10:30') }),
    ],
  });

  it('summiert Projektzeiten nach Monat, Woche und gesamt', () => {
    const totals = getProjectTotals(state, now);
    expect(totals.p1.totalSeconds).toBe(5 * 3600);
    expect(totals.p1.weekSeconds).toBe(5 * 3600);
    expect(totals.p1.monthSeconds).toBe(5 * 3600);
    expect(totals.p1.entryCount).toBe(2);
    expect(totals.p2.totalSeconds).toBe(2 * 3600);
    // Projekte ohne Zeiten tauchen nicht in der Summenmap auf.
    expect(totals.p3).toBeUndefined();
  });

  it('erstellt die Projektaufteilung inklusive Notiz und „Ohne Projekt“', () => {
    const range = getRangeStats('2026-12-21', '2026-12-27', state, now, true);
    const breakdown = getProjectBreakdown(range, state, now);
    expect(breakdown.totalSeconds).toBe(8 * 3600);
    expect(breakdown.rows.map((row) => row.name)).toEqual(['Website', 'Branding', 'Ohne Projekt']);
    expect(breakdown.rows[0].note).toBe('Relaunch & Pflege');
    expect(breakdown.rows[0].share).toBeCloseTo(5 / 8, 5);
    expect(breakdown.rows[2].projectId).toBeNull();
    expect(breakdown.rows[2].note).toBe('');
    expect(breakdown).not.toHaveProperty('totalAmount');
  });
});

describe('Einstellungs-Standard', () => {
  it('hat eine 40-Stunden-Woche von Montag bis Freitag', () => {
    expect(DEFAULT_SETTINGS.dailyHours).toEqual([8, 8, 8, 8, 8, 0, 0]);
    expect(cloneDefaultSettings().dailyHours).not.toBe(DEFAULT_SETTINGS.dailyHours);
  });
});

describe('Pausen im Arbeitsblock', () => {
  const work: TimeEntry = {
    id: 'w1',
    type: 'work',
    start: at('2026-12-21', '09:00'),
    end: at('2026-12-21', '17:00'),
    projectId: 'p1',
    note: '',
    createdAt: at('2026-12-21', '09:00'),
    updatedAt: at('2026-12-21', '09:00'),
  };
  const pause: TimeEntry = {
    id: 'b1',
    type: 'break',
    start: at('2026-12-21', '12:00'),
    end: at('2026-12-21', '12:30'),
    linkedWorkId: 'w1',
    projectId: null,
    note: '',
    createdAt: at('2026-12-21', '12:00'),
    updatedAt: at('2026-12-21', '12:00'),
  };

  it('zieht verknüpfte Pausen von der Arbeitszeit ab, bevor gerundet wird', () => {
    expect(workEntrySeconds(work, [work, pause], Date.now(), 0)).toBe(7.5 * 3600);
    // 8:00 minus 35 Min. = 7:25 wird bei 15-Minuten-Rundung auf 7:30 gerundet
    // (nicht erst 8:00 runden und dann die Pause abziehen – das wären 7:15).
    const longPause = { ...pause, start: at('2026-12-21', '12:00'), end: at('2026-12-21', '12:35') };
    expect(workEntrySeconds(work, [work, longPause], Date.now(), 0)).toBe(7 * 3600 + 25 * 60);
    expect(workEntrySeconds(work, [work, longPause], Date.now(), 15)).toBe(7.5 * 3600);
    // Eine Pause außerhalb des Arbeitsblocks zählt nicht als Abzug.
    const outside = { ...pause, start: at('2026-12-21', '17:00'), end: at('2026-12-21', '17:30') };
    expect(workEntrySeconds(work, [work, outside], Date.now(), 0)).toBe(8 * 3600);
  });

  it('berechnet Tageskennzahlen, Projektsummen und Aufteilung mit Netto-Arbeitszeit', () => {
    const state = makeState({
      projects: [project('p1')],
      entries: [work, pause],
    });
    const now = Date.parse(at('2026-12-21', '18:00'));
    const day = getDayStats('2026-12-21', state, now);
    expect(day.workSeconds).toBe(7.5 * 3600);
    expect(day.breakSeconds).toBe(30 * 60);
    expect(day.saldoSeconds).toBe(-30 * 60);

    const totals = getProjectTotals(state, now);
    expect(totals.p1.totalSeconds).toBe(7.5 * 3600);
    expect(totals.p1.entryCount).toBe(1);

    const range = getRangeStats('2026-12-21', '2026-12-21', state, now, true);
    const breakdown = getProjectBreakdown(range, state, now);
    expect(breakdown.totalSeconds).toBe(7.5 * 3600);
    expect(breakdown.rows[0].seconds).toBe(7.5 * 3600);
  });
});

describe('Azubispot: automatisch 12 Stunden pro Eintrag', () => {
  const now = Date.parse(at('2026-12-22', '18:00'));
  const azubispot = project('azubi', { name: 'Azubispot' });
  const normal = project('p1', { name: 'PowerPoint' });

  it('zählt jeden Arbeitszeit-Eintrag mit 12 Stunden – unabhängig von Dauer, Pause, Rundung und laufendem Status', () => {
    const work = entry({
      id: 'w1',
      start: at('2026-12-21', '09:00'),
      end: at('2026-12-21', '10:00'),
      projectId: 'azubi',
    });
    const pause = entry({
      id: 'b1',
      type: 'break',
      start: at('2026-12-21', '09:20'),
      end: at('2026-12-21', '09:40'),
      linkedWorkId: 'w1',
    });
    const running = entry({
      id: 'w2',
      start: at('2026-12-22', '09:00'),
      end: null,
      projectId: 'azubi',
    });

    expect(AZUBISPOT_SECONDS).toBe(12 * 3600);
    expect(workEntrySeconds(work, [work, pause], now, 15, [azubispot])).toBe(12 * 3600);
    expect(workEntrySeconds(running, [running], now, 15, [azubispot])).toBe(12 * 3600);
    expect(entrySeconds(work, now, 15, [azubispot])).toBe(12 * 3600);
    // Pausen bleiben Pausen und bekommen keine Gutschrift.
    expect(workEntrySeconds(pause, [work, pause], now, 0, [azubispot])).toBe(20 * 60);
    // Andere Kategorien zählen weiterhin die tatsächliche Zeit.
    expect(workEntrySeconds(running, [running], now, 0, [normal])).toBe(9 * 3600);
    expect(entrySeconds(work, now, 0, [normal])).toBe(3600);
     });

  it('erkennt die Kategorie unabhängig von Schreibweise, Leerzeichen und Bindestrichen', () => {
    for (const name of ['Azubispot', 'azubispot', ' AZUBISPOT ', 'Azubi-Spot', 'Azubi Spot']) {
      expect(getCategoryCreditSeconds(name)).toBe(12 * 3600);
    }
    for (const name of ['Azubispot 2026', 'PowerPoint', 'Schulen', 'Vertrieb', 'Studenten', '', null, undefined]) {
      expect(getCategoryCreditSeconds(name)).toBeNull();
    }
  });

  it('wirkt in Tages-, Zeitraum-, Projekt- und Aufteilungsauswertung', () => {
    const state = makeState({
      projects: [azubispot, normal],
      entries: [
        entry({
          id: 'w1',
          start: at('2026-12-21', '09:00'),
          end: at('2026-12-21', '10:00'),
          projectId: 'azubi',
        }),
        entry({
          id: 'w2',
          start: at('2026-12-21', '11:00'),
          end: at('2026-12-21', '13:00'),
          projectId: 'p1',
        }),
      ],
    });

    const day = getDayStats('2026-12-21', state, now);
    expect(day.workSeconds).toBe(14 * 3600);
    expect(day.saldoSeconds).toBe(6 * 3600);

    const range = getRangeStats('2026-12-21', '2026-12-21', state, now, true);
    expect(range.workSeconds).toBe(14 * 3600);
    const breakdown = getProjectBreakdown(range, state, now);
    expect(breakdown.totalSeconds).toBe(14 * 3600);
    expect(breakdown.rows[0]).toMatchObject({
      projectId: 'azubi',
      name: 'Azubispot',
      seconds: 12 * 3600,
    });

    const totals = getProjectTotals(state, now);
    expect(totals.azubi.totalSeconds).toBe(12 * 3600);
    expect(totals.azubi.entryCount).toBe(1);
    expect(totals.p1.totalSeconds).toBe(2 * 3600);
  });
});
