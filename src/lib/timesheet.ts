import type {
  AppState,
  Project,
  ProjectColorId,
  ServerTimesheet,
  TimeEntry,
} from '../types';
import { earliestEntryDate } from './time';

/** Lokaler Cache pro angemeldetem Konto (der Gast-Modus nutzt weiterhin STORAGE_KEY). */
export const ACCOUNT_KEY_PREFIX = 'stempelapp.state.v2.user.';
export const GUEST_MIGRATED_KEY = 'stempelapp.guest-migrated-to';
export const TIMESHEET_SYNC_PREFIX = 'stempelapp.timesheet-sync.';

export interface TimesheetSyncMeta {
  /** Zuletzt bekannte Server-Revision; null = noch nie mit dem Server abgeglichen. */
  baseRevision: number | null;
  /** Es gibt lokale Änderungen, die noch nicht hochgeladen wurden. */
  dirty: boolean;
}

const PROJECT_COLOR_IDS: ProjectColorId[] = ['coral', 'sage', 'sun', 'sky', 'lilac', 'rose', 'teal', 'slate'];

export function accountStorageKey(userId: string): string {
  return `${ACCOUNT_KEY_PREFIX}${userId}`;
}

export function syncMetaKey(userId: string): string {
  return `${TIMESHEET_SYNC_PREFIX}${userId}`;
}

export function readSyncMeta(storage: Pick<Storage, 'getItem'> | null, userId: string): TimesheetSyncMeta {
  if (!storage) return { baseRevision: null, dirty: false };
  try {
    const raw = storage.getItem(syncMetaKey(userId));
    if (!raw) return { baseRevision: null, dirty: false };
    const parsed = JSON.parse(raw) as Partial<TimesheetSyncMeta> | null;
    return {
      baseRevision: Number.isInteger(parsed?.baseRevision) ? (parsed?.baseRevision as number) : null,
      dirty: parsed?.dirty === true,
    };
  } catch {
    return { baseRevision: null, dirty: false };
  }
}

export function writeSyncMeta(
  storage: Pick<Storage, 'setItem'> | null,
  userId: string,
  meta: TimesheetSyncMeta,
): void {
  if (!storage) return;
  try {
    storage.setItem(syncMetaKey(userId), JSON.stringify(meta));
  } catch {
    // localStorage kann voll oder gesperrt sein – der Sync funktioniert dann ohne Merker.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeProject(raw: unknown): Project | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name) return null;
  const color = PROJECT_COLOR_IDS.includes(raw.color as ProjectColorId) ? (raw.color as ProjectColorId) : 'slate';
  return {
    id,
    name: name.slice(0, 80),
    note: typeof raw.note === 'string' ? raw.note.slice(0, 300) : '',
    color,
    archived: raw.archived === true,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

function normalizeEntry(raw: unknown): TimeEntry | null {
  if (!isRecord(raw)) return null;
  if (raw.type !== 'work' && raw.type !== 'break') return null;
  const id = typeof raw.id === 'string' && raw.id ? raw.id : '';
  const startMs = typeof raw.start === 'string' ? Date.parse(raw.start) : NaN;
  if (!id || !Number.isFinite(startMs)) return null;
  let end: string | null = null;
  if (raw.end !== null && raw.end !== undefined) {
    const endMs = typeof raw.end === 'string' ? Date.parse(raw.end) : NaN;
    if (!Number.isFinite(endMs) || endMs < startMs) return null;
    end = new Date(endMs).toISOString();
  }
  const entry: TimeEntry = {
    id,
    type: raw.type,
    start: new Date(startMs).toISOString(),
    end,
    projectId: raw.type === 'work' && typeof raw.projectId === 'string' && raw.projectId ? raw.projectId : null,
    note: typeof raw.note === 'string' ? raw.note.slice(0, 280) : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(startMs).toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(startMs).toISOString(),
  };
  if (raw.type === 'break' && typeof raw.linkedWorkId === 'string' && raw.linkedWorkId) {
    entry.linkedWorkId = raw.linkedWorkId;
  }
  return entry;
}

/** Prüft und normalisiert einen Zeitenstand aus der API (Antwort von GET/PUT /api/timesheet). */
export function normalizeServerTimesheet(raw: unknown): ServerTimesheet | null {
  if (!isRecord(raw) || !Array.isArray(raw.entries) || !Array.isArray(raw.projects)) return null;
  const revision = Number.isInteger(raw.revision) && (raw.revision as number) > 0 ? (raw.revision as number) : 1;
  const entries = raw.entries
    .map(normalizeEntry)
    .filter((entry): entry is TimeEntry => entry !== null)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const projects = raw.projects
    .map(normalizeProject)
    .filter((project): project is Project => project !== null);
  return {
    revision,
    entries,
    projects,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

/**
 * Führt lokale und Server-Daten zusammen, wenn ein Konto zum ersten Mal
 * abgeglichen wird und der Server bereits einen Stand hat (z. B. Umzug vom
 * lokalen Gast-Modus in ein bestehendes Konto). Bei gleicher ID gewinnt der
 * Server; nur lokal vorhandene Einträge/Kategorien kommen hinzu.
 */
export function mergeTimesheets(
  localEntries: TimeEntry[],
  localProjects: Project[],
  remote: Pick<ServerTimesheet, 'entries' | 'projects'>,
): { entries: TimeEntry[]; projects: Project[] } {
  const entriesById = new Map<string, TimeEntry>();
  for (const entry of remote.entries) entriesById.set(entry.id, entry);
  for (const entry of localEntries) {
    if (!entriesById.has(entry.id)) entriesById.set(entry.id, entry);
  }
  const projectsById = new Map<string, Project>();
  for (const project of remote.projects) projectsById.set(project.id, project);
  for (const project of localProjects) {
    if (!projectsById.has(project.id)) projectsById.set(project.id, project);
  }
  return {
    entries: Array.from(entriesById.values()).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    projects: Array.from(projectsById.values()),
  };
}

/** Übernimmt einen Server-Zeitenstand in den lokalen App-Zustand. */
export function applyTimesheetToState(
  state: AppState,
  entries: TimeEntry[],
  projects: Project[],
): AppState {
  return {
    ...state,
    entries,
    projects,
    trackingStartDate: earliestEntryDate(entries),
  };
}
