import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import type { Absence, AbsenceType, AppState, Project, Settings, TimeEntry, VacationRequest } from '../types';
import { ABSENCE_LABELS } from './catalog';
import { clampRangeToPeriod, getRangeStats, workingDaysBetween, workEntrySeconds } from './time';

type PersonalState = Pick<AppState, 'absences' | 'vacationRequests' | 'settings' | 'entries' | 'projects' | 'trackingStartDate'>;

/** Zählt Arbeitstage einer Abwesenheitsart innerhalb eines Kalenderjahres. */
export function countDaysInYear(
  absences: Absence[],
  type: AbsenceType | AbsenceType[],
  year: number,
  settings: Settings,
): number {
  const types = Array.isArray(type) ? type : [type];
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  return absences
    .filter(
      (absence) =>
        types.includes(absence.type) && absence.startDate <= yearEnd && absence.endDate >= yearStart,
    )
    .reduce((sum, absence) => {
      const clipped = clampRangeToPeriod(absence.startDate, absence.endDate, yearStart, yearEnd);
      return sum + workingDaysBetween(clipped.startKey, clipped.endKey, settings);
    }, 0);
}

export interface VacationSummary {
  year: number;
  entitlement: number;
  used: number;
  planned: number;
  open: number;
  progress: number;
}

/**
 * Persönliche Urlaubsübersicht: genehmigte Urlaubstage, offene Anträge und
 * verbleibender Anspruch. Es zählen nur Arbeitstage laut Wochenplan.
 */
export function getVacationSummary(
  state: Pick<AppState, 'absences' | 'vacationRequests' | 'settings'>,
  year: number,
): VacationSummary {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const entitlement = state.settings.vacationDays;
  const used = countDaysInYear(state.absences, 'urlaub', year, state.settings);
  const planned = state.vacationRequests
    .filter(
      (request) =>
        request.status === 'pending' && request.startDate <= yearEnd && request.endDate >= yearStart,
    )
    .reduce((sum, request) => {
      const clipped = clampRangeToPeriod(request.startDate, request.endDate, yearStart, yearEnd);
      return sum + workingDaysBetween(clipped.startKey, clipped.endKey, state.settings);
    }, 0);
  const open = Math.max(0, entitlement - used - planned);
  const reserved = used + planned;
  const progress = entitlement > 0 ? Math.min(100, Math.round((reserved / entitlement) * 100)) : 0;
  return { year, entitlement, used, planned, open, progress };
}

export interface PersonalStats {
  workSeconds: number;
  targetSeconds: number;
  saldoSeconds: number;
  vacationDays: number;
  sickDays: number;
  topProject: { id: string | null; name: string; seconds: number } | null;
}

/** Kennzahlen des Kalenderjahres (bis heute) für „Meine Statistik“. */
export function getPersonalStats(
  state: PersonalState,
  year: number,
  nowMs: number = Date.now(),
): PersonalStats {
  const range = getRangeStats(`${year}-01-01`, `${year}-12-31`, state, nowMs, true);
  const rounding = state.settings.roundingMinutes;
  const projectById = new Map<string, Project>(state.projects.map((project) => [project.id, project]));
  const secondsByProject = new Map<string, number>();
  let topProject: PersonalStats['topProject'] = null;

  for (const day of range.days) {
    for (const entry of day.workEntries) {
      const seconds = workEntrySeconds(entry, state.entries, nowMs, rounding, state.projects);
      if (seconds <= 0) continue;
      const key = entry.projectId ?? '__none__';
      const total = (secondsByProject.get(key) ?? 0) + seconds;
      secondsByProject.set(key, total);
      if (!topProject || total > topProject.seconds) {
        topProject = {
          id: entry.projectId,
          name: entry.projectId ? projectById.get(entry.projectId)?.name ?? 'Projekt' : 'Ohne Projekt',
          seconds: total,
        };
      }
    }
  }

  return {
    workSeconds: range.workSeconds,
    targetSeconds: range.targetSeconds,
    saldoSeconds: range.saldoSeconds,
    vacationDays: countDaysInYear(state.absences, 'urlaub', year, state.settings),
    sickDays: countDaysInYear(state.absences, 'krank', year, state.settings),
    topProject,
  };
}

export type ActivityKind = 'work' | 'break' | 'project' | 'absence' | 'vacation' | 'message';

export interface ActivityEvent {
  id: string;
  at: string;
  kind: ActivityKind;
  title: string;
  detail: string;
}

function formatDayRange(startKey: string, endKey: string): string {
  const start = new Date(`${startKey}T00:00:00`);
  const end = new Date(`${endKey}T00:00:00`);
  const startText = format(start, 'dd.MM.yyyy', { locale: de });
  if (startKey === endKey) return startText;
  return `${startText} – ${format(end, 'dd.MM.yyyy', { locale: de })}`;
}

function entryLabel(entry: TimeEntry, projectById: Map<string, Project>): string {
  const day = format(new Date(entry.start), 'dd.MM.yyyy', { locale: de });
  if (entry.type === 'break') return `${day} · Pause`;
  const project = entry.projectId ? projectById.get(entry.projectId) : null;
  return `${day} · ${project?.name ?? 'Ohne Projekt'}`;
}

function absenceTitle(absence: Absence): string {
  switch (absence.type) {
    case 'urlaub':
      return 'Urlaub eingetragen';
    case 'krank':
      return 'Krankmeldung eingetragen';
    case 'feiertag':
      return 'Feiertag eingetragen';
    case 'unbezahlt':
      return 'Unbezahlte Abwesenheit eingetragen';
    case 'sonstiges':
      return 'Abwesenheit eingetragen';
  }
}

function vacationStatusEvent(request: VacationRequest): ActivityEvent | null {
  if (request.status === 'pending') return null;
  const at = request.decidedAt ?? request.updatedAt;
  const range = formatDayRange(request.startDate, request.endDate);
  const title =
    request.status === 'approved'
      ? 'Urlaubsantrag genehmigt'
      : request.status === 'rejected'
        ? 'Urlaubsantrag abgelehnt'
        : 'Urlaubsantrag zurückgezogen';
  return {
    id: `vacation-${request.id}-${request.status}`,
    at,
    kind: 'vacation',
    title,
    detail: `${range} · ${request.workingDays} ${request.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`,
  };
}

/**
 * Erstellt ein chronologisches Protokoll aus den vorhandenen lokalen Daten:
 * Projekte, Zeit- und Pauseeinträge, Abwesenheiten und Urlaubsanträge.
 * Nachrichten werden in „Mein Bereich“ aus der Server-Übersicht ergänzt.
 */
export function buildActivityLog(state: PersonalState): ActivityEvent[] {
  const projectById = new Map<string, Project>(state.projects.map((project) => [project.id, project]));
  const events: ActivityEvent[] = [];
  const isEdited = (createdAt: string, updatedAt: string) =>
    Date.parse(updatedAt) - Date.parse(createdAt) > 1000;

  for (const project of state.projects) {
    events.push({
      id: `project-${project.id}`,
      at: project.createdAt,
      kind: 'project',
      title: 'Projekt angelegt',
      detail: project.name,
    });
  }

  for (const entry of state.entries) {
    const label = entryLabel(entry, projectById);
    events.push({
      id: `entry-${entry.id}-created`,
      at: entry.createdAt,
      kind: entry.type,
      title: entry.type === 'work' ? 'Arbeitszeit erfasst' : 'Pause erfasst',
      detail: label,
    });
    if (isEdited(entry.createdAt, entry.updatedAt)) {
      events.push({
        id: `entry-${entry.id}-updated`,
        at: entry.updatedAt,
        kind: entry.type,
        title: 'Eintrag bearbeitet',
        detail: label,
      });
    }
  }

  for (const absence of state.absences) {
    const range = formatDayRange(absence.startDate, absence.endDate);
    events.push({
      id: `absence-${absence.id}-created`,
      at: absence.createdAt,
      kind: 'absence',
      title: absenceTitle(absence),
      detail: `${range}${absence.note ? ` · ${absence.note}` : ''}`,
    });
    if (isEdited(absence.createdAt, absence.updatedAt)) {
      events.push({
        id: `absence-${absence.id}-updated`,
        at: absence.updatedAt,
        kind: 'absence',
        title: `${ABSENCE_LABELS[absence.type]}-Eintrag bearbeitet`,
        detail: range,
      });
    }
  }

  for (const request of state.vacationRequests) {
    const range = formatDayRange(request.startDate, request.endDate);
    events.push({
      id: `vacation-${request.id}-created`,
      at: request.createdAt,
      kind: 'vacation',
      title: 'Urlaubsantrag eingereicht',
      detail: `${range} · ${request.workingDays} ${request.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`,
    });
    const statusEvent = vacationStatusEvent(request);
    if (statusEvent) events.push(statusEvent);
  }

  return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
