import type {
  Absence,
  AbsenceType,
  AppState,
  Project,
  ProjectColorId,
  RoundingMinutes,
  Settings,
  ThemeMode,
  TimeEntry,
} from '../types';
import { ABSENCE_TYPES } from './catalog';
import { downloadTextFile, toDateKeySafe } from './format';
import { PROJECT_COLORS } from './palette';
import { APP_VERSION, cloneDefaultSettings } from './seed';
import { toDateKey } from './time';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSettings(value: unknown): Settings {
  const base = cloneDefaultSettings();
  if (!isRecord(value)) return base;

  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 80) : base.name;
  const role = typeof value.role === 'string' ? value.role.trim().slice(0, 80) : base.role;
  const dailyHours = Array.isArray(value.dailyHours) && value.dailyHours.length === 7 &&
    value.dailyHours.every((hour) => typeof hour === 'number' && Number.isFinite(hour) && hour >= 0 && hour <= 24)
    ? (value.dailyHours as number[])
    : base.dailyHours;
  const vacationDays =
    typeof value.vacationDays === 'number' && Number.isFinite(value.vacationDays) && value.vacationDays >= 0 && value.vacationDays <= 365
      ? value.vacationDays
      : base.vacationDays;
  const rounding: RoundingMinutes[] = [0, 5, 10, 15];
  const roundingMinutes = rounding.includes(value.roundingMinutes as RoundingMinutes)
    ? (value.roundingMinutes as RoundingMinutes)
    : 0;
  const themes: ThemeMode[] = ['light', 'dark', 'system'];
  const theme = themes.includes(value.theme as ThemeMode) ? (value.theme as ThemeMode) : base.theme;

  return {
    name: name || base.name,
    role,
    dailyHours: [...dailyHours] as Settings['dailyHours'],
    vacationDays,
    roundingMinutes,
    theme,
  };
}

function normalizeProject(value: unknown, index: number): Project {
  if (!isRecord(value)) throw new Error(`Projekt ${index + 1} ist beschädigt.`);
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 60) : '';
  if (!name) throw new Error(`Projekt ${index + 1} hat keinen Namen.`);
  const colorIds = PROJECT_COLORS.map((color) => color.id);
  const color = colorIds.includes(value.color as ProjectColorId) ? (value.color as ProjectColorId) : 'slate';
  const rate = typeof value.hourlyRate === 'number' && Number.isFinite(value.hourlyRate) && value.hourlyRate >= 0 ? value.hourlyRate : null;
  const budget = typeof value.budgetHours === 'number' && Number.isFinite(value.budgetHours) && value.budgetHours > 0 ? value.budgetHours : null;
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `imported-project-${index}`,
    name,
    client: typeof value.client === 'string' ? value.client.trim().slice(0, 60) : '',
    color,
    hourlyRate: rate,
    budgetHours: budget,
    archived: value.archived === true,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
  };
}

function normalizeEntry(value: unknown, index: number, projectIds: Set<string>): TimeEntry {
  if (!isRecord(value)) throw new Error(`Eintrag ${index + 1} ist beschädigt.`);
  if (value.type !== 'work' && value.type !== 'break') {
    throw new Error(`Eintrag ${index + 1} hat einen unbekannten Typ.`);
  }
  const start = typeof value.start === 'string' ? new Date(value.start) : new Date(NaN);
  if (Number.isNaN(start.getTime())) throw new Error(`Eintrag ${index + 1} hat keinen gültigen Beginn.`);
  let end: string | null = null;
  if (value.end !== null && value.end !== undefined) {
    const endDate = typeof value.end === 'string' ? new Date(value.end) : new Date(NaN);
    if (Number.isNaN(endDate.getTime())) throw new Error(`Eintrag ${index + 1} hat kein gültiges Ende.`);
    if (endDate.getTime() < start.getTime()) throw new Error(`Eintrag ${index + 1} endet vor seinem Beginn.`);
    end = endDate.toISOString();
  }
  const projectId =
    typeof value.projectId === 'string' && projectIds.has(value.projectId) ? value.projectId : null;

  return {
    id: typeof value.id === 'string' && value.id ? value.id : `imported-entry-${index}`,
    type: value.type,
    start: start.toISOString(),
    end,
    projectId: value.type === 'work' ? projectId : null,
    note: typeof value.note === 'string' ? value.note.slice(0, 280) : '',
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : start.toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : start.toISOString(),
  };
}

function normalizeAbsence(value: unknown, index: number): Absence {
  if (!isRecord(value)) throw new Error(`Abwesenheit ${index + 1} ist beschädigt.`);
  if (!ABSENCE_TYPES.includes(value.type as AbsenceType)) {
    throw new Error(`Abwesenheit ${index + 1} hat einen unbekannten Typ.`);
  }
  const startDate = typeof value.startDate === 'string' ? value.startDate : '';
  const endDate = typeof value.endDate === 'string' ? value.endDate : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new Error(`Abwesenheit ${index + 1} hat kein gültiges Datum.`);
  }
  const startCheck = toDateKeySafe(startDate);
  const endCheck = toDateKeySafe(endDate);
  if (!startCheck || !endCheck || startCheck !== startDate || endCheck !== endDate) {
    throw new Error(`Abwesenheit ${index + 1} hat kein gültiges Datum.`);
  }
  if (startDate > endDate) throw new Error(`Abwesenheit ${index + 1} endet vor ihrem Beginn.`);

  return {
    id: typeof value.id === 'string' && value.id ? value.id : `imported-absence-${index}`,
    type: value.type as AbsenceType,
    startDate,
    endDate,
    note: typeof value.note === 'string' ? value.note.slice(0, 280) : '',
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  };
}

/**
 * Prüft und normalisiert ein importiertes Backup. Wirft bei ungültigen Dateien
 * eine verständliche Fehlermeldung.
 */
export function parseBackup(raw: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Die Datei enthält kein gültiges JSON.');
  }
  if (!isRecord(parsed)) throw new Error('Die Datei ist kein gültiges Stempel-Backup.');
  if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.entries) || !Array.isArray(parsed.absences)) {
    throw new Error('Die Datei ist kein gültiges Stempel-Backup.');
  }

  const projects = parsed.projects.map(normalizeProject);
  const projectIds = new Set(projects.map((project) => project.id));
  const entries = parsed.entries.map((entry, index) => normalizeEntry(entry, index, projectIds));
  const duplicateActive = entries.filter((entry) => entry.end === null);
  if (duplicateActive.length > 1) {
    // Nur einen laufenden Eintrag behalten – den zuletzt gestarteten.
    const keep = duplicateActive.sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0];
    for (const entry of duplicateActive) {
      if (entry.id !== keep.id) {
        const startMs = Date.parse(entry.start);
        entry.end = new Date(Math.max(startMs, Date.now())).toISOString();
      }
    }
  }
  const absences = parsed.absences.map(normalizeAbsence);

  return {
    version: APP_VERSION,
    isDemo: parsed.isDemo === true,
    settings: normalizeSettings(parsed.settings),
    projects,
    entries,
    absences,
  };
}

export function serializeBackup(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function downloadBackup(state: AppState): void {
  const date = toDateKey(new Date());
  downloadTextFile(`stempel-backup-${date}.json`, serializeBackup(state), 'application/json');
}
