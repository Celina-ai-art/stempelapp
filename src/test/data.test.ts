import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../lib/backup';
import { buildEntriesCsv } from '../lib/csv';
import { cloneDefaultSettings, createDemoState, createEmptyState, STORAGE_KEY } from '../lib/seed';
import { getRangeStats, toDateKey } from '../lib/time';
import type { AppState } from '../types';

function at(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString();
}

function fixtureState(): AppState {
  return {
    version: 1,
    isDemo: false,
    settings: cloneDefaultSettings(),
    projects: [
      {
        id: 'p1',
        name: 'Website; Relaunch',
        client: 'Nordlicht "Studio"',
        color: 'coral',
        hourlyRate: 95,
        budgetHours: 80,
        archived: false,
        createdAt: at('2026-12-01', '08:00'),
      },
      {
        id: 'p2',
        name: 'Intern',
        client: '',
        color: 'sky',
        hourlyRate: null,
        budgetHours: null,
        archived: false,
        createdAt: at('2026-12-01', '08:00'),
      },
    ],
    entries: [
      {
        id: 'e1',
        type: 'work',
        start: at('2026-12-21', '08:00'),
        end: at('2026-12-21', '12:00'),
        projectId: 'p1',
        note: 'Konzept; "Wireframes"\nund mehr',
        createdAt: at('2026-12-21', '08:00'),
        updatedAt: at('2026-12-21', '08:00'),
      },
      {
        id: 'e2',
        type: 'break',
        start: at('2026-12-21', '12:00'),
        end: at('2026-12-21', '12:30'),
        projectId: null,
        note: 'Mittagspause',
        createdAt: at('2026-12-21', '12:00'),
        updatedAt: at('2026-12-21', '12:00'),
      },
      {
        id: 'e3',
        type: 'work',
        start: at('2026-12-22', '09:00'),
        end: at('2026-12-22', '10:30'),
        projectId: 'p2',
        note: '',
        createdAt: at('2026-12-22', '09:00'),
        updatedAt: at('2026-12-22', '09:00'),
      },
    ],
    absences: [],
  };
}

describe('CSV-Export', () => {
  it('erzeugt einen Excel-freundlichen Stundenzettel', () => {
    const csv = buildEntriesCsv(fixtureState(), '2026-12-21', '2026-12-22', Date.parse(at('2026-12-23', '10:00')));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(
      'Datum;Typ;Beginn;Ende;Dauer (Std.);Projekt;Kunde;Notiz;Stundensatz (EUR);Betrag (EUR)',
    );
    expect(lines[1]).toContain('21.12.2026;Arbeit;08:00;12:00;4,00;"Website; Relaunch";"Nordlicht ""Studio""";"Konzept; ""Wireframes""');
    expect(lines[1]).toContain(';95,00;380,00');
    expect(lines[2]).toBe('21.12.2026;Pause;12:00;12:30;0,50;;;Mittagspause;;');
    expect(lines[3]).toContain('22.12.2026;Arbeit;09:00;10:30;1,50;Intern;;;');
    expect(lines[3].endsWith(';;')).toBe(true);
  });

  it('filtert nach Zeitraum und berücksichtigt Rundung', () => {
    const state = fixtureState();
    state.settings.roundingMinutes = 15;
    const csv = buildEntriesCsv(state, '2026-12-22', '2026-12-22', Date.parse(at('2026-12-23', '10:00')));
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('22.12.2026;Arbeit;09:00;10:30;1,50;Intern');
    // 1,5 Stunden sind bereits ein Vielfaches von 15 Minuten.
    expect(csv).not.toContain('Website');
  });
});

describe('Backup', () => {
  it('serialisiert und importiert Zustände verlustfrei', () => {
    const state = fixtureState();
    const restored = parseBackup(serializeBackup(state));
    expect(restored.projects).toEqual(state.projects);
    expect(restored.entries).toEqual(state.entries);
    expect(restored.settings.dailyHours).toEqual(state.settings.dailyHours);
    expect(restored.isDemo).toBe(false);
  });

  it('weist ungültige Dateien mit verständlichen Meldungen zurück', () => {
    expect(() => parseBackup('kein json')).toThrow('kein gültiges JSON');
    expect(() => parseBackup('[]')).toThrow('kein gültiges Stempel-Backup');
    expect(() => parseBackup('{"projects":[],"entries":[]}')).toThrow('kein gültiges Stempel-Backup');
    expect(() =>
      parseBackup(JSON.stringify({ projects: [{ id: 'p', name: '' }], entries: [], absences: [] })),
    ).toThrow('keinen Namen');
    expect(() =>
      parseBackup(
        JSON.stringify({
          projects: [],
          entries: [{ type: 'work', start: 'kaputt', end: null }],
          absences: [],
        }),
      ),
    ).toThrow('keinen gültigen Beginn');
    expect(() =>
      parseBackup(
        JSON.stringify({
          projects: [],
          entries: [],
          absences: [{ type: 'urlaub', startDate: '2026-12-25', endDate: '2026-12-24' }],
        }),
      ),
    ).toThrow('endet vor ihrem Beginn');
    expect(() =>
      parseBackup(JSON.stringify({ projects: [], entries: [], absences: [{ type: 'weltraum', startDate: '2026-12-24', endDate: '2026-12-24' }] })),
    ).toThrow('unbekannten Typ');
  });

  it('normalisiert fehlende Projekte, Einstellungen und mehrere laufende Einträge', () => {
    const raw = JSON.stringify({
      projects: [{ id: 'p1', name: 'Projekt', color: 'unbekannt' }],
      settings: { name: '  Kim  ', dailyHours: [9, 9, 9, 9, 9, 0, 0], vacationDays: 30, roundingMinutes: 5, theme: 'dark' },
      entries: [
        { id: 'a', type: 'work', start: at('2026-12-21', '08:00'), end: null, projectId: 'weg' },
        { id: 'b', type: 'work', start: at('2026-12-21', '09:00'), end: null, projectId: 'p1' },
      ],
      absences: [],
      isDemo: true,
    });
    const parsed = parseBackup(raw);
    expect(parsed.projects[0].color).toBe('slate');
    expect(parsed.settings.name).toBe('Kim');
    expect(parsed.settings.roundingMinutes).toBe(5);
    expect(parsed.settings.theme).toBe('dark');
    expect(parsed.isDemo).toBe(true);
    expect(parsed.entries.find((entry) => entry.id === 'a')?.projectId).toBeNull();
    expect(parsed.entries.find((entry) => entry.id === 'b')?.projectId).toBe('p1');
    expect(parsed.entries.filter((entry) => entry.end === null)).toHaveLength(1);
  });

  it('verwendet einen versionierten Storage-Key', () => {
    expect(STORAGE_KEY).toBe('stempelapp.state.v1');
  });
});

describe('Leerer Zustand und Beispieldaten', () => {
  it('startet leer mit einem Standardprojekt und behält Einstellungen', () => {
    const settings = { ...cloneDefaultSettings(), name: 'Kim', dailyHours: [6, 6, 6, 6, 6, 0, 0] as AppState['settings']['dailyHours'] };
    const state = createEmptyState(settings, new Date(2026, 11, 26, 12, 0));
    expect(state.isDemo).toBe(false);
    expect(state.entries).toEqual([]);
    expect(state.absences).toEqual([]);
    expect(state.projects).toHaveLength(1);
    expect(state.projects[0].name).toBe('Meine Arbeit');
    expect(state.settings.name).toBe('Kim');
    expect(state.settings.dailyHours).not.toBe(settings.dailyHours);
  });

  it('erzeugt stimmige, deterministische Beispieldaten für einen Samstag', () => {
    const now = new Date(2026, 11, 26, 15, 0);
    const a = createDemoState(now);
    const b = createDemoState(now);
    expect(a.isDemo).toBe(true);
    expect(a.projects).toHaveLength(4);
    expect(a.projects.every((project) => project.id.startsWith('demo-'))).toBe(true);
    expect(a.entries).toEqual(b.entries);
    expect(a.entries.length).toBeGreaterThan(20);
    expect(a.entries.every((entry) => entry.end !== null)).toBe(true);

    const projectIds = new Set(a.projects.map((project) => project.id));
    const dates = new Set<string>();
    for (const entry of a.entries) {
      if (entry.type === 'work') {
        expect(projectIds.has(entry.projectId ?? '')).toBe(true);
      } else {
        expect(entry.projectId).toBeNull();
      }
      const start = new Date(entry.start);
      const end = new Date(entry.end as string);
      expect(end.getTime()).toBeGreaterThan(start.getTime());
      expect(start.getDay()).not.toBe(0);
      expect(start.getDay()).not.toBe(6);
      expect(start.getTime()).toBeLessThanOrEqual(now.getTime());
      const key = toDateKey(start);
      expect(key >= '2026-12-01').toBe(true);
      expect(key <= '2026-12-26').toBe(true);
      expect(key).not.toBe('2026-12-17'); // Krankheitstag
      dates.add(key);
    }
    expect(dates.size).toBe(18);
    expect(a.absences.map((absence) => absence.type).sort()).toEqual(['krank', 'urlaub']);
    expect(a.absences.find((absence) => absence.type === 'urlaub')?.startDate).toBe('2026-12-28');
    expect(a.absences.find((absence) => absence.type === 'urlaub')?.endDate).toBe('2026-12-30');

    const month = getRangeStats('2026-12-01', '2026-12-31', a, now.getTime(), true);
    // Der Demo-Monat ist nahezu ausgeglichen (kein unrealistisches Minus).
    expect(Math.abs(month.saldoSeconds)).toBeLessThan(12 * 3600);
    expect(month.creditSeconds).toBe(8 * 3600);
    expect(month.workSeconds).toBeGreaterThan(100 * 3600);
  });

  it('erzeugt auch an einem Werktag keine Einträge in der Zukunft', () => {
    const now = new Date(2026, 11, 23, 10, 30);
    const state = createDemoState(now);
    for (const entry of state.entries) {
      expect(new Date(entry.end as string).getTime()).toBeLessThanOrEqual(now.getTime());
    }
    const todayEntries = state.entries.filter((entry) => toDateKey(new Date(entry.start)) === '2026-12-23');
    expect(todayEntries.length).toBeGreaterThan(0);
    expect(todayEntries.some((entry) => entry.end === null)).toBe(false);
  });

  it('erzeugt am Monatsanfang nur Daten für den aktuellen Zeitraum', () => {
    const now = new Date(2026, 11, 1, 16, 0); // Dienstag, 1. Dezember
    const state = createDemoState(now);
    expect(state.entries.length).toBeGreaterThan(0);
    const keys = new Set(state.entries.map((entry) => toDateKey(new Date(entry.start))));
    expect([...keys].every((key) => key === '2026-11-30' || key === '2026-12-01')).toBe(true);
    // Der 30.11. gehört zur laufenden Woche, wird also mit erfasst.
    expect(keys.has('2026-11-30')).toBe(true);
  });
});
