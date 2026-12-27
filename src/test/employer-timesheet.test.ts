import { describe, expect, it } from 'vitest';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { applyEntryCorrection, formatEntryForLog, normalizeReason, publicTimesheet, sanitizeEntry, sanitizeTimesheetInput, summarizeTimesheet } from '../../api/_lib/timesheets.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { sanitizeAuditEvent } from '../../api/_lib/audit.js';
import { mergeTimesheets, normalizeServerTimesheet } from '../lib/timesheet';
import type { Project, TimeEntry } from '../types';

const NOW = Date.parse('2026-12-27T15:00:00.000Z');
const WORK_ID = '11111111-1111-4111-8111-111111111111';
const BREAK_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '33333333-3333-4333-8333-333333333333';
const PROJECT_ID = '44444444-4444-4444-8444-444444444444';

function workEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: WORK_ID,
    type: 'work',
    start: '2026-12-27T08:00:00.000Z',
    end: '2026-12-27T12:00:00.000Z',
    projectId: PROJECT_ID,
    note: 'Konzept',
    linkedWorkId: null,
    createdAt: '2026-12-27T08:00:00.000Z',
    updatedAt: '2026-12-27T08:00:00.000Z',
    ...overrides,
  };
}

function project(overrides: Record<string, unknown> = {}) {
  return {
    id: PROJECT_ID,
    name: 'Website Relaunch',
    note: '',
    color: 'coral',
    archived: false,
    createdAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

describe('Zeiterfassung – Serverlogik', () => {
  it('normalisiert gültige Einträge und lehnt fehlerhafte ab', () => {
    const entry = sanitizeEntry(workEntry({ start: '2026-12-27T09:00:00+01:00' }), NOW);
    expect(entry.start).toBe('2026-12-27T08:00:00.000Z');

    expect(() => sanitizeEntry(workEntry({ end: '2026-12-27T07:00:00.000Z' }), NOW)).toThrow(/Ende muss nach dem Beginn/);
    expect(() => sanitizeEntry(workEntry({ start: '2026-12-28T08:00:00.000Z', end: null }), NOW)).toThrow(/Zukunft/);
    expect(() => sanitizeEntry(workEntry({ end: '2026-12-29T08:00:00.000Z' }), NOW)).toThrow(/24 Stunden/);
    // Pausen tragen nie eine Kategorie.
    expect(sanitizeEntry(workEntry({ type: 'break' }), NOW).projectId).toBeNull();
  });

  it('verlangt einen nachvollziehbaren Grund', () => {
    expect(normalizeReason('  Ausstempeln   vergessen ')).toBe('Ausstempeln vergessen');
    expect(() => normalizeReason('ab')).toThrow(/Grund/);
    expect(() => normalizeReason('x'.repeat(281))).toThrow(/höchstens 280/);
  });

  it('validiert den kompletten Zeitenstand inklusive Grenzen', () => {
    const input = sanitizeTimesheetInput(
      {
        entries: [workEntry()],
        projects: [project(), project(), project({ id: '55555555-5555-4555-8555-555555555555', name: 'Azubispot' })],
      },
      NOW,
    );
    expect(input.entries).toHaveLength(1);
    expect(input.projects).toHaveLength(2);

    expect(() => sanitizeTimesheetInput({ entries: [workEntry(), workEntry()], projects: [] }, NOW)).toThrow(/Doppelte/);
    expect(() => sanitizeTimesheetInput({ entries: [], projects: [project({ name: '  ' })] }, NOW)).toThrow(/Namen/);
    expect(() => sanitizeTimesheetInput({ entries: 'nein', projects: [] }, NOW)).toThrow(/Ungültige Zeiten/);
  });

  it('fasst einen Zeitenstand für die Teamübersicht zusammen', () => {
    const summary = summarizeTimesheet('emp-1', {
      revision: 4,
      updatedAt: '2026-12-27T12:05:00.000Z',
      entries: [workEntry(), workEntry({ id: OTHER_ID, type: 'work', start: '2026-12-26T08:00:00.000Z', end: null })],
    });
    expect(summary).toEqual({
      userId: 'emp-1',
      revision: 4,
      entryCount: 2,
      activeEntry: true,
      lastEntryDate: '2026-12-27',
      timesheetUpdatedAt: '2026-12-27T12:05:00.000Z',
    });
    expect(summarizeTimesheet('emp-2', null).entryCount).toBe(0);
  });

  it('blendet interne Felder aus der öffentlichen Antwort aus', () => {
    const pub = publicTimesheet({
      userId: 'emp-1',
      revision: 3,
      entries: [],
      projects: [],
      updatedAt: '2026-12-27T12:05:00.000Z',
      updatedBy: 'chef-1',
    });
    expect(pub).toEqual({ revision: 3, entries: [], projects: [], updatedAt: '2026-12-27T12:05:00.000Z' });
    expect(JSON.stringify(pub)).not.toContain('chef-1');
  });
});

describe('Arbeitgeber-Korrekturen', () => {
  const base = { entries: [workEntry()], projects: [project()] };

  it('ergänzt einen Eintrag und protokolliert ihn', () => {
    const result = applyEntryCorrection(
      base,
      {
        action: 'create',
        reason: 'Nachtrag laut Dienstplan',
        entry: {
          type: 'work',
          start: '2026-12-27T13:00:00.000Z',
          end: '2026-12-27T14:30:00.000Z',
          projectId: PROJECT_ID,
          note: '',
        },
      },
      NOW,
    );
    expect(result.entries).toHaveLength(2);
    const created = result.entries.find((entry: TimeEntry) => entry.id !== WORK_ID);
    expect(created?.end).toBe('2026-12-27T14:30:00.000Z');
    expect(result.event.action).toBe('create');
    expect(result.event.reason).toBe('Nachtrag laut Dienstplan');
    expect(result.event.summary).toContain('Neuer Eintrag: Arbeit');
    expect(result.event.after?.id).toBe(created?.id);
  });

  it('verhindert Überschneidungen mit anderen Einträgen', () => {
    expect(() =>
      applyEntryCorrection(
        base,
        {
          action: 'create',
          reason: 'Doppelt',
          entry: {
            type: 'work',
            start: '2026-12-27T11:00:00.000Z',
            end: '2026-12-27T13:00:00.000Z',
            projectId: null,
            note: '',
          },
        },
        NOW,
      ),
    ).toThrow(/überschneidet/);
  });

  it('erlaubt eine verknüpfte Pause innerhalb ihres Arbeitsblocks', () => {
    const withBreak = {
      entries: [workEntry(), workEntry({ id: BREAK_ID, type: 'break', start: '2026-12-27T10:00:00.000Z', end: '2026-12-27T10:30:00.000Z', linkedWorkId: WORK_ID, projectId: null })],
      projects: [project()],
    };
    // Arbeitsblock verkürzen: die verknüpfte Pause liegt teils außerhalb, darf aber nicht als Überschneidung zählen.
    const result = applyEntryCorrection(
      withBreak,
      { action: 'update', entryId: WORK_ID, reason: 'Früher Feierabend', entry: workEntry({ end: '2026-12-27T10:15:00.000Z' }) },
      NOW,
    );
    expect(result.entries[0].end).toBe('2026-12-27T10:15:00.000Z');
    expect(result.event.before?.end).toBe('2026-12-27T12:00:00.000Z');
    expect(result.event.summary).toContain('Geändert');

    // Eine unabhängige Pause außerhalb des Blocks zählt dagegen als Überschneidung.
    const freeBreak = {
      entries: [workEntry(), workEntry({ id: BREAK_ID, type: 'break', start: '2026-12-27T12:30:00.000Z', end: '2026-12-27T13:00:00.000Z', projectId: null })],
      projects: [project()],
    };
    expect(() =>
      applyEntryCorrection(
        freeBreak,
        { action: 'update', entryId: WORK_ID, reason: 'Länger', entry: workEntry({ end: '2026-12-27T12:45:00.000Z' }) },
        NOW,
      ),
    ).toThrow(/überschneidet/);
  });

  it('meldet Korrekturen ohne tatsächliche Änderung', () => {
    expect(() =>
      applyEntryCorrection(base, { action: 'update', entryId: WORK_ID, reason: 'Nichts geändert', entry: workEntry() }, NOW),
    ).toThrow(/keine Änderung/);
  });

  it('löscht einen Arbeitsblock samt verknüpfter Pausen', () => {
    const withBreak = {
      entries: [
        workEntry(),
        workEntry({ id: BREAK_ID, type: 'break', start: '2026-12-27T10:00:00.000Z', end: '2026-12-27T10:30:00.000Z', linkedWorkId: WORK_ID, projectId: null }),
        workEntry({ id: OTHER_ID, start: '2026-12-26T08:00:00.000Z', end: '2026-12-26T09:00:00.000Z' }),
      ],
      projects: [project()],
    };
    const result = applyEntryCorrection(withBreak, { action: 'delete', entryId: WORK_ID, reason: 'Falsch gestempelt' }, NOW);
    expect(result.entries.map((entry: TimeEntry) => entry.id)).toEqual([OTHER_ID]);
    expect(result.event.removed).toHaveLength(1);
    expect(result.event.summary).toContain('Gelöscht');
    expect(result.event.summary).toContain('1 verknüpfter Pause');
    expect(() => applyEntryCorrection(withBreak, { action: 'delete', entryId: '99999999-9999-4999-8999-999999999999', reason: 'Weg' }, NOW)).toThrow(/nicht gefunden/);
  });

  it('formatiert Einträge in deutscher Zeit für Protokoll und Benachrichtigung', () => {
    const label = formatEntryForLog(sanitizeEntry(workEntry(), NOW));
    expect(label).toContain('Arbeit');
    expect(label).toContain('27.12.2026');
    // 08:00 UTC ist im Dezember 09:00 in Berlin.
    expect(label).toContain('09:00');
    expect(label).toContain('13:00');
  });
});

describe('Änderungsprotokoll', () => {
  it('normalisiert Einträge und fällt sicher auf Standardwerte zurück', () => {
    const event = sanitizeAuditEvent({
      id: 'evt-1',
      kind: 'vacation',
      action: 'approved',
      createdAt: '2026-12-27T10:00:00.000Z',
      actorId: 'chef-1',
      actorName: 'Kim',
      employeeId: 'emp-1',
      employeeName: 'Mia',
      reason: '',
      before: { status: 'pending' },
      after: { status: 'approved' },
      removed: [],
      summary: 'Urlaubsantrag genehmigt',
    });
    expect(event.kind).toBe('vacation');
    expect(event.actorName).toBe('Kim');
    expect(event.before).toEqual({ status: 'pending' });
    expect(sanitizeAuditEvent({ id: 'evt-2', kind: 'unbekannt' })).toMatchObject({ kind: 'time', actorName: 'Studioleitung' });
    expect(sanitizeAuditEvent(null)).toBeNull();
  });
});

describe('Zeiten-Abgleich im Client', () => {
  const remoteEntry: TimeEntry = {
    id: WORK_ID,
    type: 'work',
    start: '2026-12-27T08:00:00.000Z',
    end: '2026-12-27T12:00:00.000Z',
    projectId: PROJECT_ID,
    note: 'vom Server',
    createdAt: '2026-12-27T08:00:00.000Z',
    updatedAt: '2026-12-27T08:00:00.000Z',
  };
  const localOnly: TimeEntry = { ...remoteEntry, id: OTHER_ID, note: 'nur lokal' };
  const localDuplicate: TimeEntry = { ...remoteEntry, note: 'lokal, aber schon auf dem Server' };
  const remoteProject: Project = {
    id: PROJECT_ID,
    name: 'Website Relaunch',
    note: '',
    color: 'coral',
    archived: false,
    createdAt: '2026-12-01T09:00:00.000Z',
  };

  it('führt beim ersten Abgleich Server- und lokale Einträge zusammen', () => {
    const merged = mergeTimesheets([localDuplicate, localOnly], [], { entries: [remoteEntry], projects: [remoteProject] });
    expect(merged.entries.map((entry) => entry.id).sort()).toEqual([WORK_ID, OTHER_ID].sort());
    // Bei gleicher ID gewinnt der Server-Stand.
    expect(merged.entries.find((entry) => entry.id === WORK_ID)?.note).toBe('vom Server');
    expect(merged.projects).toHaveLength(1);
  });

  it('prüft und normalisiert Serverantworten', () => {
    const normalized = normalizeServerTimesheet({
      revision: 3,
      entries: [remoteEntry, { id: 'kaputt', type: 'work', start: 'nope' }],
      projects: [remoteProject, { id: 'x', name: '' }],
    });
    expect(normalized?.revision).toBe(3);
    expect(normalized?.entries).toHaveLength(1);
    expect(normalized?.projects).toHaveLength(1);
    expect(normalizeServerTimesheet(null)).toBeNull();
    expect(normalizeServerTimesheet({ entries: [] })).toBeNull();
  });
});
