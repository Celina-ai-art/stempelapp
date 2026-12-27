import { describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../lib/backup';
import { buildEntriesCsv } from '../lib/csv';
import {
  APP_VERSION,
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  cloneDefaultSettings,
  createInitialState,
} from '../lib/seed';
import { earliestEntryDate, getRangeStats, toDateKey } from '../lib/time';
import type { AppState } from '../types';

function at(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString();
}

function fixtureState(): AppState {
  return {
    version: 2,
    settings: { ...cloneDefaultSettings(), name: 'Kim Muster', email: 'kim@example.com', approverEmail: 'chef@example.com' },
    projects: [
      {
        id: 'p1',
        name: 'Website; Relaunch',
        note: 'Konzept, Design & "Wireframes"',
        color: 'coral',
        archived: false,
        createdAt: at('2026-12-01', '08:00'),
      },
      {
        id: 'p2',
        name: 'Intern',
        note: '',
        color: 'sky',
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
    vacationRequests: [],
    trackingStartDate: '2026-12-21',
  };
}

describe('CSV-Export', () => {
  it('erzeugt einen Excel-freundlichen Stundenzettel', () => {
    const csv = buildEntriesCsv(fixtureState(), '2026-12-21', '2026-12-22', Date.parse(at('2026-12-23', '10:00')));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe('Datum;Typ;Beginn;Ende;Dauer (Std.);Kategorie;Notiz');
    expect(lines[1]).toBe(
      '21.12.2026;Arbeit;08:00;12:00;4,00;"Website; Relaunch";"Konzept; ""Wireframes""\nund mehr"',
    );
    expect(lines[2]).toBe('21.12.2026;Pause;12:00;12:30;0,50;;Mittagspause');
    expect(lines[3]).toBe('22.12.2026;Arbeit;09:00;10:30;1,50;Intern;');
    expect(csv).not.toMatch(/Stundensatz|Betrag|EUR/);
  });

  it('filtert nach Zeitraum und berücksichtigt Rundung', () => {
    const state = fixtureState();
    state.settings.roundingMinutes = 15;
    const csv = buildEntriesCsv(state, '2026-12-22', '2026-12-22', Date.parse(at('2026-12-23', '10:00')));
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('22.12.2026;Arbeit;09:00;10:30;1,50;Intern');
    expect(csv).not.toContain('Website');
  });

  it('weist Azubispot mit automatisch 12 Stunden aus – unabhängig von der gestempelten Dauer', () => {
    const state = fixtureState();
    state.projects.push({
      id: 'p3',
      name: 'Azubispot',
      note: '',
      color: 'lime' as never,
      archived: false,
      createdAt: at('2026-12-01', '08:00'),
    });
    state.projects[state.projects.length - 1].color = 'coral';
    state.entries.push({
      id: 'e4',
      type: 'work',
      start: at('2026-12-22', '19:00'),
      end: at('2026-12-22', '20:00'),
      projectId: 'p3',
      note: 'Azubi-Tag',
      createdAt: at('2026-12-22', '19:00'),
      updatedAt: at('2026-12-22', '20:00'),
    });
    const csv = buildEntriesCsv(state, '2026-12-22', '2026-12-22', Date.parse(at('2026-12-23', '10:00')));
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('22.12.2026;Arbeit;09:00;10:30;1,50;Intern');
    expect(lines[2]).toBe('22.12.2026;Arbeit;19:00;20:00;12,00;Azubispot;Azubi-Tag');
    // 15-Minuten-Rundung ändert an der 12-Stunden-Gutschrift nichts.
    state.settings.roundingMinutes = 15;
    const rounded = buildEntriesCsv(state, '2026-12-22', '2026-12-22', Date.parse(at('2026-12-23', '10:00')));
    expect(rounded).toContain('22.12.2026;Arbeit;19:00;20:00;12,00;Azubispot;Azubi-Tag');
  });
});

describe('Backup', () => {
  it('serialisiert und importiert Zustände verlustfrei', () => {
    const state = fixtureState();
    const restored = parseBackup(serializeBackup(state));
    expect(restored.version).toBe(2);
    expect(restored.projects).toEqual(state.projects);
    expect(restored.entries).toEqual(state.entries);
    expect(restored.settings.dailyHours).toEqual(state.settings.dailyHours);
    expect(restored.settings.email).toBe('kim@example.com');
    expect(restored.trackingStartDate).toBe('2026-12-21');
    expect(restored.vacationRequests).toEqual([]);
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
    expect(() =>
      parseBackup(JSON.stringify({ projects: [], entries: [], absences: [], vacationRequests: [{ status: 'pending', startDate: 'kaputt', endDate: '2026-12-24' }] })),
    ).toThrow('keinen gültigen Zeitraum');
  });

  it('hebt ältere Backups auf das neue Schema und normalisiert laufende Einträge', () => {
    const raw = JSON.stringify({
      version: 1,
      isDemo: true,
      projects: [{ id: 'p1', name: 'Projekt', color: 'unbekannt' }],
      settings: { name: '  Kim  ', dailyHours: [9, 9, 9, 9, 9, 0, 0], vacationDays: 30, roundingMinutes: 5, theme: 'dark' },
      entries: [
        { id: 'a', type: 'work', start: at('2026-12-21', '08:00'), end: null, projectId: 'weg' },
        { id: 'b', type: 'work', start: at('2026-12-21', '09:00'), end: null, projectId: 'p1' },
        { id: 'c', type: 'work', start: at('2026-12-20', '09:00'), end: at('2026-12-20', '10:00'), projectId: 'p1' },
      ],
      absences: [],
    });
    const parsed = parseBackup(raw);
    expect(parsed.version).toBe(2);
    expect(parsed.projects[0].color).toBe('slate');
    expect(parsed.projects[0].note).toBe('');
    expect(parsed.settings.name).toBe('Kim');
    expect(parsed.settings.roundingMinutes).toBe(5);
    expect(parsed.settings.theme).toBe('dark');
    expect(parsed.settings.email).toBe('');
    expect(parsed.settings.approverEmail).toBe('');
    expect(parsed.vacationRequests).toEqual([]);
    expect(parsed.entries.find((entry) => entry.id === 'a')?.projectId).toBeNull();
    expect(parsed.entries.find((entry) => entry.id === 'b')?.projectId).toBe('p1');
    expect(parsed.entries.filter((entry) => entry.end === null)).toHaveLength(1);
    // Erfassungsbeginn wird aus dem frühesten Eintrag abgeleitet.
    expect(parsed.trackingStartDate).toBe('2026-12-20');
    expect('isDemo' in parsed).toBe(false);
  });

  it('übernimmt aus alten Backups nur Kategorie, Notiz, Farbe und Status – keine Preise oder Budgets', () => {
    const raw = JSON.stringify({
      projects: [
        {
          id: 'p-alt',
          name: 'Website Relaunch',
          client: 'Nordlicht Studio',
          hourlyRate: 95,
          budgetHours: 80,
          archived: false,
          createdAt: at('2026-12-01', '08:00'),
        },
      ],
      entries: [],
      absences: [],
    });
    const parsed = parseBackup(raw);
    expect(parsed.projects[0]).toEqual({
      id: 'p-alt',
      name: 'Website Relaunch',
      note: '',
      color: 'slate',
      archived: false,
      createdAt: at('2026-12-01', '08:00'),
    });
    expect(parsed.projects[0]).not.toHaveProperty('hourlyRate');
    expect(parsed.projects[0]).not.toHaveProperty('budgetHours');
    expect(parsed.projects[0]).not.toHaveProperty('client');
  });

  it('normalisiert Urlaubsanträge inklusive E-Mail-Status und lokaler Tokens', () => {
    const raw = JSON.stringify({
      projects: [],
      entries: [],
      absences: [],
      vacationRequests: [
        {
          id: 'v1',
          startDate: '2026-12-28',
          endDate: '2026-12-30',
          note: 'Winterurlaub',
          employeeName: ' Kim ',
          employeeEmail: 'kim@example.com',
          approverEmail: 'chef@example.com',
          workingDays: 3,
          status: 'approved',
          createdAt: at('2026-12-01', '08:00'),
          decidedAt: at('2026-12-02', '09:00'),
          emailStatus: { submitted: 'sent', approvalRequested: 'sent', decision: 'not_configured', kaputt: 'x' },
          manageToken: 'token-123',
        },
      ],
    });
    const parsed = parseBackup(raw);
    expect(parsed.vacationRequests).toHaveLength(1);
    const request = parsed.vacationRequests[0];
    expect(request.employeeName).toBe('Kim');
    expect(request.status).toBe('approved');
    expect(request.emailStatus).toEqual({ submitted: 'sent', approvalRequested: 'sent', decision: 'not_configured' });
    expect(request.manageToken).toBe('token-123');
  });

  it('verwendet einen versionierten Storage-Key für das neue Schema', () => {
    expect(STORAGE_KEY).toBe('stempelapp.state.v2');
    expect(APP_VERSION).toBe(2);
  });
});

describe('Frischer Zustand mit Standard-Kategorien', () => {
  it('startet mit Azubispot, PowerPoint, Schulen, Vertrieb und Studenten – aber ohne Zeiten oder Minusstunden', () => {
    const state = createInitialState();
    expect(state.version).toBe(2);
    expect(state.projects.map((project) => project.name)).toEqual([
      'Azubispot',
      'PowerPoint',
      'Schulen',
      'Vertrieb',
      'Studenten',
    ]);
    expect(state.projects.every((project) => project.note === '' && !project.archived)).toBe(true);
    expect(state.defaultCategoriesSeeded).toBe(true);
    expect(state.entries).toEqual([]);
    expect(state.absences).toEqual([]);
    expect(state.vacationRequests).toEqual([]);
    expect(state.trackingStartDate).toBeNull();
    expect(state.settings.name).toBe('');
    expect(state.settings.email).toBe('');
    expect(state.settings.approverEmail).toBe('');
    expect(state.settings.vacationDays).toBe(25);

    const now = new Date(2026, 11, 26, 15, 0);
    const month = getRangeStats('2026-12-01', '2026-12-31', state, now.getTime(), true);
    expect(month.targetSeconds).toBe(0);
    expect(month.workSeconds).toBe(0);
    expect(month.saldoSeconds).toBe(0);
    expect(month.days).toHaveLength(0);
  });

  it('übernimmt eigene Einstellungen als Kopie', () => {
    const settings = {
      ...cloneDefaultSettings(),
      name: 'Kim',
      email: 'kim@example.com',
      approverEmail: 'chef@example.com',
      dailyHours: [6, 6, 6, 6, 6, 0, 0] as AppState['settings']['dailyHours'],
    };
    const state = createInitialState(settings);
    expect(state.settings.name).toBe('Kim');
    expect(state.settings.email).toBe('kim@example.com');
    expect(state.settings.approverEmail).toBe('chef@example.com');
    expect(state.settings.dailyHours).toEqual([6, 6, 6, 6, 6, 0, 0]);
    expect(state.settings.dailyHours).not.toBe(settings.dailyHours);
    expect(state.projects).toHaveLength(5);
    expect(DEFAULT_SETTINGS.name).toBe('');
  });

  it('ermittelt den frühesten Eintragstag unabhängig von der Reihenfolge', () => {
    const state = fixtureState();
    const shuffled = [...state.entries].reverse();
    expect(earliestEntryDate(shuffled)).toBe('2026-12-21');
    expect(earliestEntryDate([])).toBeNull();
    expect(new Set(state.entries.map((entry) => toDateKey(new Date(entry.start)))).size).toBe(2);
  });
});
