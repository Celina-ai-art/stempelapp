import {
  addDays,
  addMonths,
  addQuarters,
  addWeeks,
  addYears,
  eachDayOfInterval,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  getISOWeek,
  isAfter,
  isBefore,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  subDays,
} from 'date-fns';
import { de } from 'date-fns/locale';
import type {
  Absence,
  AbsenceType,
  AppState,
  Project,
  RoundingMinutes,
  Settings,
  TimeEntry,
} from '../types';
import { getCategoryCreditSeconds } from './categories';
import { getHolidayMapForYear, type StatutoryHoliday } from './holidays';
import { isCreditedAbsence } from './catalog';
import { capitalize, dateKeyToDate, formatDateNumeric, formatDateShort } from './format';
import { getProjectColor, type ProjectColor } from './palette';

export type StateSlice = Pick<
  AppState,
  'entries' | 'absences' | 'projects' | 'settings' | 'trackingStartDate'
>;
export type ProjectNameLookup = ReadonlyArray<Pick<Project, 'id' | 'name'>>;

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function startOfToday(now: Date = new Date()): Date {
  return startOfDay(now);
}

/** Erzeugt einen lokalen Zeitstempel aus Datum (YYYY-MM-DD) und Uhrzeit (HH:mm). */
export function combineDateAndTime(dateKey: string, time: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, hours ?? 0, minutes ?? 0, 0, 0);
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Index 0 = Montag … 6 = Sonntag. */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function dailyTargetSeconds(date: Date, settings: Settings): number {
  const hours = settings.dailyHours[weekdayIndex(date)] ?? 0;
  return Math.round(hours * 3600);
}

export function weeklyTargetSeconds(settings: Settings): number {
  return Math.round(settings.dailyHours.reduce((sum, hours) => sum + hours, 0) * 3600);
}

export function rawEntrySeconds(entry: TimeEntry, nowMs: number): number {
  const start = Date.parse(entry.start);
  const end = entry.end ? Date.parse(entry.end) : nowMs;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.floor((end - start) / 1000));
}

export function roundSeconds(seconds: number, roundingMinutes: RoundingMinutes): number {
  if (!roundingMinutes) return seconds;
  const step = roundingMinutes * 60;
  return Math.round(seconds / step) * step;
}

/**
 * Feste Zeitgutschrift für einen Arbeitszeit-Eintrag, dessen Kategorie eine
 * Sonderregel hat (Azubispot: 12 Stunden pro Eintrag) – sonst null.
 */
export function workEntryCreditSeconds(
  work: Pick<TimeEntry, 'type' | 'projectId'>,
  projects: ProjectNameLookup = [],
): number | null {
  if (work.type !== 'work' || !work.projectId) return null;
  const project = projects.find((item) => item.id === work.projectId);
  return project ? getCategoryCreditSeconds(project.name) : null;
}

/**
 * Dauer eines Eintrags in Sekunden. Abgeschlossene Arbeitsblöcke werden – falls
 * in den Einstellungen gewünscht – auf die nächste Rundungsstufe gerundet.
 * Pausen und laufende Einträge bleiben sekundengenau. Azubispot-Einträge
 * zählen immer 12 Stunden.
 */
export function entrySeconds(
  entry: TimeEntry,
  nowMs: number,
  roundingMinutes: RoundingMinutes = 0,
  projects: ProjectNameLookup = [],
): number {
  const credit = workEntryCreditSeconds(entry, projects);
  if (credit !== null) return credit;
  const raw = rawEntrySeconds(entry, nowMs);
  if (entry.type === 'work' && entry.end !== null) {
    return roundSeconds(raw, roundingMinutes);
  }
  return raw;
}

/**
 * Summiert abgeschlossene Pausen, die in derselben Maske erfasst wurden und
 * vollständig innerhalb eines Arbeitsblocks liegen. Solche Pausen werden von
 * der Brutto-Arbeitszeit abgezogen, damit sie nicht doppelt zählen.
 */
export function linkedBreakSecondsForWork(
  work: Pick<TimeEntry, 'id' | 'type' | 'start' | 'end'>,
  entries: TimeEntry[],
): number {
  if (work.type !== 'work' || !work.end) return 0;
  const workStart = Date.parse(work.start);
  const workEnd = Date.parse(work.end);
  if (!Number.isFinite(workStart) || !Number.isFinite(workEnd)) return 0;
  let total = 0;
  for (const entry of entries) {
    if (entry.type !== 'break' || entry.linkedWorkId !== work.id || !entry.end) continue;
    const start = Date.parse(entry.start);
    const end = Date.parse(entry.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (start >= workStart && end <= workEnd) {
      total += Math.max(0, Math.floor((end - start) / 1000));
    }
  }
  return total;
}

/**
 * Netto-Arbeitszeit eines Arbeitsblocks: Dauer abzüglich verknüpfter Pausen,
 * optional auf die eingestellte Rundungsstufe gerundet. Laufende Blöcke und
 * Pausen bleiben sekundengenau. Einträge der Kategorie Azubispot zählen
 * automatisch 12 Stunden – unabhängig von der gestempelten Dauer.
 */
export function workEntrySeconds(
  work: TimeEntry,
  entries: TimeEntry[],
  nowMs: number = Date.now(),
  roundingMinutes: RoundingMinutes = 0,
  projects: ProjectNameLookup = [],
): number {
  const credit = workEntryCreditSeconds(work, projects);
  if (credit !== null) return credit;
  return actualWorkEntrySeconds(work, entries, nowMs, roundingMinutes);
}

/**
 * Tatsächlich gestempelte Netto-Arbeitszeit eines Arbeitsblocks – ohne
 * Sonderregeln wie die Azubispot-Gutschrift. Wird für die Prüfung gesetzlicher
 * Arbeitszeit- und Pausenregeln benötigt.
 */
export function actualWorkEntrySeconds(
  work: TimeEntry,
  entries: TimeEntry[],
  nowMs: number = Date.now(),
  roundingMinutes: RoundingMinutes = 0,
): number {
  const net = Math.max(0, rawEntrySeconds(work, nowMs) - linkedBreakSecondsForWork(work, entries));
  if (work.type === 'work' && work.end !== null) {
    return roundSeconds(net, roundingMinutes);
  }
  return net;
}

export function getActiveEntry(entries: TimeEntry[]): TimeEntry | null {
  return entries.find((entry) => entry.end === null) ?? null;
}

export function findAbsenceForDate(absences: Absence[], dateKey: string): Absence | null {
  return absences.find((absence) => absence.startDate <= dateKey && absence.endDate >= dateKey) ?? null;
}

export function workingDaysBetween(startKey: string, endKey: string, settings: Settings): number {
  if (startKey > endKey) return 0;
  const start = dateKeyToDate(startKey);
  const end = dateKeyToDate(endKey);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  let count = 0;
  let cursor = start;
  let guard = 0;
  while (!isAfter(cursor, end) && guard < 10000) {
    if ((settings.dailyHours[weekdayIndex(cursor)] ?? 0) > 0) count += 1;
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return count;
}

export interface DayStats {
  statutoryHoliday?: StatutoryHoliday | null;
  dateKey: string;
  date: Date;
  workSeconds: number;
  breakSeconds: number;
  targetSeconds: number;
  creditSeconds: number;
  saldoSeconds: number;
  absenceType: AbsenceType | null;
  absence: Absence | null;
  workEntries: TimeEntry[];
  breakEntries: TimeEntry[];
  activeEntry: TimeEntry | null;
}

export const VACATION_DAILY_CREDIT_SECONDS = 8 * 60 * 60;

export function getDayStats(dateKey: string, state: StateSlice, nowMs: number = Date.now()): DayStats {
  const date = dateKeyToDate(dateKey);
  const dayEntries = state.entries.filter((entry) => toDateKey(new Date(entry.start)) === dateKey);
  const workEntries = dayEntries
    .filter((entry) => entry.type === 'work')
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const breakEntries = dayEntries
    .filter((entry) => entry.type === 'break')
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  const rounding = state.settings.roundingMinutes;
  const workSeconds = workEntries.reduce(
    (sum, entry) => sum + workEntrySeconds(entry, state.entries, nowMs, rounding, state.projects),
    0,
  );
  const breakSeconds = breakEntries.reduce((sum, entry) => sum + rawEntrySeconds(entry, nowMs), 0);

  // Vor dem ersten erfassten Eintrag (oder ohne jegliche Erfassung) werden
  // keine Soll-Stunden berechnet. So startet ein zurückgesetzter Zustand
  // immer bei null statt mit rückwirkenden Minusstunden.
  const dailyTarget = dailyTargetSeconds(date, state.settings);
  const beforeTrackingStart = !state.trackingStartDate || dateKey < state.trackingStartDate;
  let targetSeconds = beforeTrackingStart ? 0 : dailyTarget;
  let creditSeconds = 0;
  const absence = findAbsenceForDate(state.absences, dateKey);

  // Gesetzlicher Feiertag am Datum: bundesweit immer; Landesfeiertage nur für das
  // eingestellte Bundesland (settings.federalState) und flächendeckend dort.
  const federalState = state.settings.federalState ?? 'ALL';
  const dayHolidays = getHolidayMapForYear(date.getFullYear()).get(dateKey) ?? [];
  const applicableHoliday =
    dayHolidays.find(
      (h) => !h.alwaysSunday && (h.national || (federalState !== 'ALL' && h.states.includes(federalState))),
    ) ?? null;

  if (absence?.type === 'urlaub' && dailyTarget > 0) {
    // Genehmigter/eingetragener Urlaub: 8 Stunden pro Arbeitstag.
    creditSeconds = VACATION_DAILY_CREDIT_SECONDS;
    targetSeconds = dailyTarget;
  } else if (absence?.type === 'feiertag' && dailyTarget > 0) {
    // Eingetragene Feiertag-Abwesenheit: ebenfalls 8 Stunden pro Arbeitstag.
    creditSeconds = VACATION_DAILY_CREDIT_SECONDS;
    targetSeconds = dailyTarget;
  } else if (absence) {
    if (!beforeTrackingStart) {
      if (isCreditedAbsence(absence.type)) {
        creditSeconds = targetSeconds;
      } else {
        targetSeconds = 0;
      }
    }
  } else if (applicableHoliday && dailyTarget > 0) {
    // Gesetzlicher Feiertag ohne eigene Abwesenheits-Datei: automatisch 8 Std./Tag.
    creditSeconds = VACATION_DAILY_CREDIT_SECONDS;
    targetSeconds = dailyTarget;
  }

  return {
    dateKey,
    date,
    workSeconds,
    breakSeconds,
    targetSeconds,
    creditSeconds,
    saldoSeconds: workSeconds + creditSeconds - targetSeconds,
    absenceType: absence?.type ?? null,
    absence,
    statutoryHoliday: absence ? null : applicableHoliday,
    workEntries,
    breakEntries,
    activeEntry: dayEntries.find((entry) => entry.end === null) ?? null,
  };
}

export interface RangeStats {
  startKey: string;
  endKey: string;
  effectiveEndKey: string;
  workSeconds: number;
  breakSeconds: number;
  targetSeconds: number;
  creditSeconds: number;
  saldoSeconds: number;
  days: DayStats[];
}

export function getRangeStats(
  startKey: string,
  endKey: string,
  state: StateSlice,
  nowMs: number = Date.now(),
  clipToToday = true,
): RangeStats {
  const today = toDateKey(new Date(nowMs));
  const effectiveEndKey = clipToToday && endKey > today ? today : endKey;
  const empty: RangeStats = {
    startKey,
    endKey,
    effectiveEndKey,
    workSeconds: 0,
    breakSeconds: 0,
    targetSeconds: 0,
    creditSeconds: 0,
    saldoSeconds: 0,
    days: [],
  };
  // Ganz ohne Erfassung und ohne Urlaub gibt es keine Tagesreihe (leerer Start).
  if (!state.trackingStartDate && !state.absences.some((item) => item.type === 'urlaub')) return empty;

  // Tage vor dem ersten Stempel-Eintrag haben in getDayStats 0 Std. Soll (kein Minus);
  // genehmigter Urlaub wird trotzdem mit seinen 8 Std./Tag angerechnet.
  const effectiveStartKey = state.trackingStartDate && startKey < state.trackingStartDate ? state.trackingStartDate : startKey;
  if (effectiveStartKey > effectiveEndKey) return { ...empty, days: [] };

  const days = eachDayOfInterval({
    start: dateKeyToDate(effectiveStartKey),
    end: dateKeyToDate(effectiveEndKey),
  }).map((day) => getDayStats(toDateKey(day), state, nowMs));

  return days.reduce<RangeStats>(
    (acc, day) => ({
      ...acc,
      workSeconds: acc.workSeconds + day.workSeconds,
      breakSeconds: acc.breakSeconds + day.breakSeconds,
      targetSeconds: acc.targetSeconds + day.targetSeconds,
      creditSeconds: acc.creditSeconds + day.creditSeconds,
      saldoSeconds: acc.saldoSeconds + day.saldoSeconds,
    }),
    { ...empty, days },
  );
}

export type PeriodKind = 'week' | 'month' | 'quarter' | 'year';

export interface Period {
  kind: PeriodKind;
  anchor: Date;
  start: Date;
  end: Date;
  startKey: string;
  endKey: string;
  label: string;
  subLabel: string;
}

export function formatDateRange(start: Date, end: Date): string {
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  const sameDay = sameMonth && start.getDate() === end.getDate();

  if (sameDay) return format(start, 'd. MMM yyyy', { locale: de });
  if (sameMonth) {
    return `${format(start, 'd.', { locale: de })}–${format(end, 'd. MMM yyyy', { locale: de })}`;
  }
  if (sameYear) {
    return `${format(start, 'd. MMM', { locale: de })} – ${format(end, 'd. MMM yyyy', { locale: de })}`;
  }
  return `${format(start, 'd. MMM yyyy', { locale: de })} – ${format(end, 'd. MMM yyyy', { locale: de })}`;
}

export function getPeriod(kind: PeriodKind, anchorInput: Date): Period {
  const anchor = startOfDay(anchorInput);
  let start: Date;
  let end: Date;
  let label: string;

  switch (kind) {
    case 'week': {
      start = startOfWeek(anchor, { weekStartsOn: 1 });
      end = endOfWeek(anchor, { weekStartsOn: 1 });
      label = `KW ${getISOWeek(start)} · ${formatDateRange(start, end)}`;
      break;
    }
    case 'month': {
      start = startOfMonth(anchor);
      end = endOfMonth(anchor);
      label = capitalize(format(anchor, 'MMMM yyyy', { locale: de }));
      break;
    }
    case 'quarter': {
      start = startOfQuarter(anchor);
      end = endOfQuarter(anchor);
      label = `Q${Math.floor(anchor.getMonth() / 3) + 1} ${anchor.getFullYear()}`;
      break;
    }
    case 'year': {
      start = startOfYear(anchor);
      end = endOfYear(anchor);
      label = String(anchor.getFullYear());
      break;
    }
  }

  return {
    kind,
    anchor,
    start,
    end,
    startKey: toDateKey(start),
    endKey: toDateKey(end),
    label,
    subLabel: formatDateRange(start, end),
  };
}

export function shiftPeriod(kind: PeriodKind, anchor: Date, amount: number): Date {
  switch (kind) {
    case 'week':
      return addWeeks(anchor, amount);
    case 'month':
      return addMonths(anchor, amount);
    case 'quarter':
      return addQuarters(anchor, amount);
    case 'year':
      return addYears(anchor, amount);
  }
}

export function canShiftPeriodForward(kind: PeriodKind, anchor: Date, now: Date = new Date()): boolean {
  const next = getPeriod(kind, shiftPeriod(kind, anchor, 1));
  return !isAfter(startOfDay(next.start), startOfDay(now));
}

export interface ReportBucket {
  key: string;
  label: string;
  subLabel: string;
  fullLabel: string;
  workSeconds: number;
  breakSeconds: number;
  targetSeconds: number;
  creditSeconds: number;
  saldoSeconds: number;
  isCurrent: boolean;
  absenceType: AbsenceType | null;
  /** Arbeitstage laut Wochenplan – hilfreich für die Skalierung. */
  isWorkingDay: boolean;
}

export function getPeriodBuckets(period: Period, state: StateSlice, nowMs: number = Date.now()): ReportBucket[] {
  const today = toDateKey(new Date(nowMs));
  const effectiveEndKey = period.endKey > today ? today : period.endKey;
  if (period.startKey > effectiveEndKey) return [];

  const effectiveEndDate = dateKeyToDate(effectiveEndKey);
  const todayDateKey = today;
  const buckets: ReportBucket[] = [];

  if (period.kind === 'week' || period.kind === 'month') {
    const days = eachDayOfInterval({ start: period.start, end: effectiveEndDate });
    for (const day of days) {
      const key = toDateKey(day);
      const stats = getDayStats(key, state, nowMs);
      buckets.push({
        key,
        label: period.kind === 'week' ? format(day, 'EE', { locale: de }) : format(day, 'd', { locale: de }),
        subLabel: period.kind === 'week' ? format(day, 'd.', { locale: de }) : format(day, 'EE', { locale: de }),
        fullLabel: format(day, 'EEEE, d. MMMM yyyy', { locale: de }),
        workSeconds: stats.workSeconds,
        breakSeconds: stats.breakSeconds,
        targetSeconds: stats.targetSeconds,
        creditSeconds: stats.creditSeconds,
        saldoSeconds: stats.saldoSeconds,
        isCurrent: key === todayDateKey,
        absenceType: stats.absenceType,
        isWorkingDay: stats.targetSeconds > 0,
      });
    }
    return buckets;
  }

  if (period.kind === 'quarter') {
    let weekStart = startOfWeek(period.start, { weekStartsOn: 1 });
    let guard = 0;
    while (!isAfter(weekStart, effectiveEndDate) && guard < 30) {
      const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
      const bucketStart = isBefore(weekStart, period.start) ? period.start : weekStart;
      const bucketEnd = isBefore(effectiveEndDate, weekEnd) ? effectiveEndDate : weekEnd;
      const startKey = toDateKey(bucketStart);
      const endKey = toDateKey(bucketEnd);
      const stats = getRangeStats(startKey, endKey, state, nowMs, false);
      buckets.push({
        key: startKey,
        label: `KW ${getISOWeek(weekStart)}`,
        subLabel: formatDateRange(bucketStart, bucketEnd),
        fullLabel: `KW ${getISOWeek(weekStart)} · ${formatDateRange(bucketStart, bucketEnd)}`,
        workSeconds: stats.workSeconds,
        breakSeconds: stats.breakSeconds,
        targetSeconds: stats.targetSeconds,
        creditSeconds: stats.creditSeconds,
        saldoSeconds: stats.saldoSeconds,
        isCurrent: todayDateKey >= startKey && todayDateKey <= endKey,
        absenceType: null,
        isWorkingDay: stats.targetSeconds > 0,
      });
      weekStart = addWeeks(weekStart, 1);
      guard += 1;
    }
    return buckets;
  }

  // Jahr -> Monatsbuckets
  let monthStart = startOfMonth(period.start);
  let guard = 0;
  while (!isAfter(monthStart, effectiveEndDate) && guard < 12) {
    const monthEnd = endOfMonth(monthStart);
    const bucketStart = isBefore(monthStart, period.start) ? period.start : monthStart;
    const bucketEnd = isBefore(effectiveEndDate, monthEnd) ? effectiveEndDate : monthEnd;
    const startKey = toDateKey(bucketStart);
    const endKey = toDateKey(bucketEnd);
    const stats = getRangeStats(startKey, endKey, state, nowMs, false);
    buckets.push({
      key: startKey,
      label: capitalize(format(monthStart, 'MMM', { locale: de })),
      subLabel: format(monthStart, 'MMMM', { locale: de }),
      fullLabel: capitalize(format(monthStart, 'MMMM yyyy', { locale: de })),
      workSeconds: stats.workSeconds,
      breakSeconds: stats.breakSeconds,
      targetSeconds: stats.targetSeconds,
      creditSeconds: stats.creditSeconds,
      saldoSeconds: stats.saldoSeconds,
      isCurrent: todayDateKey >= startKey && todayDateKey <= endKey,
      absenceType: null,
      isWorkingDay: stats.targetSeconds > 0,
    });
    monthStart = addMonths(monthStart, 1);
    guard += 1;
  }
  return buckets;
}

export interface ProjectTotals {
  totalSeconds: number;
  monthSeconds: number;
  weekSeconds: number;
  entryCount: number;
}

export function getProjectTotals(state: Pick<AppState, 'entries' | 'projects' | 'settings'>, nowMs: number = Date.now()): Record<string, ProjectTotals> {
  const now = new Date(nowMs);
  const today = toDateKey(now);
  const monthStart = toDateKey(startOfMonth(now));
  const weekStart = toDateKey(startOfWeek(now, { weekStartsOn: 1 }));
  const rounding = state.settings.roundingMinutes;
  const projectIds = new Set(state.projects.map((project) => project.id));
  const totals: Record<string, ProjectTotals> = {};

  for (const entry of state.entries) {
    if (entry.type !== 'work' || !entry.projectId) continue;
    if (!projectIds.has(entry.projectId)) continue;
    const seconds = workEntrySeconds(entry, state.entries, nowMs, rounding, state.projects);
    const key = toDateKey(new Date(entry.start));
    const current = (totals[entry.projectId] ??= {
      totalSeconds: 0,
      monthSeconds: 0,
      weekSeconds: 0,
      entryCount: 0,
    });
    current.totalSeconds += seconds;
    current.entryCount += 1;
    if (key >= monthStart && key <= today) {
      current.monthSeconds += seconds;
    }
    if (key >= weekStart && key <= today) {
      current.weekSeconds += seconds;
    }
  }
  return totals;
}

export interface ProjectBreakdownRow {
  projectId: string | null;
  name: string;
  note: string;
  color: ProjectColor;
  seconds: number;
  share: number;
}

export interface ProjectBreakdown {
  rows: ProjectBreakdownRow[];
  totalSeconds: number;
}

export function getProjectBreakdown(
  range: RangeStats,
  state: Pick<AppState, 'entries' | 'projects' | 'settings'>,
  nowMs: number = Date.now(),
): ProjectBreakdown {
  const rounding = state.settings.roundingMinutes;
  const secondsByProject = new Map<string, number>();
  for (const day of range.days) {
    for (const entry of day.workEntries) {
      const key = entry.projectId ?? '__none__';
      const seconds = workEntrySeconds(entry, state.entries, nowMs, rounding, state.projects);
      secondsByProject.set(key, (secondsByProject.get(key) ?? 0) + seconds);
    }
  }

  const totalSeconds = Array.from(secondsByProject.values()).reduce((sum, value) => sum + value, 0);
  const projectMap = new Map<string, Project>(state.projects.map((project) => [project.id, project]));
  const rows: ProjectBreakdownRow[] = [];

  for (const [key, seconds] of secondsByProject) {
    if (seconds <= 0) continue;
    const project = key === '__none__' ? undefined : projectMap.get(key);
    if (!project) {
      rows.push({
        projectId: null,
        name: 'Ohne Projekt',
        note: '',
        color: getProjectColor('slate'),
        seconds,
        share: totalSeconds > 0 ? seconds / totalSeconds : 0,
      });
      continue;
    }
    rows.push({
      projectId: project.id,
      name: project.name,
      note: project.note,
      color: getProjectColor(project.color),
      seconds,
      share: totalSeconds > 0 ? seconds / totalSeconds : 0,
    });
  }

  rows.sort((a, b) => b.seconds - a.seconds);
  return {
    rows,
    totalSeconds,
  };
}

/** Frühester Tag mit einem Eintrag – oder null, wenn noch keine Zeiten erfasst sind. */
export function earliestEntryDate(entries: TimeEntry[]): string | null {
  let earliest: string | null = null;
  for (const entry of entries) {
    const start = new Date(entry.start);
    if (Number.isNaN(start.getTime())) continue;
    const key = toDateKey(start);
    if (earliest === null || key < earliest) earliest = key;
  }
  return earliest;
}

export function sortEntriesDesc(entries: TimeEntry[]): TimeEntry[] {
  return [...entries].sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
}

export function groupEntriesByDate(entries: TimeEntry[]): Array<{ dateKey: string; entries: TimeEntry[] }> {
  const groups = new Map<string, TimeEntry[]>();
  for (const entry of sortEntriesDesc(entries)) {
    const key = toDateKey(new Date(entry.start));
    const list = groups.get(key);
    if (list) list.push(entry);
    else groups.set(key, [entry]);
  }
  return Array.from(groups.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([dateKey, list]) => ({ dateKey, entries: list }));
}

export function formatEntryLabel(entry: TimeEntry): string {
  const dateKey = toDateKey(new Date(entry.start));
  const start = format(new Date(entry.start), 'HH:mm');
  const end = entry.end ? format(new Date(entry.end), 'HH:mm') : 'läuft';
  return `${formatDateShort(dateKey)} ${start}–${end}`;
}

export function entriesOverlappingAbsence(absences: Absence[], startKey: string, endKey: string): Absence[] {
  return absences.filter((absence) => absence.startDate <= endKey && absence.endDate >= startKey);
}

export function clampRangeToPeriod(startKey: string, endKey: string, fromKey: string, toKey: string): { startKey: string; endKey: string } {
  return {
    startKey: startKey < fromKey ? fromKey : startKey,
    endKey: endKey > toKey ? toKey : endKey,
  };
}

export function currentMonthKey(now: Date): string {
  return format(now, 'yyyy-MM');
}

export function previousDayKey(dateKey: string): string {
  return toDateKey(subDays(dateKeyToDate(dateKey), 1));
}

export function formatReportStamp(now: Date): string {
  return `${formatDateNumeric(now)}, ${format(now, 'HH:mm')} Uhr`;
}
