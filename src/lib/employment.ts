import type { AppState, EmploymentType, Settings } from '../types';
import { formatDurationWords, formatNumber } from './format';
import { actualWorkEntrySeconds, toDateKey } from './time';

export const EMPLOYMENT_TYPES: EmploymentType[] = ['vollzeit', 'student'];

/** Vorgabe für beide Mitarbeiter-Typen: 40 Stunden pro Woche, Mo–Fr je 8 Stunden. */
export const WEEKLY_HOURS_TARGET = 40;
export const PRESET_DAILY_HOURS: Settings['dailyHours'] = [8, 8, 8, 8, 8, 0, 0];

/** Gesetzliche Regeln (Arbeitszeitgesetz / Bundesurlaubsgesetz, 5-Tage-Woche). */
export const MAX_DAILY_SECONDS = 8 * 3600;
export const MAX_EXTENDED_DAILY_SECONDS = 10 * 3600;
export const PAUSE_REQUIRED_AFTER_SECONDS = 6 * 3600;
export const PAUSE_EXTENDED_AFTER_SECONDS = 9 * 3600;
export const PAUSE_MIN_SECONDS = 30 * 60;
export const PAUSE_EXTENDED_MIN_SECONDS = 45 * 60;
export const STATUTORY_MIN_VACATION_DAYS = 20;
export const DEFAULT_VACATION_DAYS = 25;
export const MAX_VACATION_DAYS = 365;
export const MAX_WEEKLY_HOURS = 60;
export const DEFAULT_DAILY_HOURS: Settings['dailyHours'] = [...PRESET_DAILY_HOURS] as Settings['dailyHours'];

/** Normalisiert Soll-Stunden pro Wochentag aus Kontodaten (7 Werte, 0–24, max. 2 Nachkommastellen). */
export function normalizeDailyHours(
  value: unknown,
  fallback: Settings['dailyHours'] = DEFAULT_DAILY_HOURS,
): Settings['dailyHours'] {
  if (!Array.isArray(value) || value.length !== 7) return [...fallback] as Settings['dailyHours'];
  return value.map((entry) => {
    const numeric =
      typeof entry === 'number' ? entry : typeof entry === 'string' && entry.trim() !== '' ? Number(entry) : NaN;
    if (!Number.isFinite(numeric)) return 0;
    return Math.round(Math.min(24, Math.max(0, numeric)) * 100) / 100;
  }) as Settings['dailyHours'];
}

export function sameDailyHours(a: Settings['dailyHours'], b: Settings['dailyHours']): boolean {
  return a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 1e-9);
}

/** Kompakte Wochenstunden-Anzeige, z. B. „40“ oder „27,5“. */
export function formatWeeklyHours(dailyHours: unknown): string {
  const total = normalizeDailyHours(dailyHours).reduce((sum, hours) => sum + hours, 0);
  const rounded = Math.round(total * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',');
}

/** Normalisiert den Urlaubsanspruch aus Kontodaten oder Eingaben (0–365, halbe Tage). */
export function normalizeVacationEntitlement(value: unknown, fallback = DEFAULT_VACATION_DAYS): number {
  const numeric =
    typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return fallback;
  const clamped = Math.min(MAX_VACATION_DAYS, Math.max(0, numeric));
  return Math.round(clamped * 2) / 2;
}

/** Kompakte Anzeige des Urlaubsanspruchs, z. B. „28“ oder „27,5“. */
export function formatVacationEntitlement(days: unknown): string {
  const value = normalizeVacationEntitlement(days);
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',');
}

export interface EmploymentRule {
  type: EmploymentType;
  label: string;
  shortLabel: string;
  summary: string;
  weeklyHours: number;
  presetDailyHours: Settings['dailyHours'];
  maxDailySeconds: number | null;
  maxExtendedDailySeconds: number | null;
  minVacationDays: number | null;
  hasStatutoryRules: boolean;
}

export const EMPLOYMENT_RULES: Record<EmploymentType, EmploymentRule> = {
  vollzeit: {
    type: 'vollzeit',
    label: 'Vollzeit-Mitarbeiter:in',
    shortLabel: 'Vollzeit',
    summary: 'Gesetzliche Regeln: 40 Std./Woche, max. 8 Std./Tag, Pausen und Mindesturlaub.',
    weeklyHours: WEEKLY_HOURS_TARGET,
    presetDailyHours: [...PRESET_DAILY_HOURS] as Settings['dailyHours'],
    maxDailySeconds: MAX_DAILY_SECONDS,
    maxExtendedDailySeconds: MAX_EXTENDED_DAILY_SECONDS,
    minVacationDays: STATUTORY_MIN_VACATION_DAYS,
    hasStatutoryRules: true,
  },
  student: {
    type: 'student',
    label: 'Student:in',
    shortLabel: 'Student',
    summary: '40-Std.-Woche als Wochenplan-Vorgabe (Mo–Fr 8 Std.).',
    weeklyHours: WEEKLY_HOURS_TARGET,
    presetDailyHours: [...PRESET_DAILY_HOURS] as Settings['dailyHours'],
    maxDailySeconds: null,
    maxExtendedDailySeconds: null,
    minVacationDays: null,
    hasStatutoryRules: false,
  },
};

export function normalizeEmploymentType(value: unknown): EmploymentType {
  return value === 'student' ? 'student' : 'vollzeit';
}

export function employmentTypeLabel(type: EmploymentType): string {
  return EMPLOYMENT_RULES[type].label;
}

/** Kurze Regelliste für Einstellungen und Team-Dialog. */
export function employmentRuleBullets(type: EmploymentType): string[] {
  if (type === 'student') {
    return [
      '40-Std.-Woche als Vorgabe (Mo–Fr 8 Std.)',
      'Hinweis, wenn Wochenplan oder erfasste Woche von 40 Std. abweichen',
    ];
  }
  return [
    '40-Std.-Woche (Mo–Fr 8 Std.) als Vorgabe',
    'Max. 8 Std. pro Tag – bis 10 Std. nur mit Ausgleich',
    'Pausen: ab mehr als 6 Std. mind. 30 Min., ab mehr als 9 Std. mind. 45 Min.',
    'Mind. 20 Urlaubstage bei einer 5-Tage-Woche',
  ];
}

/** Übernimmt die Vorgaben des Mitarbeiter-Typs in die lokalen Einstellungen. */
export function applyEmploymentPreset(settings: Settings, type: EmploymentType): Settings {
  const rule = EMPLOYMENT_RULES[type];
  return {
    ...settings,
    employmentType: type,
    dailyHours: [...rule.presetDailyHours] as Settings['dailyHours'],
    vacationDays:
      rule.minVacationDays !== null ? Math.max(settings.vacationDays, rule.minVacationDays) : settings.vacationDays,
  };
}

export function weeklyHoursOf(dailyHours: Settings['dailyHours']): number {
  return dailyHours.reduce((sum, hours) => sum + (Number.isFinite(hours) ? hours : 0), 0);
}

function formatHours(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const digits = Number.isInteger(rounded) ? 0 : Number.isInteger(rounded * 10) ? 1 : 2;
  return formatNumber(rounded, digits);
}

export type RuleHintTone = 'warn' | 'danger';

export interface RuleHint {
  id: string;
  tone: RuleHintTone;
  text: string;
}

/** Hinweis, wenn der geplante Wochenplan von der Vorgabe des Mitarbeiter-Typs abweicht. */
export function weeklyPlanHint(type: EmploymentType, plannedHours: number): string | null {
  if (!Number.isFinite(plannedHours) || plannedHours <= 0) return null;
  const rule = EMPLOYMENT_RULES[type];
  const planned = formatHours(plannedHours);
  if (plannedHours > rule.weeklyHours + 1e-9) {
    return type === 'student'
      ? `Vorgabe für Studenten: ${rule.weeklyHours} Std./Woche – geplant sind ${planned} Std.`
      : `Gesetzliche Vorgabe: max. ${rule.weeklyHours} Std./Woche – geplant sind ${planned} Std.`;
  }
  if (type === 'student' && Math.abs(plannedHours - rule.weeklyHours) > 1e-9) {
    return `Vorgabe für Studenten: ${rule.weeklyHours} Std./Woche (Mo–Fr 8 Std.) – geplant sind ${planned} Std.`;
  }
  return null;
}

/** Hinweis, wenn der Urlaubsanspruch unter dem gesetzlichen Mindesturlaub liegt. */
export function vacationDaysHint(type: EmploymentType, vacationDays: number): string | null {
  const rule = EMPLOYMENT_RULES[type];
  if (rule.minVacationDays === null || !Number.isFinite(vacationDays) || vacationDays >= rule.minVacationDays) {
    return null;
  }
  return `Gesetzlicher Mindesturlaub: ${rule.minVacationDays} Arbeitstage bei 5-Tage-Woche – eingetragen sind ${formatHours(vacationDays)} Tage.`;
}

/** Erforderliche Pausendauer für eine Netto-Arbeitszeit (0, 30 oder 45 Minuten). */
export function requiredPauseSeconds(workSeconds: number): number {
  if (workSeconds > PAUSE_EXTENDED_AFTER_SECONDS) return PAUSE_EXTENDED_MIN_SECONDS;
  if (workSeconds > PAUSE_REQUIRED_AFTER_SECONDS) return PAUSE_MIN_SECONDS;
  return 0;
}

function hoursLabel(seconds: number): string {
  return formatDurationWords(Math.max(0, seconds));
}

/** Regeln für einen einzelnen Arbeitsblock (Eintrags-Dialog). */
export function workEntryRuleHints(
  type: EmploymentType,
  input: { netSeconds: number; pauseSeconds: number; pausesKnown: boolean },
): RuleHint[] {
  const rule = EMPLOYMENT_RULES[type];
  if (!rule.hasStatutoryRules || rule.maxDailySeconds === null) return [];
  const hints: RuleHint[] = [];
  const { netSeconds, pauseSeconds, pausesKnown } = input;

  if (netSeconds > (rule.maxExtendedDailySeconds ?? rule.maxDailySeconds)) {
    hints.push({
      id: 'daily-max',
      tone: 'danger',
      text: `Mehr als 10 Std. Arbeitszeit (${hoursLabel(netSeconds)}): Gesetzlich sind max. 8 Std. pro Tag erlaubt – bis 10 Std. nur mit Ausgleich.`,
    });
  } else if (netSeconds > rule.maxDailySeconds) {
    hints.push({
      id: 'daily-extended',
      tone: 'warn',
      text: `Mehr als 8 Std. Arbeitszeit (${hoursLabel(netSeconds)}): Gesetzlich sind max. 8 Std. pro Tag erlaubt – bis 10 Std. nur mit Ausgleich.`,
    });
  }

  if (pausesKnown) {
    const required = requiredPauseSeconds(netSeconds);
    if (required > 0 && pauseSeconds < required) {
      const thresholdHours = required === PAUSE_EXTENDED_MIN_SECONDS ? 9 : 6;
      const requiredMinutes = required / 60;
      hints.push({
        id: 'pause',
        tone: 'warn',
        text: `Pausenregel: Bei mehr als ${thresholdHours} Std. Arbeitszeit sind mind. ${requiredMinutes} Min. Pause vorgeschrieben – erfasst sind ${hoursLabel(pauseSeconds)}.`,
      });
    }
  }

  return hints;
}

/** Regeln für einen Tag (Startseite): Tageshöchstarbeitszeit und Pausen. */
export function dayRuleHints(
  type: EmploymentType,
  input: { workSeconds: number; breakSeconds: number },
): RuleHint[] {
  const rule = EMPLOYMENT_RULES[type];
  if (!rule.hasStatutoryRules || rule.maxDailySeconds === null) return [];
  const hints: RuleHint[] = [];
  const { workSeconds, breakSeconds } = input;

  if (workSeconds > (rule.maxExtendedDailySeconds ?? rule.maxDailySeconds)) {
    hints.push({
      id: 'day-daily-max',
      tone: 'danger',
      text: `Heute mehr als 10 Std. gearbeitet (${hoursLabel(workSeconds)}): Gesetzlich sind max. 8 Std. pro Tag erlaubt – bis 10 Std. nur mit Ausgleich.`,
    });
  } else if (workSeconds > rule.maxDailySeconds) {
    hints.push({
      id: 'day-daily-extended',
      tone: 'warn',
      text: `Heute mehr als 8 Std. gearbeitet (${hoursLabel(workSeconds)}): Gesetzlich sind max. 8 Std. pro Tag erlaubt – bis 10 Std. nur mit Ausgleich.`,
    });
  }

  const required = requiredPauseSeconds(workSeconds);
  if (required > 0 && breakSeconds < required) {
    const thresholdHours = required === PAUSE_EXTENDED_MIN_SECONDS ? 9 : 6;
    const requiredMinutes = required / 60;
    hints.push({
      id: 'day-pause',
      tone: 'warn',
      text: `Pausenregel: Bei mehr als ${thresholdHours} Std. Arbeitszeit sind mind. ${requiredMinutes} Min. Pause vorgeschrieben – heute erfasst: ${hoursLabel(breakSeconds)}.`,
    });
  }

  return hints;
}

/** Hinweis, wenn die tatsächlich erfasste Arbeitszeit die 40-Std.-Woche überschreitet. */
export function weekRuleHints(type: EmploymentType, actualWeekSeconds: number): RuleHint[] {
  const rule = EMPLOYMENT_RULES[type];
  if (actualWeekSeconds <= rule.weeklyHours * 3600) return [];
  const text =
    type === 'student'
      ? `Mehr als ${rule.weeklyHours} Std. diese Woche (${hoursLabel(actualWeekSeconds)}) – Vorgabe für Studenten: ${rule.weeklyHours} Std./Woche.`
      : `Mehr als ${rule.weeklyHours} Std. diese Woche (${hoursLabel(actualWeekSeconds)}) – Vorgabe: ${rule.weeklyHours} Std./Woche (Mo–Fr 8 Std.).`;
  return [{ id: 'week', tone: 'warn', text }];
}

/**
 * Tatsächlich gestempelte Arbeitszeit eines Tages ohne Sonder-Gutschriften
 * (z. B. Azubispot) – Grundlage für die Regelhinweise.
 */
export function actualWorkSecondsForDay(
  state: Pick<AppState, 'entries' | 'settings'>,
  dateKey: string,
  nowMs: number,
): number {
  const rounding = state.settings.roundingMinutes;
  return state.entries
    .filter((entry) => entry.type === 'work' && toDateKey(new Date(entry.start)) === dateKey)
    .reduce((sum, entry) => sum + actualWorkEntrySeconds(entry, state.entries, nowMs, rounding), 0);
}

/** Tatsächlich gestempelte Arbeitszeit der Kalenderwoche ab `weekStartKey` (Montag). */
export function actualWorkSecondsForWeek(
  state: Pick<AppState, 'entries' | 'settings'>,
  weekStartKey: string,
  nowMs: number,
): number {
  const start = new Date(`${weekStartKey}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  let total = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    total += actualWorkSecondsForDay(state, toDateKey(day), nowMs);
  }
  return total;
}
