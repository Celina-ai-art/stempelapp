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
  /** E-Mail-Adresse für Bestätigungen (Urlaubsantrag). */
  email: string;
  /** E-Mail-Adresse der Person, die Urlaubsanträge genehmigt. */
  approverEmail: string;
  /** Soll-Stunden pro Wochentag, beginnend mit Montag. */
  dailyHours: [number, number, number, number, number, number, number];
  vacationDays: number;
  roundingMinutes: RoundingMinutes;
  theme: ThemeMode;
}

export interface Project {
  id: string;
  /** Kategorie bzw. Name des Projekts, z. B. „Social Media“ oder „Website Relaunch“. */
  name: string;
  /** Kurze Notiz: Was machst du in dieser Kategorie? */
  note: string;
  color: ProjectColorId;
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
  /** Bei Pausen: ID des Arbeitsblocks, zu dem die Pause gehört (gleiche Maske). */
  linkedWorkId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PauseInterval {
  start: Date;
  end: Date;
}

export interface Absence {
  id: string;
  type: AbsenceType;
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD */
  endDate: string;
  note: string;
  /** Gesetzt, wenn die Abwesenheit aus einem genehmigten Urlaubsantrag entstanden ist. */
  requestId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type VacationStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export type EmailDeliveryStatus = 'sent' | 'failed' | 'not_configured';

export interface EmailStatus {
  submitted?: EmailDeliveryStatus;
  approvalRequested?: EmailDeliveryStatus;
  decision?: EmailDeliveryStatus;
}

export interface VacationRequest {
  id: string;
  startDate: string;
  endDate: string;
  note: string;
  employeeName: string;
  employeeEmail: string;
  approverEmail: string;
  workingDays: number;
  status: VacationStatus;
  createdAt: string;
  updatedAt: string;
  decidedAt?: string | null;
  rejectionReason?: string | null;
  emailStatus?: EmailStatus;
  /** Nur lokal: Genehmigungslink als Fallback, solange der E-Mail-Versand nicht eingerichtet ist. */
  approvalUrl?: string;
  /** Nur lokal: Token, mit dem ein eigener Antrag zurückgezogen werden kann. */
  manageToken?: string;
}

export interface VacationRequestInput {
  startDate: string;
  endDate: string;
  note: string;
  employeeName: string;
  employeeEmail: string;
  approverEmail: string;
  workingDays: number;
}

export interface AppState {
  version: 2;
  settings: Settings;
  projects: Project[];
  entries: TimeEntry[];
  absences: Absence[];
  vacationRequests: VacationRequest[];
  /** Frühester Tag mit einem erfassten Eintrag. Davor werden keine Soll-Stunden berechnet. */
  trackingStartDate: string | null;
  /** Merkt sich, dass die Standard-Kategorien einmal angelegt wurden (auch wenn sie später gelöscht werden). */
  defaultCategoriesSeeded?: boolean;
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
  note: string;
  color: ProjectColorId;
  archived: boolean;
}

export interface AbsenceInput {
  type: AbsenceType;
  startDate: string;
  endDate: string;
  note: string;
}

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };

/* ---------- Team, Anmeldung & private Nachrichten ---------- */
export type UserRole = 'chef' | 'mitarbeiter';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  color: string;
  active: boolean;
  createdAt: string;
}

export interface DirectoryUser {
  id: string;
  name: string;
  role: UserRole;
  color: string;
  active: boolean;
}

export interface AdminUser extends DirectoryUser {
  email: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ChatMessage {
  id: string;
  from: string;
  to: string;
  text: string;
  createdAt: string;
  readAt: string | null;
}

export interface ConversationSummary {
  peer: DirectoryUser;
  lastMessage: ChatMessage | null;
  unreadCount: number;
  messageCount: number;
  updatedAt: string | null;
}

export interface MessagesOverview {
  conversations: ConversationSummary[];
  directory: DirectoryUser[];
}
