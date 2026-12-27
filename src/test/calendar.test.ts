import { describe, expect, it } from 'vitest';
import type { Absence, VacationRequest } from '../types';
import {
  absencesOnDay,
  buildMonthGrid,
  compactWorkHours,
  formatDayLong,
  monthKeyOfDate,
  monthKeyOfDateKey,
  monthLabel,
  parseMonthKey,
  pendingRequestsOnDay,
  shiftMonthKey,
} from '../lib/calendar';

function absence(partial: Partial<Absence> & Pick<Absence, 'id' | 'type' | 'startDate' | 'endDate'>): Absence {
  return {
    note: '',
    createdAt: `${partial.startDate}T08:00:00.000Z`,
    updatedAt: `${partial.startDate}T08:00:00.000Z`,
    ...partial,
  };
}

function request(partial: Partial<VacationRequest> & Pick<VacationRequest, 'id' | 'startDate' | 'endDate'>): VacationRequest {
  return {
    note: '',
    employeeName: 'Kim Muster',
    employeeEmail: 'kim@example.com',
    approverEmail: 'chef@example.com',
    workingDays: 3,
    status: 'pending',
    createdAt: `${partial.startDate}T08:00:00.000Z`,
    updatedAt: `${partial.startDate}T08:00:00.000Z`,
    ...partial,
  };
}

describe('Kalender – Monatsnavigation', () => {
  it('verschiebt Monate beliebig weit nach vorne und hinten', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-12', 240)).toBe('2046-12');
    expect(shiftMonthKey('2026-12', -250)).toBe('2006-02');
    expect(shiftMonthKey('2026-03', 0)).toBe('2026-03');
    expect(shiftMonthKey('ungültig', 1)).toBe('ungültig');
  });

  it('liest Monatsschlüssel und beschriftet Monate auf Deutsch', () => {
    expect(parseMonthKey('2026-12')).toEqual({ year: 2026, month: 12 });
    expect(parseMonthKey('2026-13')).toBeNull();
    expect(parseMonthKey('2026-1')).toBeNull();
    expect(parseMonthKey('abc')).toBeNull();
    expect(monthLabel('2026-03')).toBe('März 2026');
    expect(monthLabel('2031-12')).toBe('Dezember 2031');
    expect(monthKeyOfDate(new Date(2026, 11, 27))).toBe('2026-12');
    expect(monthKeyOfDateKey('2027-01-05')).toBe('2027-01');
  });
});

describe('Kalender – Monatsraster', () => {
  it('baut ein Montag-beginnendes 42-Tage-Raster mit Randtagen', () => {
    const grid = buildMonthGrid('2026-12', '2026-12-27');
    expect(grid).toHaveLength(42);
    // Dezember 2026 beginnt an einem Dienstag → Montag, 30. November, steht davor.
    expect(grid[0].dateKey).toBe('2026-11-30');
    expect(grid[0].inMonth).toBe(false);
    expect(grid[1].dateKey).toBe('2026-12-01');
    expect(grid[1].inMonth).toBe(true);
    expect(grid[41].dateKey).toBe('2027-01-10');
    expect(grid[41].inMonth).toBe(false);

    const inMonth = grid.filter((day) => day.inMonth);
    expect(inMonth).toHaveLength(31);
    expect(inMonth[0].dateKey).toBe('2026-12-01');
    expect(inMonth[30].dateKey).toBe('2026-12-31');
  });

  it('markiert heute und Wochenenden', () => {
    const grid = buildMonthGrid('2026-12', '2026-12-27');
    const today = grid.find((day) => day.dateKey === '2026-12-27');
    expect(today?.isToday).toBe(true);
    expect(today?.isWeekend).toBe(true);
    expect(today?.day).toBe(27);

    const monday = grid.find((day) => day.dateKey === '2026-12-28');
    expect(monday?.isWeekend).toBe(false);
    expect(monday?.isToday).toBe(false);
    expect(grid.filter((day) => day.isToday)).toHaveLength(1);
  });

  it('unterstützt weit entfernte Jahre (unbegrenzt navigierbar)', () => {
    const future = buildMonthGrid('2046-12', '2026-12-27');
    const futureDays = future.filter((day) => day.inMonth);
    expect(futureDays).toHaveLength(31);
    expect(futureDays[0].dateKey).toBe('2046-12-01');
    expect(futureDays[30].dateKey).toBe('2046-12-31');
    const past = buildMonthGrid('1999-02', '2026-12-27');
    const pastDays = past.filter((day) => day.inMonth);
    expect(pastDays).toHaveLength(28);
    expect(pastDays[0].dateKey).toBe('1999-02-01');
  });

  it('gibt für ungültige Monate ein leeres Raster zurück', () => {
    expect(buildMonthGrid('kaputt', '2026-12-27')).toEqual([]);
  });
});

describe('Kalender – Tagesereignisse', () => {
  const absences: Absence[] = [
    absence({ id: 'krank-1', type: 'krank', startDate: '2026-12-28', endDate: '2026-12-28', note: 'Erkältung' }),
    absence({ id: 'urlaub-1', type: 'urlaub', startDate: '2026-12-24', endDate: '2026-12-31', note: 'Winterurlaub' }),
    absence({ id: 'feiertag-1', type: 'feiertag', startDate: '2026-12-25', endDate: '2026-12-25' }),
  ];

  it('findet Abwesenheiten am Tag und sortiert Urlaub nach vorn', () => {
    const day = absencesOnDay(absences, '2026-12-28');
    expect(day.map((item) => item.id)).toEqual(['urlaub-1', 'krank-1']);
    expect(absencesOnDay(absences, '2026-12-25').map((item) => item.id)).toEqual(['urlaub-1', 'feiertag-1']);
    expect(absencesOnDay(absences, '2026-12-27').map((item) => item.id)).toEqual(['urlaub-1']);
    expect(absencesOnDay(absences, '2026-12-20')).toEqual([]);
    expect(absencesOnDay(absences, '2026-12-31').map((item) => item.id)).toEqual(['urlaub-1']);
    expect(absencesOnDay(absences, '2027-01-01')).toEqual([]);
  });

  it('zeigt nur offene Urlaubsanträge als „In Bearbeitung“', () => {
    const requests: VacationRequest[] = [
      request({ id: 'pending-1', startDate: '2026-12-28', endDate: '2026-12-30', note: 'Silvester frei' }),
      request({ id: 'approved-1', startDate: '2026-12-28', endDate: '2026-12-30', status: 'approved' }),
      request({ id: 'rejected-1', startDate: '2026-12-29', endDate: '2026-12-29', status: 'rejected' }),
      request({ id: 'withdrawn-1', startDate: '2026-12-29', endDate: '2026-12-29', status: 'withdrawn' }),
    ];
    expect(pendingRequestsOnDay(requests, '2026-12-28').map((item) => item.id)).toEqual(['pending-1']);
    expect(pendingRequestsOnDay(requests, '2026-12-30').map((item) => item.id)).toEqual(['pending-1']);
    expect(pendingRequestsOnDay(requests, '2026-12-31')).toEqual([]);
  });

  it('formatiert Tage und kompakte Stundenangaben', () => {
    expect(formatDayLong('2026-12-28')).toBe('Montag, 28. Dezember 2026');
    expect(formatDayLong('2026-12-27')).toBe('Sonntag, 27. Dezember 2026');
    expect(compactWorkHours(0)).toBe('');
    expect(compactWorkHours(-10)).toBe('');
    expect(compactWorkHours(3600)).toBe('1 Std.');
    expect(compactWorkHours(12 * 3600)).toBe('12 Std.');
    expect(compactWorkHours(6.5 * 3600)).toBe('6,5 Std.');
    expect(compactWorkHours(45 * 60)).toBe('0,8 Std.');
  });
});
