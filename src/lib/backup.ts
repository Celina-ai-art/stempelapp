import { BUNDESLAENDER } from './holidays';
import type {
  Absence,
  AbsenceType,
  AppState,
  EmailDeliveryStatus,
  EmailStatus,
  Project,
  ProjectColorId,
  RoundingMinutes,
  Settings,
  ThemeMode,
  TimeEntry,
  VacationRequest,
  VacationStatus,
} from '../types';
import { ABSENCE_TYPES } from './catalog';
import { normalizeEmploymentType } from './employment';
import { downloadTextFile, toDateKeySafe } from './format';
import { PROJECT_COLORS } from './palette';
import { APP_VERSION, cloneDefaultSettings } from './seed';
import { earliestEntryDate, toDateKey } from './time';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSettings(value: unknown): Settings {
  const base = cloneDefaultSettings();
  if (!isRecord(value)) return base;

  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 80) : base.name;
  const role = typeof value.role === 'string' ? value.role.trim().slice(0, 80) : base.role;
  const email = typeof value.email === 'string' ? value.email.trim().slice(0, 254) : '';
  const approverEmail = typeof value.approverEmail === 'string' ? value.approverEmail.trim().slice(0, 254) : '';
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
  const employmentType = normalizeEmploymentType(value.employmentType ?? base.employmentType);
  const federalState =
    value.federalState === 'ALL' || BUNDESLAENDER.some((state) => state.code === value.federalState)
      ? (value.federalState as Settings['federalState'])
      : (base.federalState ?? 'ALL');

  return {
    name,
    role,
    email,
    approverEmail,
    dailyHours: [...dailyHours] as Settings['dailyHours'],
    vacationDays,
    roundingMinutes,
    theme,
    employmentType,
    federalState,
  };
}

function normalizeProject(value: unknown, index: number): Project {
  if (!isRecord(value)) throw new Error(`Projekt ${index + 1} ist beschädigt.`);
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 60) : '';
  if (!name) throw new Error(`Projekt ${index + 1} hat keinen Namen.`);
  const colorIds = PROJECT_COLORS.map((color) => color.id);
  const color = colorIds.includes(value.color as ProjectColorId) ? (value.color as ProjectColorId) : 'slate';
  // Ältere Backups können noch Kunde, Stundensatz oder Stundenbudget enthalten –
  // diese Felder werden bewusst ignoriert: Projekte bestehen nur aus Kategorie,
  // Notiz, Farbe und Status.
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `imported-project-${index}`,
    name,
    note: typeof value.note === 'string' ? value.note.trim().slice(0, 300) : '',
    color,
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

  const normalized: TimeEntry = {
    id: typeof value.id === 'string' && value.id ? value.id : `imported-entry-${index}`,
    type: value.type,
    start: start.toISOString(),
    end,
    projectId: value.type === 'work' ? projectId : null,
    note: typeof value.note === 'string' ? value.note.slice(0, 280) : '',
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : start.toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : start.toISOString(),
  };
  if (value.type === 'break' && typeof value.linkedWorkId === 'string' && value.linkedWorkId) {
    normalized.linkedWorkId = value.linkedWorkId;
  }
  return normalized;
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
    requestId: typeof value.requestId === 'string' && value.requestId ? value.requestId : null,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  };
}

const VACATION_STATUSES: VacationStatus[] = ['pending', 'approved', 'rejected', 'withdrawn'];
const DELIVERY_STATUSES: EmailDeliveryStatus[] = ['sent', 'failed', 'not_configured'];

function normalizeEmailStatus(value: unknown): EmailStatus | undefined {
  if (!isRecord(value)) return undefined;
  const result: EmailStatus = {};
  for (const key of ['submitted', 'approvalRequested', 'decision'] as const) {
    if (DELIVERY_STATUSES.includes(value[key] as EmailDeliveryStatus)) {
      result[key] = value[key] as EmailDeliveryStatus;
    }
  }
  return result;
}

function normalizeVacationRequest(value: unknown, index: number): VacationRequest {
  if (!isRecord(value)) throw new Error(`Urlaubsantrag ${index + 1} ist beschädigt.`);
  const status = VACATION_STATUSES.includes(value.status as VacationStatus)
    ? (value.status as VacationStatus)
    : 'pending';
  const startDate = typeof value.startDate === 'string' ? toDateKeySafe(value.startDate) : null;
  const endDate = typeof value.endDate === 'string' ? toDateKeySafe(value.endDate) : null;
  if (!startDate || !endDate || startDate > endDate) {
    throw new Error(`Urlaubsantrag ${index + 1} hat keinen gültigen Zeitraum.`);
  }
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `imported-vacation-${index}`,
    startDate,
    endDate,
    note: typeof value.note === 'string' ? value.note.slice(0, 280) : '',
    employeeName: typeof value.employeeName === 'string' ? value.employeeName.trim().slice(0, 80) : '',
    employeeEmail: typeof value.employeeEmail === 'string' ? value.employeeEmail.trim().slice(0, 254) : '',
    approverEmail: typeof value.approverEmail === 'string' ? value.approverEmail.trim().slice(0, 254) : '',
    workingDays:
      typeof value.workingDays === 'number' && Number.isFinite(value.workingDays)
        ? Math.max(1, Math.min(366, Math.round(value.workingDays)))
        : 1,
    status,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
    decidedAt: typeof value.decidedAt === 'string' ? value.decidedAt : null,
    rejectionReason: typeof value.rejectionReason === 'string' ? value.rejectionReason.slice(0, 280) : null,
    emailStatus: normalizeEmailStatus(value.emailStatus),
    approvalUrl: typeof value.approvalUrl === 'string' ? value.approvalUrl : undefined,
    manageToken: typeof value.manageToken === 'string' ? value.manageToken : undefined,
    ownerBound: value.ownerBound === true ? true : undefined,
    decidedByName: typeof value.decidedByName === 'string' ? value.decidedByName.slice(0, 80) : undefined,
  };
}

/**
 * Prüft und normalisiert ein importiertes Backup (oder den localStorage).
 * Ältere Backups ohne `trackingStartDate`, `vacationRequests` oder
 * E-Mail-Felder werden automatisch auf das aktuelle Schema gehoben.
 * Wirft bei ungültigen Dateien eine verständliche Fehlermeldung.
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
  const vacationRequests = Array.isArray(parsed.vacationRequests)
    ? parsed.vacationRequests.map(normalizeVacationRequest)
    : [];

  return {
    version: APP_VERSION,
    settings: normalizeSettings(parsed.settings),
    projects,
    entries,
    absences,
    vacationRequests,
    trackingStartDate: earliestEntryDate(entries),
    defaultCategoriesSeeded: parsed.defaultCategoriesSeeded === true,
  };
}

export function serializeBackup(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function downloadBackup(state: AppState): void {
  const date = toDateKey(new Date());
  downloadTextFile(`stempel-backup-${date}.json`, serializeBackup(state), 'application/json');
}
