import type { AbsenceInput, AppState, EntryDraft, ProjectInput } from '../types';
import { toDateKeySafe } from './format';
import { formatEntryLabel, workingDaysBetween } from './time';

const MAX_ENTRY_SECONDS = 24 * 3600;

export function validateEntryDraft(
  state: Pick<AppState, 'entries' | 'projects'>,
  draft: EntryDraft,
  nowMs: number = Date.now(),
  ignoreId?: string,
): string | null {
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
    if (entry.id === ignoreId) return false;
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
