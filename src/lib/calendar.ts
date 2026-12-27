import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import type { Absence, AbsenceType, VacationRequest } from '../types';
import { formatNumber } from './format';
import { toDateKey } from './time';

export const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

/** "2026-12" → { year: 2026, month: 12 }; ungültige Eingaben ergeben null. */
export function parseMonthKey(monthKey: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function monthKeyOfDateKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function monthKeyOfDate(date: Date): string {
  return toDateKey(date).slice(0, 7);
}

/** Verschiebt einen Monat um `delta` Monate – ohne Begrenzung nach oben oder unten. */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return monthKey;
  const total = parsed.year * 12 + (parsed.month - 1) + delta;
  const year = Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function monthLabel(monthKey: string): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return monthKey;
  return `${MONTH_NAMES[parsed.month - 1]} ${parsed.year}`;
}

export interface CalendarDay {
  dateKey: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

/**
 * Sechs-Wochen-Raster (42 Tage), Montag zuerst. Enthält die Randtage des
 * Vor- und Folgemonats, damit jede Woche vollständig ist.
 */
export function buildMonthGrid(monthKey: string, todayKeyValue: string): CalendarDay[] {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return [];
  const { year, month } = parsed;
  const first = new Date(year, month - 1, 1);
  const offset = (first.getDay() + 6) % 7; // Montag = 0
  const days: CalendarDay[] = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(year, month - 1, 1 - offset + index);
    const dateKey = toDateKey(date);
    const weekday = date.getDay();
    days.push({
      dateKey,
      day: date.getDate(),
      inMonth: date.getMonth() === month - 1 && date.getFullYear() === year,
      isToday: dateKey === todayKeyValue,
      isWeekend: weekday === 0 || weekday === 6,
    });
  }
  return days;
}

/** Genehmigte bzw. lokal erfasste Abwesenheiten, die den Tag abdecken (Urlaub zuerst). */
export function absencesOnDay(absences: Absence[], dateKey: string): Absence[] {
  const order: Record<AbsenceType, number> = { urlaub: 0, krank: 1, feiertag: 2, unbezahlt: 3, sonstiges: 4 };
  return absences
    .filter((absence) => absence.startDate <= dateKey && absence.endDate >= dateKey)
    .sort((a, b) => order[a.type] - order[b.type] || a.startDate.localeCompare(b.startDate));
}

/** Offene Urlaubsanträge („In Bearbeitung“), die den Tag abdecken. */
export function pendingRequestsOnDay(requests: VacationRequest[], dateKey: string): VacationRequest[] {
  return requests
    .filter((request) => request.status === 'pending' && request.startDate <= dateKey && request.endDate >= dateKey)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Kompakte Stundenangabe für Kalenderzellen, z. B. „6,5 Std.“ oder „12 Std.“. */
export function compactWorkHours(seconds: number): string {
  if (seconds <= 0) return '';
  const rounded = Math.round((seconds / 3600) * 10) / 10;
  const digits = Number.isInteger(rounded) ? 0 : 1;
  return `${formatNumber(rounded, digits)} Std.`;
}

/** Langes deutsches Datum, z. B. „Montag, 28. Dezember 2026“. */
export function formatDayLong(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return format(date, 'EEEE, d. MMMM yyyy', { locale: de });
}
