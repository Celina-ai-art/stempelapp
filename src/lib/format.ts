import { differenceInCalendarDays, format, parse } from 'date-fns';
import { de } from 'date-fns/locale';

const numberFormat = new Intl.NumberFormat('de-DE');
const currencyFormat = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function splitDuration(totalSeconds: number): { hours: number; minutes: number; seconds: number } {
  const safe = Math.max(0, Math.floor(Math.abs(totalSeconds)));
  return {
    hours: Math.floor(safe / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}

/** 7:42 Std. – kompakte Dauer für Kennzahlen und Listen. */
export function formatDuration(totalSeconds: number): string {
  const { hours, minutes } = splitDuration(totalSeconds);
  return `${hours}:${String(minutes).padStart(2, '0')} Std.`;
}

/** +0:42 Std. / −1:15 Std. – Saldo mit Vorzeichen. */
export function formatSignedDuration(totalSeconds: number): string {
  const rounded = Math.trunc(totalSeconds / 60) * 60;
  if (rounded === 0) return '+0:00 Std.';
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${formatDuration(rounded)}`;
}

/** 00:07:42 – großer Live-Timer. */
export function formatTimer(totalSeconds: number): string {
  const { hours, minutes, seconds } = splitDuration(totalSeconds);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** 7 Std. 42 Min. – ausgeschriebene Dauer. */
export function formatDurationWords(totalSeconds: number): string {
  const { hours, minutes } = splitDuration(totalSeconds);
  if (hours === 0) {
    if (minutes === 0 && totalSeconds > 0) return '< 1 Min.';
    return `${minutes} Min.`;
  }
  if (minutes === 0) return `${hours} Std.`;
  return `${hours} Std. ${minutes} Min.`;
}

/** Dezimalstunden mit deutschem Komma, z. B. 7,70. */
export function formatDecimalHours(totalSeconds: number, digits = 2): string {
  return (totalSeconds / 3600).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatCurrency(amount: number): string {
  return currencyFormat.format(Number.isFinite(amount) ? amount : 0);
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatHoursValue(hours: number): string {
  return numberFormat.format(hours);
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function dateKeyToDate(dateKey: string): Date {
  return parse(dateKey, 'yyyy-MM-dd', new Date());
}

/** Prüft ein Datum im Format YYYY-MM-DD und gibt es normalisiert zurück – oder null. */
export function toDateKeySafe(dateKey: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const date = dateKeyToDate(dateKey);
  if (Number.isNaN(date.getTime())) return null;
  return format(date, 'yyyy-MM-dd');
}

export function formatDateLong(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return format(date, 'EEEE, d. MMMM yyyy', { locale: de });
}

export function formatDateMedium(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return format(date, 'd. MMMM yyyy', { locale: de });
}

export function formatDateShort(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return format(date, 'd. MMM', { locale: de });
}

export function formatDateNumeric(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return format(date, 'dd.MM.yyyy');
}

export function formatWeekdayShort(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return format(date, 'EE', { locale: de });
}

export function formatWeekdayLong(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return format(date, 'EEEE', { locale: de });
}

export function formatMonthYear(input: Date | string): string {
  const date = typeof input === 'string' ? dateKeyToDate(input) : input;
  return capitalize(format(date, 'MMMM yyyy', { locale: de }));
}

export function formatDateTime(iso: string): string {
  return format(new Date(iso), 'dd.MM.yyyy, HH:mm', { locale: de });
}

export function formatClock(iso: string): string {
  return format(new Date(iso), 'HH:mm', { locale: de });
}

export function formatTimeRange(startIso: string, endIso: string | null): string {
  return `${formatClock(startIso)} – ${endIso ? formatClock(endIso) : 'läuft'}`;
}

export function formatRelativeDay(dateKey: string, reference: Date = new Date()): string {
  const diff = differenceInCalendarDays(dateKeyToDate(dateKey), new Date(reference.getFullYear(), reference.getMonth(), reference.getDate()));
  if (diff === 0) return 'Heute';
  if (diff === -1) return 'Gestern';
  if (diff === -2) return 'Vorgestern';
  if (diff === 1) return 'Morgen';
  return formatDateShort(dateKey);
}

export function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean)[0] ?? '';
}

export function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 5) return 'Gute Nacht';
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Hallo';
  return 'Guten Abend';
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

/** "7,5" oder "7.5" -> 7.5; leere Eingabe -> null. */
export function parseDecimalInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized === '') return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
