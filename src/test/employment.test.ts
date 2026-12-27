import { describe, expect, it } from 'vitest';
import type { AppState, Project, Settings, TimeEntry } from '../types';
import { parseBackup, serializeBackup } from '../lib/backup';
import {
  EMPLOYMENT_RULES,
  actualWorkSecondsForDay,
  actualWorkSecondsForWeek,
  applyEmploymentPreset,
  dayRuleHints,
  employmentRuleBullets,
  employmentTypeLabel,
  normalizeEmploymentType,
  requiredPauseSeconds,
  vacationDaysHint,
  weekRuleHints,
  weeklyPlanHint,
  workEntryRuleHints,
} from '../lib/employment';
import { canManageStudio, canManageTeam, isRestrictedEmployee } from '../lib/permissions';
import { cloneDefaultSettings } from '../lib/seed';

function at(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString();
}

function project(id: string, name: string): Project {
  return { id, name, note: '', color: 'coral', archived: false, createdAt: at('2026-12-01', '08:00') };
}

function entry(partial: Partial<TimeEntry> & Pick<TimeEntry, 'start' | 'end'>): TimeEntry {
  return {
    id: partial.id ?? Math.random().toString(36).slice(2),
    type: 'work',
    projectId: null,
    note: '',
    createdAt: partial.start,
    updatedAt: partial.start,
    ...partial,
  };
}

function makeState(
  entries: TimeEntry[],
  projects: Project[] = [],
  settings: Partial<Settings> = {},
): AppState {
  return {
    version: 2,
    settings: { ...cloneDefaultSettings(), ...settings },
    projects,
    entries,
    absences: [],
    vacationRequests: [],
    trackingStartDate: '2026-12-21',
  };
}

describe('Mitarbeiter-Typen – Vorgaben', () => {
  it('kennt Vollzeit und Student mit passenden Regeln', () => {
    expect(EMPLOYMENT_RULES.vollzeit.hasStatutoryRules).toBe(true);
    expect(EMPLOYMENT_RULES.vollzeit.weeklyHours).toBe(40);
    expect(EMPLOYMENT_RULES.vollzeit.maxDailySeconds).toBe(8 * 3600);
    expect(EMPLOYMENT_RULES.vollzeit.maxExtendedDailySeconds).toBe(10 * 3600);
    expect(EMPLOYMENT_RULES.vollzeit.minVacationDays).toBe(20);
    expect(EMPLOYMENT_RULES.student.hasStatutoryRules).toBe(false);
    expect(EMPLOYMENT_RULES.student.weeklyHours).toBe(40);
    expect(EMPLOYMENT_RULES.student.minVacationDays).toBeNull();
    expect(employmentTypeLabel('student')).toMatch(/Student/);
    expect(employmentRuleBullets('vollzeit').join(' ')).toMatch(/30 Min\./);
    expect(employmentRuleBullets('vollzeit').join(' ')).toMatch(/45 Min\./);
    expect(employmentRuleBullets('student').join(' ')).toMatch(/40-Std\.-Woche/);
  });

  it('normalisiert unbekannte oder fehlende Typen auf Vollzeit', () => {
    expect(normalizeEmploymentType('student')).toBe('student');
    expect(normalizeEmploymentType('vollzeit')).toBe('vollzeit');
    expect(normalizeEmploymentType(undefined)).toBe('vollzeit');
    expect(normalizeEmploymentType('praktikant')).toBe('vollzeit');
  });

  it('übernimmt die Vorgabe in die lokalen Einstellungen', () => {
    const base: Settings = { ...cloneDefaultSettings(), dailyHours: [6, 6, 6, 6, 6, 0, 0], vacationDays: 28 };
    const student = applyEmploymentPreset(base, 'student');
    expect(student.employmentType).toBe('student');
    expect(student.dailyHours).toEqual([8, 8, 8, 8, 8, 0, 0]);
    expect(student.vacationDays).toBe(28);
    expect(student.dailyHours).not.toBe(base.dailyHours);

    const lowVacation: Settings = { ...base, vacationDays: 12 };
    const vollzeit = applyEmploymentPreset(lowVacation, 'vollzeit');
    expect(vollzeit.employmentType).toBe('vollzeit');
    expect(vollzeit.dailyHours).toEqual([8, 8, 8, 8, 8, 0, 0]);
    expect(vollzeit.vacationDays).toBe(20);

    const generous = applyEmploymentPreset({ ...base, vacationDays: 30 }, 'vollzeit');
    expect(generous.vacationDays).toBe(30);
  });

  it('weist auf Abweichungen im Wochenplan und Urlaub nur hin', () => {
    expect(weeklyPlanHint('student', 40)).toBeNull();
    expect(weeklyPlanHint('student', 32)).toMatch(/40 Std\.\/Woche/);
    expect(weeklyPlanHint('student', 45)).toMatch(/geplant sind 45 Std\./);
    expect(weeklyPlanHint('vollzeit', 40)).toBeNull();
    expect(weeklyPlanHint('vollzeit', 42)).toMatch(/max\. 40 Std\.\/Woche/);
    expect(weeklyPlanHint('vollzeit', 0)).toBeNull();

    expect(vacationDaysHint('vollzeit', 20)).toBeNull();
    expect(vacationDaysHint('vollzeit', 18)).toMatch(/Mindesturlaub: 20/);
    expect(vacationDaysHint('student', 5)).toBeNull();
  });

  it('bestimmt die gesetzlichen Pausen (30 Min. ab mehr als 6 Std., 45 Min. ab mehr als 9 Std.)', () => {
    expect(requiredPauseSeconds(6 * 3600)).toBe(0);
    expect(requiredPauseSeconds(6 * 3600 + 1)).toBe(30 * 60);
    expect(requiredPauseSeconds(9 * 3600)).toBe(30 * 60);
    expect(requiredPauseSeconds(9 * 3600 + 1)).toBe(45 * 60);
  });
});

describe('Mitarbeiter-Typen – Regelhinweise', () => {
  it('meldet im Eintrags-Dialog zu lange Arbeitsblöcke und fehlende Pausen (Vollzeit)', () => {
    expect(workEntryRuleHints('student', { netSeconds: 9 * 3600, pauseSeconds: 0, pausesKnown: true })).toEqual([]);

    const pauseMissing = workEntryRuleHints('vollzeit', { netSeconds: 7 * 3600, pauseSeconds: 0, pausesKnown: true });
    expect(pauseMissing.map((hint) => hint.id)).toEqual(['pause']);
    expect(pauseMissing[0].text).toMatch(/mind\. 30 Min\. Pause/);

    const pauseOk = workEntryRuleHints('vollzeit', { netSeconds: 7 * 3600, pauseSeconds: 30 * 60, pausesKnown: true });
    expect(pauseOk).toEqual([]);

    const extended = workEntryRuleHints('vollzeit', { netSeconds: 8.5 * 3600, pauseSeconds: 30 * 60, pausesKnown: true });
    expect(extended.map((hint) => hint.id)).toEqual(['daily-extended']);

    const longDay = workEntryRuleHints('vollzeit', { netSeconds: 9.5 * 3600, pauseSeconds: 30 * 60, pausesKnown: true });
    expect(longDay.map((hint) => hint.id)).toEqual(['daily-extended', 'pause']);
    expect(longDay[1].text).toMatch(/mind\. 45 Min\. Pause/);

    const tooLong = workEntryRuleHints('vollzeit', { netSeconds: 11 * 3600, pauseSeconds: 45 * 60, pausesKnown: true });
    expect(tooLong.map((hint) => hint.id)).toEqual(['daily-max']);
    expect(tooLong[0].tone).toBe('danger');
  });

  it('prüft Tagesregeln auf der Startseite', () => {
    const day = dayRuleHints('vollzeit', { workSeconds: 8.5 * 3600, breakSeconds: 0 });
    expect(day.map((hint) => hint.id)).toEqual(['day-daily-extended', 'day-pause']);

    const withBreak = dayRuleHints('vollzeit', { workSeconds: 8.5 * 3600, breakSeconds: 30 * 60 });
    expect(withBreak.map((hint) => hint.id)).toEqual(['day-daily-extended']);

    const fine = dayRuleHints('vollzeit', { workSeconds: 6.5 * 3600, breakSeconds: 30 * 60 });
    expect(fine).toEqual([]);

    expect(dayRuleHints('student', { workSeconds: 9 * 3600, breakSeconds: 0 })).toEqual([]);
  });

  it('warnt bei mehr als 40 Stunden in der Woche – für beide Typen', () => {
    expect(weekRuleHints('student', 40 * 3600)).toEqual([]);
    expect(weekRuleHints('vollzeit', 40 * 3600)).toEqual([]);

    const student = weekRuleHints('student', 41 * 3600);
    expect(student).toHaveLength(1);
    expect(student[0].text).toMatch(/Mehr als 40 Std\./);
    expect(student[0].text).toMatch(/Vorgabe für Studenten/);

    const vollzeit = weekRuleHints('vollzeit', 41 * 3600);
    expect(vollzeit[0].text).toMatch(/Mehr als 40 Std\./);
    expect(vollzeit[0].text).toMatch(/Mo–Fr 8 Std\./);
  });

  it('nutzt die tatsächlich gestempelte Zeit statt Sonder-Gutschriften', () => {
    const projects = [project('p-azubi', 'Azubispot'), project('p-normal', 'PowerPoint')];
    const state = makeState(
      [
        // Montag, 21.12.2026: 1 Std. Azubispot (zählt 12 Std. Gutschrift, tatsächlich 1 Std.)
        entry({ id: 'w1', start: at('2026-12-21', '09:00'), end: at('2026-12-21', '10:00'), projectId: 'p-azubi' }),
        // Dienstag, 22.12.2026: 9 Std. brutto mit 30 Min. Pause = 8,5 Std. netto
        entry({ id: 'w2', start: at('2026-12-22', '08:00'), end: at('2026-12-22', '17:00'), projectId: 'p-normal' }),
        entry({
          id: 'b2',
          type: 'break',
          start: at('2026-12-22', '12:00'),
          end: at('2026-12-22', '12:30'),
          projectId: null,
          linkedWorkId: 'w2',
        }),
      ],
      projects,
    );
    const nowMs = Date.parse(at('2026-12-27', '12:00'));

    expect(actualWorkSecondsForDay(state, '2026-12-21', nowMs)).toBe(3600);
    expect(actualWorkSecondsForDay(state, '2026-12-22', nowMs)).toBe(8.5 * 3600);
    // Woche ab Montag 21.12.2026
    expect(actualWorkSecondsForWeek(state, '2026-12-21', nowMs)).toBe(9.5 * 3600);
  });
});

describe('Mitarbeiter-Typen – Backup & Rechte', () => {
  it('speichert den Mitarbeiter-Typ im Backup und ergänzt ältere Backups mit Vollzeit', () => {
    const legacy = JSON.stringify({
      version: 2,
      settings: { name: 'Kim', dailyHours: [8, 8, 8, 8, 8, 0, 0], vacationDays: 28, roundingMinutes: 0, theme: 'light' },
      projects: [],
      entries: [],
      absences: [],
    });
    expect(parseBackup(legacy).settings.employmentType).toBe('vollzeit');

    const state = makeState([]);
    state.settings.employmentType = 'student';
    expect(parseBackup(serializeBackup(state)).settings.employmentType).toBe('student');
    expect(parseBackup(JSON.stringify({ ...state, settings: { ...state.settings, employmentType: 'quatsch' } })).settings.employmentType).toBe('vollzeit');
  });

  it('grenzt Bereiche für angemeldete Mitarbeiter:innen ein', () => {
    const employee = { role: 'mitarbeiter' as const };
    const chef = { role: 'chef' as const };
    expect(isRestrictedEmployee(employee)).toBe(true);
    expect(isRestrictedEmployee(chef)).toBe(false);
    expect(isRestrictedEmployee(null)).toBe(false);

    expect(canManageStudio(employee)).toBe(false);
    expect(canManageStudio(chef)).toBe(true);
    expect(canManageStudio(null)).toBe(true);

    expect(canManageTeam(employee)).toBe(false);
    expect(canManageTeam(chef)).toBe(true);
    expect(canManageTeam(null)).toBe(false);
  });
});
