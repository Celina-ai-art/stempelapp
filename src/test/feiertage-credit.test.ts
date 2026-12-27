import { describe, expect, it } from 'vitest';
import { getDayStats, getRangeStats } from '../lib/time';
import { cloneDefaultSettings, createInitialState } from '../lib/seed';
import { parseBackup } from '../lib/backup';
import type { AppState } from '../types';
import type { BundeslandCode } from '../lib/holidays';

function makeState(federalState?: BundeslandCode | 'ALL', overrides: Partial<AppState> = {}): AppState {
  const settings = { ...cloneDefaultSettings(), federalState: federalState ?? 'ALL' };
  return { ...createInitialState(settings), ...overrides };
}

const nowMs = Date.parse('2027-06-01T12:00:00.000Z');

describe('Gesetzliche Feiertage und Feiertagstage automatisch mit 8 Stunden', () => {
  it('rechnet bundesweite Feiertage auf Arbeitstagen ohne Abwesenheits-Eintrag automatisch mit 8 Std. an', () => {
    // Karfreitag: Freitag, 03.04.2027 ist NICHT Karfreitag -> 2026-04-03 (Freitag)
    const state = makeState('ALL', { trackingStartDate: '2026-03-01' });
    const day = getDayStats('2026-04-03', state, nowMs);
    expect(day.creditSeconds).toBe(8 * 3600);
    expect(day.targetSeconds).toBe(8 * 3600);
    expect(day.saldoSeconds).toBe(0);
    expect(day.statutoryHoliday?.name).toBe('Karfreitag');
  });

  it('rechnet Landesfeiertage nur für das eingestellte Bundesland an (und 0 Std. an Wochenenden)', () => {
    // Heilige Drei Könige am 06.01.2027 = Dienstag (Arbeitstag)
    const by = getDayStats('2027-01-06', makeState('BY', { trackingStartDate: '2026-12-01' }), nowMs);
    expect(by.creditSeconds).toBe(8 * 3600);
    expect(by.saldoSeconds).toBe(0);
    expect(by.statutoryHoliday?.name).toBe('Heilige Drei Könige');

    // Berlin hat an Heiligen Drei Königen keinen gesetzlichen Feiertag
    const be = getDayStats('2027-01-06', makeState('BE', { trackingStartDate: '2026-12-01' }), nowMs);
    expect(be.creditSeconds).toBe(0);
    expect(be.saldoSeconds).toBe(-8 * 3600);

    // „Alle Bundesländer“ rechnet Landesfeiertage nicht pauschal für alle an
    const all = getDayStats('2027-01-06', makeState('ALL', { trackingStartDate: '2026-12-01' }), nowMs);
    expect(all.creditSeconds).toBe(0);

    // Tag der Deutschen Einheit am 03.10.2026 ist Samstag → keine Stunden-Anrechnung
    const sat = getDayStats('2026-10-03', makeState('BY', { trackingStartDate: '2026-09-01' }), nowMs);
    expect(sat.creditSeconds).toBe(0);
    expect(sat.targetSeconds).toBe(0);
  });

  it('rechnet Feiertag-Abwesenheiten im Konto automatisch mit 8 Std. an (auch bei abweichendem Wochenplan)', () => {
    const settings = { ...cloneDefaultSettings(), dailyHours: [5, 5, 5, 5, 5, 0, 0] as AppState['settings']['dailyHours'], federalState: 'ALL' as const };
    const state = {
      ...createInitialState(settings),
      trackingStartDate: '2027-01-01',
      absences: [{
        id: 'a-feiertag',
        type: 'feiertag' as const,
        startDate: '2027-01-18',
        endDate: '2027-01-18',
        note: '',
        createdAt: '2027-01-01T10:00:00.000Z',
        updatedAt: '2027-01-01T10:00:00.000Z',
      }],
    };
    const day = getDayStats('2027-01-18', state, nowMs);
    expect(day.creditSeconds).toBe(8 * 3600);
  });

  it('behält die Bundesland-Einstellung beim Backup-Import und rechnet in Zeiträumen korrekt', () => {
    const state = makeState('BY', { trackingStartDate: '2026-12-01' });
    const parsed = parseBackup(JSON.stringify(state));
    expect(parsed.settings.federalState).toBe('BY');

    const range = getRangeStats('2027-01-04', '2027-01-08', state, nowMs, false);
    // 06.01. Heilige Drei Könige: 8h Gutschrift, Saldo über die 5 Tage = -32h (Mo, Di, Do, Fr ohne Arbeit)
    expect(range.creditSeconds).toBe(8 * 3600);
  });
});
