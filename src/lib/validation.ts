import type { AbsenceInput, AppState, EntryDraft, PauseInterval, ProjectInput, VacationRequestInput } from '../types';
import { toDateKeySafe } from './format';
import { formatEntryLabel, workingDaysBetween } from './time';

const MAX_ENTRY_SECONDS = 24 * 3600;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

export function validateEntryDraft(
  state: Pick<AppState, 'entries' | 'projects'>,
  draft: EntryDraft,
  nowMs: number = Date.now(),
  ignoreIds?: string | string[],
): string | null {
  const ignored = new Set(Array.isArray(ignoreIds) ? ignoreIds : ignoreIds ? [ignoreIds] : []);
  const startMs = draft.start.getTime();
  const endMs = draft.end ? draft.end.getTime() : null;
  if (!Number.isFinite(startMs)) return 'Bitte gib einen gültigen Beginn an.';
  if (endMs !== null && !Number.isFinite(endMs)) return 'Bitte gib ein gültiges Ende an.';

  if (endMs !== null) {
    const duration = (endMs - startMs) / 1000;
    if (duration <= 0) return 'Das Ende muss nach dem Beginn liegen.';
    if (duration > MAX_ENTRY_SECONDS) return 'Ein Eintrag darf höchstens 24 Stunden lang sein.';
    if (endMs > nowMs + 60_000) return 'Das Ende darf nicht in der Zukunft liegen.';
  }
  if (startMs > nowMs + 60_000) return 'Der Beginn darf nicht in der Zukunft liegen.';

  if (draft.type === 'work' && draft.projectId) {
    const project = state.projects.find((item) => item.id === draft.projectId);
    if (!project) return 'Das gewählte Projekt existiert nicht mehr.';
  }
  if (draft.note.length > 280) return 'Die Notiz darf höchstens 280 Zeichen lang sein.';

  const draftEnd = endMs ?? nowMs;
  const conflict = state.entries.find((entry) => {
    if (ignored.has(entry.id)) return false;
    const otherStart = Date.parse(entry.start);
    const otherEnd = entry.end ? Date.parse(entry.end) : nowMs;
    if (!Number.isFinite(otherStart) || !Number.isFinite(otherEnd)) return false;
    return startMs < otherEnd && draftEnd > otherStart;
  });
  if (conflict) {
    const label = conflict.end === null ? 'deinem laufenden Eintrag' : `dem Eintrag am ${formatEntryLabel(conflict)}`;
    return `Der Zeitraum überschneidet sich mit ${label}.`;
  }

  return null;
}

/**
 * Prüft eine Pause, die zusammen mit einem Arbeitsblock in derselben Maske
 * erfasst wird: Sie muss vollständig innerhalb der Arbeitszeit liegen, kürzer
 * als diese sein und darf sich nicht mit anderen Einträgen überschneiden.
 */
export function validatePauseInterval(
  state: Pick<AppState, 'entries'>,
  workDraft: EntryDraft,
  pause: PauseInterval | null,
  nowMs: number = Date.now(),
  ignoreIds?: string | string[],
): string | null {
  if (!pause) return null;
  if (workDraft.end === null) return 'Bei einem laufenden Eintrag kann keine Pause angegeben werden.';
  const ignored = new Set(Array.isArray(ignoreIds) ? ignoreIds : ignoreIds ? [ignoreIds] : []);

  const pauseStart = pause.start.getTime();
  const pauseEnd = pause.end.getTime();
  if (!Number.isFinite(pauseStart) || !Number.isFinite(pauseEnd)) {
    return 'Bitte gib für die Pause gültige Zeiten an.';
  }
  if (pauseEnd <= pauseStart) return 'Das Pausenende muss nach dem Pausenbeginn liegen.';
  if (pauseEnd > nowMs + 60_000) return 'Die Pause darf nicht in der Zukunft liegen.';

  const workStart = workDraft.start.getTime();
  const workEnd = workDraft.end.getTime();
  if (pauseStart < workStart || pauseEnd > workEnd) {
    return 'Die Pause muss innerhalb der Arbeitszeit liegen.';
  }
  const grossSeconds = (workEnd - workStart) / 1000;
  const pauseSeconds = (pauseEnd - pauseStart) / 1000;
  if (pauseSeconds >= grossSeconds) {
    return 'Die Pause muss kürzer als die Arbeitszeit sein.';
  }

  const conflict = state.entries.find((entry) => {
    if (ignored.has(entry.id)) return false;
    const otherStart = Date.parse(entry.start);
    const otherEnd = entry.end ? Date.parse(entry.end) : nowMs;
    if (!Number.isFinite(otherStart) || !Number.isFinite(otherEnd)) return false;
    return pauseStart < otherEnd && pauseEnd > otherStart;
  });
  if (conflict) {
    const label = conflict.end === null ? 'deinem laufenden Eintrag' : `dem Eintrag am ${formatEntryLabel(conflict)}`;
    return `Die Pause überschneidet sich mit ${label}.`;
  }
  return null;
}

export function validateProjectInput(
  state: Pick<AppState, 'projects'>,
  input: ProjectInput,
  ignoreId?: string,
): string | null {
  const name = input.name.trim();
  if (name.length < 2) return 'Der Projektname braucht mindestens 2 Zeichen.';
  if (name.length > 60) return 'Der Projektname darf höchstens 60 Zeichen lang sein.';
  if (input.client.trim().length > 60) return 'Der Kundenname darf höchstens 60 Zeichen lang sein.';
  if (input.hourlyRate !== null && (!Number.isFinite(input.hourlyRate) || input.hourlyRate < 0 || input.hourlyRate > 5000)) {
    return 'Der Stundensatz muss zwischen 0 und 5.000 € liegen.';
  }
  if (input.budgetHours !== null && (!Number.isFinite(input.budgetHours) || input.budgetHours <= 0 || input.budgetHours > 10000)) {
    return 'Das Budget muss zwischen 0 und 10.000 Stunden liegen.';
  }
  const duplicate = state.projects.find(
    (project) => project.id !== ignoreId && project.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) return 'Ein Projekt mit diesem Namen gibt es bereits.';
  return null;
}

export function validateAbsenceInput(
  state: Pick<AppState, 'absences' | 'settings'>,
  input: AbsenceInput,
  ignoreId?: string,
): string | null {
  const { startDate, endDate } = input;
  if (
    !startDate ||
    !endDate ||
    toDateKeySafe(startDate) !== startDate ||
    toDateKeySafe(endDate) !== endDate
  ) {
    return 'Bitte wähle einen gültigen Zeitraum.';
  }
  if (startDate > endDate) return 'Das Ende muss am oder nach dem Beginn liegen.';
  if (input.note.length > 280) return 'Die Notiz darf höchstens 280 Zeichen lang sein.';

  const conflict = state.absences.find(
    (absence) => absence.id !== ignoreId && absence.startDate <= endDate && absence.endDate >= startDate,
  );
  if (conflict) return 'Dieser Zeitraum überschneidet sich mit einer anderen Abwesenheit.';

  if (workingDaysBetween(startDate, endDate, state.settings) === 0) {
    return 'Der Zeitraum enthält keine Arbeitstage laut deinem Wochenplan.';
  }
  return null;
}

/**
 * Prüft einen Urlaubsantrag: Zeitraum, Arbeitstage, E-Mail-Adressen und
 * Überschneidungen mit Abwesenheiten sowie offenen oder genehmigten Anträgen.
 */
export function validateVacationRequest(
  state: Pick<AppState, 'absences' | 'settings' | 'vacationRequests'>,
  input: VacationRequestInput,
  ignoreId?: string,
): string | null {
  const { startDate, endDate } = input;
  if (
    !startDate ||
    !endDate ||
    toDateKeySafe(startDate) !== startDate ||
    toDateKeySafe(endDate) !== endDate
  ) {
    return 'Bitte wähle einen gültigen Zeitraum.';
  }
  if (startDate > endDate) return 'Das Ende muss am oder nach dem Beginn liegen.';
  if (input.note.length > 280) return 'Die Notiz darf höchstens 280 Zeichen lang sein.';

  const name = input.employeeName.trim();
  if (name.length < 1) return 'Bitte gib deinen Namen an.';
  if (name.length > 80) return 'Der Name darf höchstens 80 Zeichen lang sein.';
  if (!isValidEmail(input.employeeEmail)) return 'Bitte gib eine gültige E-Mail-Adresse für die Bestätigung an.';
  if (!isValidEmail(input.approverEmail)) {
    return 'Bitte gib eine gültige E-Mail-Adresse für die Genehmigung an.';
  }

  const workDays = workingDaysBetween(startDate, endDate, state.settings);
  if (workDays === 0) {
    return 'Der Zeitraum enthält keine Arbeitstage laut deinem Wochenplan.';
  }
  if (workDays !== input.workingDays) {
    return 'Die Anzahl der Arbeitstage hat sich geändert. Bitte prüfe den Zeitraum.';
  }

  const absentConflict = state.absences.find(
    (absence) => absence.startDate <= endDate && absence.endDate >= startDate,
  );
  if (absentConflict) {
    return 'Dieser Zeitraum überschneidet sich mit einer bereits eingetragenen Abwesenheit.';
  }

  const requestConflict = state.vacationRequests.find(
    (request) =>
      request.id !== ignoreId &&
      (request.status === 'pending' || request.status === 'approved') &&
      request.startDate <= endDate &&
      request.endDate >= startDate,
  );
  if (requestConflict) {
    return 'Dieser Zeitraum überschneidet sich mit einem anderen Urlaubsantrag.';
  }
  return null;
}
