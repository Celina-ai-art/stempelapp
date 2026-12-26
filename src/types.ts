export type EntryType = 'work' | 'break';

export type AbsenceType = 'urlaub' | 'krank' | 'feiertag' | 'unbezahlt' | 'sonstiges';

export type ThemeMode = 'light' | 'dark' | 'system';

export type RoundingMinutes = 0 | 5 | 10 | 15;

export type ProjectColorId =
  | 'coral'
  | 'sage'
  | 'sun'
  | 'sky'
  | 'lilac'
  | 'rose'
  | 'teal'
  | 'slate';

export interface Settings {
  name: string;
  role: string;
  /** Soll-Stunden pro Wochentag, beginnend mit Montag. */
  dailyHours: [number, number, number, number, number, number, number];
  vacationDays: number;
  roundingMinutes: RoundingMinutes;
  theme: ThemeMode;
}

export interface Project {
  id: string;
  name: string;
  client: string;
  color: ProjectColorId;
  hourlyRate: number | null;
  budgetHours: number | null;
  archived: boolean;
  createdAt: string;
}

export interface TimeEntry {
  id: string;
  type: EntryType;
  /** ISO-Zeitstempel */
  start: string;
  /** ISO-Zeitstempel; null, solange der Eintrag läuft. */
  end: string | null;
  projectId: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Absence {
  id: string;
  type: AbsenceType;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  version: 1;
  isDemo: boolean;
  settings: Settings;
  projects: Project[];
  entries: TimeEntry[];
  absences: Absence[];
}

export interface EntryDraft {
  type: EntryType;
  start: Date;
  end: Date | null;
  projectId: string | null;
  note: string;
}

export interface ProjectInput {
  name: string;
  client: string;
  color: ProjectColorId;
  hourlyRate: number | null;
  budgetHours: number | null;
  archived: boolean;
}

export interface AbsenceInput {
  type: AbsenceType;
  startDate: string;
  endDate: string;
  note: string;
}

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };
