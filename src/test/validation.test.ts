import { describe, expect, it } from 'vitest';
import type { AppState, EntryDraft, Project, ProjectInput } from '../types';
import { cloneDefaultSettings } from '../lib/seed';
import {
  isValidEmail,
  validateAbsenceInput,
  validateEntryDraft,
  validatePauseInterval,
  validateProjectInput,
  validateVacationRequest,
} from '../lib/validation';

function at(dateKey: string, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString();
}

function project(id: string, name: string): Project {
  return {
    id,
    name,
    client: '',
    color: 'coral',
    hourlyRate: 90,
    budgetHours: 40,
    archived: false,
    createdAt: at('2026-12-01', '08:00'),
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    version: 2,
    settings: cloneDefaultSettings(),
    projects: [project('p1', 'Website'), project('p2', 'Branding')],
    vacationRequests: [],
    trackingStartDate: '2026-12-01',
    entries: [
      {
        id: 'e1',
        type: 'work',
        start: at('2026-12-21', '08:00'),
        end: at('2026-12-21', '12:00'),
        projectId: 'p1',
        note: '',
        createdAt: at('2026-12-21', '08:00'),
        updatedAt: at('2026-12-21', '08:00'),
      },
      {
        id: 'e2',
        type: 'break',
        start: at('2026-12-21', '12:00'),
        end: at('2026-12-21', '12:30'),
        projectId: null,
        note: '',
        createdAt: at('2026-12-21', '12:00'),
        updatedAt: at('2026-12-21', '12:00'),
      },
    ],
    absences: [
      {
        id: 'a1',
        type: 'urlaub',
        startDate: '2026-12-24',
        endDate: '2026-12-25',
        note: '',
        createdAt: at('2026-12-01', '08:00'),
        updatedAt: at('2026-12-01', '08:00'),
      },
    ],
    ...overrides,
  };
}

const NOW = Date.parse(at('2026-12-21', '18:00'));

function draft(start: string, end: string | null, overrides: Partial<EntryDraft> = {}): EntryDraft {
  return {
    type: 'work',
    start: new Date(start),
    end: end ? new Date(end) : null,
    projectId: 'p1',
    note: '',
    ...overrides,
  };
}

describe('Eintragsvalidierung', () => {
  it('akzeptiert einen freien Zeitraum', () => {
    const state = makeState();
    expect(validateEntryDraft(state, draft(at('2026-12-21', '13:00'), at('2026-12-21', '17:00')), NOW)).toBeNull();
    // Direkt angrenzende Einträge überschneiden sich nicht.
    expect(validateEntryDraft(state, draft(at('2026-12-21', '12:30'), at('2026-12-21', '14:00')), NOW)).toBeNull();
    expect(validateEntryDraft(state, draft(at('2026-12-20', '08:00'), at('2026-12-20', '09:00')), NOW)).toBeNull();
  });

  it('erkennt Überschneidungen mit Arbeit und Pause', () => {
    const state = makeState();
    expect(validateEntryDraft(state, draft(at('2026-12-21', '11:00'), at('2026-12-21', '13:00')), NOW)).toContain(
      'überschneidet',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-21', '12:10'), at('2026-12-21', '13:00')), NOW)).toContain(
      'überschneidet',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-21', '07:00'), at('2026-12-21', '08:30')), NOW)).toContain(
      'überschneidet',
    );
    // Beim Bearbeiten stört der eigene Eintrag nicht.
    expect(validateEntryDraft(state, draft(at('2026-12-21', '08:15'), at('2026-12-21', '12:00')), NOW, 'e1')).toBeNull();
  });

  it('meldet Überschneidungen mit laufenden Einträgen', () => {
    const state = makeState({
      entries: [
        ...makeState().entries,
        {
          id: 'live',
          type: 'work',
          start: at('2026-12-21', '13:00'),
          end: null,
          projectId: 'p1',
          note: '',
          createdAt: at('2026-12-21', '13:00'),
          updatedAt: at('2026-12-21', '13:00'),
        },
      ],
    });
    expect(validateEntryDraft(state, draft(at('2026-12-21', '14:00'), at('2026-12-21', '15:00')), NOW)).toContain(
      'laufenden Eintrag',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-21', '12:30'), at('2026-12-21', '13:00')), NOW)).toBeNull();
  });

  it('weist ungültige Zeiten und Enden in der Zukunft ab', () => {
    const state = makeState();
    expect(validateEntryDraft(state, draft(at('2026-12-21', '12:00'), at('2026-12-21', '11:00')), NOW)).toContain(
      'nach dem Beginn',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-21', '13:00'), at('2026-12-21', '13:00')), NOW)).toContain(
      'nach dem Beginn',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-21', '13:00'), at('2026-12-21', '18:30')), NOW)).toContain(
      'Zukunft',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-22', '08:00'), at('2026-12-22', '09:00')), NOW)).toContain(
      'Zukunft',
    );
    expect(validateEntryDraft(state, draft(at('2026-12-21', '13:00'), null), NOW)).toBeNull();
    expect(validateEntryDraft(state, draft(at('2026-12-21', '18:05'), null), NOW)).toContain('Zukunft');
  });

  it('begrenzt Einträge auf 24 Stunden', () => {
    const state = makeState();
    const start = at('2026-12-20', '08:00');
    expect(validateEntryDraft(state, draft(start, at('2026-12-21', '08:01')), NOW)).toContain('höchstens 24 Stunden');
    // Genau 24 Stunden sind erlaubt.
    expect(validateEntryDraft(state, draft(start, at('2026-12-21', '08:00')), NOW)).toBeNull();
  });

  it('prüft Projekt und Notizlänge', () => {
    const state = makeState();
    expect(validateEntryDraft(state, draft(at('2026-12-21', '13:00'), at('2026-12-21', '14:00'), { projectId: 'weg' }), NOW)).toContain(
      'existiert nicht mehr',
    );
    expect(
      validateEntryDraft(state, draft(at('2026-12-21', '13:00'), at('2026-12-21', '14:00'), { projectId: null }), NOW),
    ).toBeNull();
    expect(
      validateEntryDraft(state, draft(at('2026-12-21', '13:00'), at('2026-12-21', '14:00'), { note: 'x'.repeat(281) }), NOW),
    ).toContain('280');
    // Pausen brauchen kein Projekt.
    expect(
      validateEntryDraft(
        state,
        draft(at('2026-12-21', '13:00'), at('2026-12-21', '13:15'), { type: 'break', projectId: 'weg' }),
        NOW,
      ),
    ).toBeNull();
  });
});

describe('Projektvalidierung', () => {
  const base: ProjectInput = {
    name: 'Neues Projekt',
    client: '',
    color: 'coral',
    hourlyRate: null,
    budgetHours: null,
    archived: false,
  };

  it('akzeptiert gültige Projekte', () => {
    const state = makeState();
    expect(validateProjectInput(state, base)).toBeNull();
    expect(validateProjectInput(state, { ...base, name: 'Website', hourlyRate: 120, budgetHours: 25 }, 'p1')).toBeNull();
  });

  it('weist doppelte Namen, zu kurze Namen und ungültige Zahlen ab', () => {
    const state = makeState();
    expect(validateProjectInput(state, { ...base, name: 'website' })).toContain('bereits');
    expect(validateProjectInput(state, { ...base, name: 'Website' }, 'p1')).toBeNull();
    expect(validateProjectInput(state, { ...base, name: 'A' })).toContain('mindestens 2');
    expect(validateProjectInput(state, { ...base, hourlyRate: -1 })).toContain('Stundensatz');
    expect(validateProjectInput(state, { ...base, hourlyRate: 5001 })).toContain('Stundensatz');
    expect(validateProjectInput(state, { ...base, budgetHours: 0 })).toContain('Budget');
    expect(validateProjectInput(state, { ...base, client: 'x'.repeat(61) })).toContain('Kundenname');
  });
});

describe('Abwesenheitsvalidierung', () => {
  it('akzeptiert Arbeitstage und ignoriert den eigenen Eintrag beim Bearbeiten', () => {
    const state = makeState();
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-12-21', endDate: '2026-12-23', note: '' }),
    ).toBeNull();
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-12-24', endDate: '2026-12-25', note: '' }, 'a1'),
    ).toBeNull();
  });

  it('weist falsche Reihenfolge, Überschneidungen und reine Wochenenden ab', () => {
    const state = makeState();
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-12-23', endDate: '2026-12-21', note: '' }),
    ).toContain('am oder nach dem Beginn');
    expect(
      validateAbsenceInput(state, { type: 'krank', startDate: '2026-12-25', endDate: '2026-12-28', note: '' }),
    ).toContain('überschneidet');
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-12-26', endDate: '2026-12-27', note: '' }),
    ).toContain('keine Arbeitstage');
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-12-21', endDate: '2026-12-23', note: 'x'.repeat(281) }),
    ).toContain('280');
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-13-01', endDate: '2026-13-02', note: '' }),
    ).toContain('gültigen Zeitraum');
  });

  it('berücksichtigt einen individuellen Wochenplan', () => {
    const state = makeState({
      settings: { ...cloneDefaultSettings(), dailyHours: [8, 8, 8, 8, 8, 8, 0] },
    });
    expect(
      validateAbsenceInput(state, { type: 'urlaub', startDate: '2026-12-26', endDate: '2026-12-26', note: '' }),
    ).toBeNull();
  });
});

describe('Urlaubsantrag-Validierung', () => {
  const base = {
    startDate: '2026-12-28',
    endDate: '2026-12-30',
    note: 'Winterurlaub',
    employeeName: 'Kim Muster',
    employeeEmail: 'kim@example.com',
    approverEmail: 'chef@example.com',
    workingDays: 3,
  };

  it('akzeptiert einen gültigen Antrag und prüft E-Mail-Adressen', () => {
    const state = makeState();
    expect(validateVacationRequest(state, base)).toBeNull();
    expect(isValidEmail('kim@example.com')).toBe(true);
    expect(isValidEmail('nicht-gueltig')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(validateVacationRequest(state, { ...base, startDate: '2026-12-26', endDate: '2026-12-27', workingDays: 0 })).toContain(
      'keine Arbeitstage',
    );
    expect(validateVacationRequest(state, { ...base, employeeName: '   ' })).toContain('Namen');
    expect(validateVacationRequest(state, { ...base, employeeEmail: 'kaputt' })).toContain('Bestätigung');
    expect(validateVacationRequest(state, { ...base, approverEmail: 'kaputt' })).toContain('Genehmigung');
    expect(validateVacationRequest(state, { ...base, approverEmail: 'kim@example.com' })).toBeNull();
  });

  it('weist falsche Zeiträume, Arbeitstage und Notizen ab', () => {
    const state = makeState();
    expect(validateVacationRequest(state, { ...base, startDate: '2026-12-31', endDate: '2026-12-28' })).toContain(
      'am oder nach dem Beginn',
    );
    expect(validateVacationRequest(state, { ...base, startDate: '2026-13-01', endDate: '2026-13-02' })).toContain(
      'gültigen Zeitraum',
    );
    expect(validateVacationRequest(state, { ...base, workingDays: 4 })).toContain('Arbeitstage');
    expect(validateVacationRequest(state, { ...base, note: 'x'.repeat(281) })).toContain('280');
  });

  it('erkennt Überschneidungen mit Abwesenheiten und aktiven Anträgen, nicht mit abgelehnten', () => {
    const state = makeState();
    expect(validateVacationRequest(state, { ...base, startDate: '2026-12-24', endDate: '2026-12-28' })).toContain(
      'Abwesenheit',
    );

    const pendingState = makeState({
      vacationRequests: [
        {
          id: 'v1',
          startDate: '2026-12-28',
          endDate: '2026-12-30',
          note: '',
          employeeName: 'Kim',
          employeeEmail: 'kim@example.com',
          approverEmail: 'chef@example.com',
          workingDays: 3,
          status: 'pending',
          createdAt: at('2026-12-01', '08:00'),
          updatedAt: at('2026-12-01', '08:00'),
        },
      ],
    });
    expect(validateVacationRequest(pendingState, { ...base, startDate: '2026-12-30', endDate: '2026-12-31', workingDays: 2 })).toContain(
      'Urlaubsantrag',
    );
    expect(
      validateVacationRequest(pendingState, { ...base, startDate: '2026-12-28', endDate: '2026-12-30' }, 'v1'),
    ).toBeNull();

    const rejectedState = makeState({
      vacationRequests: [{ ...pendingState.vacationRequests[0], status: 'rejected' }],
    });
    expect(validateVacationRequest(rejectedState, base)).toBeNull();
  });
});

describe('Pausenvalidierung in gemeinsamer Maske', () => {
  it('akzeptiert eine Pause innerhalb der Arbeitszeit', () => {
    const state = makeState();
    const work = draft(at('2026-12-21', '13:00'), at('2026-12-21', '18:00'));
    const pause = { start: new Date(at('2026-12-21', '15:00')), end: new Date(at('2026-12-21', '15:30')) };
    expect(validatePauseInterval(state, work, pause, NOW)).toBeNull();
    // Ohne Pause ist alles in Ordnung.
    expect(validatePauseInterval(state, work, null, NOW)).toBeNull();
  });

  it('weist Pausen außerhalb der Arbeitszeit und zu lange Pausen ab', () => {
    const state = makeState();
    const work = draft(at('2026-12-21', '09:00'), at('2026-12-21', '13:00'));
    expect(
      validatePauseInterval(state, work, { start: new Date(at('2026-12-21', '08:45')), end: new Date(at('2026-12-21', '09:15')) }, NOW),
    ).toContain('innerhalb der Arbeitszeit');
    expect(
      validatePauseInterval(state, work, { start: new Date(at('2026-12-21', '12:45')), end: new Date(at('2026-12-21', '13:15')) }, NOW),
    ).toContain('innerhalb der Arbeitszeit');
    expect(
      validatePauseInterval(state, work, { start: new Date(at('2026-12-21', '09:00')), end: new Date(at('2026-12-21', '13:00')) }, NOW),
    ).toContain('kürzer als die Arbeitszeit');
    expect(
      validatePauseInterval(state, work, { start: new Date(at('2026-12-21', '10:00')), end: new Date(at('2026-12-21', '10:00')) }, NOW),
    ).toContain('nach dem Pausenbeginn');
  });

  it('erkennt Überschneidungen mit anderen Einträgen und ignoriert verknüpfte Einträge beim Bearbeiten', () => {
    const state = makeState();
    const work = draft(at('2026-12-21', '07:00'), at('2026-12-21', '13:00'));
    // e1 (08:00–12:00) überschneidet die Pause (09:00–09:30).
    expect(
      validatePauseInterval(state, work, { start: new Date(at('2026-12-21', '09:00')), end: new Date(at('2026-12-21', '09:30')) }, NOW),
    ).toContain('überschneidet');
    // Beim Bearbeiten von e1 samt verknüpfter Pause stören die eigenen Einträge nicht.
    expect(
      validatePauseInterval(state, draft(at('2026-12-21', '08:00'), at('2026-12-21', '12:00')), { start: new Date(at('2026-12-21', '09:00')), end: new Date(at('2026-12-21', '09:30')) }, NOW, ['e1', 'pause1']),
    ).toBeNull();
    // Bei laufendem Arbeitsblock ist keine Pause erlaubt.
    expect(
      validatePauseInterval(state, draft(at('2026-12-21', '13:00'), null), { start: new Date(at('2026-12-21', '14:00')), end: new Date(at('2026-12-21', '14:30')) }, NOW),
    ).toContain('laufenden Eintrag');
  });
});
