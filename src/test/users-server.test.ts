import { describe, expect, it } from 'vitest';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { ApiError, DEFAULT_DAILY_HOURS, DEFAULT_VACATION_DAYS, createUserRecord, normalizeDailyHours, normalizeVacationDays, sanitizeAdminUser, sanitizeSelf, validateDailyHours, validateVacationDays, weeklyHoursOf } from '../../api/_lib/users.js';

describe('Urlaubsanspruch pro Konto – Serverlogik', () => {
  it('nutzt für Bestandskonten ohne Angabe den Standard von 25 Tagen', () => {
    expect(DEFAULT_VACATION_DAYS).toBe(25);
    expect(normalizeVacationDays(undefined)).toBe(25);
    expect(normalizeVacationDays(null)).toBe(25);
    expect(normalizeVacationDays('kaputt')).toBe(25);
  });

  it('normalisiert auf halbe Tage und begrenzt auf 0–365', () => {
    expect(normalizeVacationDays(27.4)).toBe(27.5);
    expect(normalizeVacationDays(27.2)).toBe(27);
    expect(normalizeVacationDays(-5)).toBe(0);
    expect(normalizeVacationDays(999)).toBe(365);
    expect(normalizeVacationDays('30')).toBe(30);
  });

  it('weist ungültige Eingaben für den Urlaubsanspruch zurück', () => {
    expect(validateVacationDays(27.5)).toBe(27.5);
    expect(validateVacationDays('30')).toBe(30);
    expect(() => validateVacationDays(-1)).toThrow(ApiError);
    expect(() => validateVacationDays(366)).toThrow(/0 und 365/);
    expect(() => validateVacationDays('viele')).toThrow(ApiError);
    expect(() => validateVacationDays(null)).toThrow(ApiError);
    expect(() => validateVacationDays(true)).toThrow(ApiError);
  });

  it('legt neue Konten mit Urlaubsanspruch an und liefert ihn in beiden Ansichten aus', () => {
    const record = createUserRecord({
      name: 'Mia Mitarbeit',
      email: 'mia@example.com',
      password: 'sicheres-passwort',
      role: 'mitarbeiter',
      employmentType: 'vollzeit',
      vacationDays: 27.5,
    });
    expect(record.vacationDays).toBe(27.5);
    expect(sanitizeSelf(record).vacationDays).toBe(27.5);
    expect(sanitizeAdminUser(record).vacationDays).toBe(27.5);

    const legacy = { ...record };
    delete legacy.vacationDays;
    expect(sanitizeSelf(legacy).vacationDays).toBe(25);
    expect(sanitizeAdminUser(legacy).vacationDays).toBe(25);
    expect(sanitizeSelf(legacy).dailyHours).toEqual([8, 8, 8, 8, 8, 0, 0]);
    expect(sanitizeAdminUser(legacy).dailyHours).toEqual([8, 8, 8, 8, 8, 0, 0]);
  });

  it('validiert und normalisiert die Soll-Stunden pro Woche', () => {
    expect(DEFAULT_DAILY_HOURS).toEqual([8, 8, 8, 8, 8, 0, 0]);
    expect(normalizeDailyHours(undefined)).toEqual([8, 8, 8, 8, 8, 0, 0]);
    expect(normalizeDailyHours([6, 6, 6, 6, 6, 0, 0])).toEqual([6, 6, 6, 6, 6, 0, 0]);
    expect(weeklyHoursOf([6, 6, 6, 6, 6, 0, 0])).toBe(30);
    expect(weeklyHoursOf(undefined)).toBe(40);

    expect(validateDailyHours([6, 6, 6, 6, 6, 0, 0])).toEqual([6, 6, 6, 6, 6, 0, 0]);
    expect(validateDailyHours(['8', '8', '8', '8', '4', '0', '0'])).toEqual([8, 8, 8, 8, 4, 0, 0]);
    expect(() => validateDailyHours([8, 8, 8])).toThrow(/sieben Wochentage/);
    expect(() => validateDailyHours([25, 0, 0, 0, 0, 0, 0])).toThrow(/0 und 24/);
    expect(() => validateDailyHours([0, 0, 0, 0, 0, 0, 0])).toThrow(/mindestens an einem Tag/);
    expect(() => validateDailyHours([11, 11, 11, 11, 11, 11, 0])).toThrow(/höchstens 60/);
    expect(() => validateDailyHours('vollzeit')).toThrow(ApiError);
  });

  it('speichert individuelle Arbeitszeiten im Konto', () => {
    const record = createUserRecord({
      name: 'Leo Kollege',
      email: 'leo@example.com',
      password: 'sicheres-passwort',
      role: 'mitarbeiter',
      employmentType: 'vollzeit',
      vacationDays: 25,
      dailyHours: [6, 6, 6, 6, 6, 0, 0],
    });
    expect(record.dailyHours).toEqual([6, 6, 6, 6, 6, 0, 0]);
    expect(sanitizeSelf(record).dailyHours).toEqual([6, 6, 6, 6, 6, 0, 0]);
    expect(sanitizeAdminUser(record).dailyHours).toEqual([6, 6, 6, 6, 6, 0, 0]);
  });
});
