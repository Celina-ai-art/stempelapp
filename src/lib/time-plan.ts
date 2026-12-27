import type { TimeEntry } from '../types';

/** Ab wie vielen Minuten Pause die App ans Wieder-Einstempeln erinnert. */
export const BREAK_REMINDER_MINUTES = 25;

export interface ProjectPlanBlock {
  id: string;
  /** YYYY-MM-DD */
  dateKey: string;
  /** HH:mm */
  startTime: string;
  /** HH:mm */
  endTime: string;
  projectId: string | null;
  note: string;
  createdAt: string;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** „09:30“ → 570 Minuten; null bei ungültigem Format. */
export function timeToMinutes(value: string): number | null {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTimeLabel(minutes: number): string {
  const safe = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isValidPlanDateKey(value: string): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export interface PlanBlockDraft {
  dateKey: string;
  startTime: string;
  endTime: string;
  projectId: string | null;
  note: string;
}

/** Prüft einen geplanten Zeitblock (Uhrzeit, Tageszeitraum, Überschneidungen). */
export function validatePlanBlock(
  draft: PlanBlockDraft,
  existing: ProjectPlanBlock[],
  ignoreId?: string | null,
): string | null {
  if (!isValidPlanDateKey(draft.dateKey)) return 'Bitte gib ein gültiges Datum für den geplanten Block an.';
  const start = timeToMinutes(draft.startTime);
  const end = timeToMinutes(draft.endTime);
  if (start === null || end === null) return 'Bitte gib gültige Uhrzeiten (HH:mm) an.';
  if (end <= start) return 'Das Ende muss nach dem Beginn liegen.';
  if (end - start > 24 * 60) return 'Ein geplanter Block darf höchstens 24 Stunden lang sein.';
  if ((draft.note ?? '').length > 200) return 'Die Notiz darf höchstens 200 Zeichen lang sein.';

  const conflict = existing.find((block) => {
    if (block.id === ignoreId || block.dateKey !== draft.dateKey) return false;
    const otherStart = timeToMinutes(block.startTime);
    const otherEnd = timeToMinutes(block.endTime);
    if (otherStart === null || otherEnd === null) return false;
    return start < otherEnd && end > otherStart;
  });
  if (conflict) {
    return `Der Zeitblock überschneidet sich mit deinem geplanten Block ${conflict.startTime}–${conflict.endTime}.`;
  }
  return null;
}

export function sortPlanBlocksForDate(blocks: ProjectPlanBlock[], dateKey: string): ProjectPlanBlock[] {
  return blocks
    .filter((block) => block.dateKey === dateKey)
    .sort(
      (a, b) =>
        (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0) ||
        (timeToMinutes(a.endTime) ?? 0) - (timeToMinutes(b.endTime) ?? 0),
    );
}

/** Findet den Zeitblock, der zum jetzigen Zeitpunkt laut Plan läuft. */
export function findCurrentPlanBlock(
  blocks: ProjectPlanBlock[],
  dateKey: string,
  now: Date = new Date(),
): ProjectPlanBlock | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const matches = sortPlanBlocksForDate(blocks, dateKey).filter((block) => {
    const start = timeToMinutes(block.startTime);
    const end = timeToMinutes(block.endTime);
    return start !== null && end !== null && start <= nowMin && nowMin < end;
  });
  return matches[matches.length - 1] ?? null;
}

/** Findet den nächsten geplanten Block heute nach der aktuellen Uhrzeit. */
export function findNextPlanBlock(
  blocks: ProjectPlanBlock[],
  dateKey: string,
  now: Date = new Date(),
): ProjectPlanBlock | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return (
    sortPlanBlocksForDate(blocks, dateKey).find((block) => {
      const start = timeToMinutes(block.startTime);
      return start !== null && start > nowMin;
    }) ?? null
  );
}

/** true, wenn eine Pause seit mindestens `thresholdMinutes` (Standard 25) läuft. */
export function isBreakReminderDue(
  active: TimeEntry | null | undefined,
  nowMs: number,
  thresholdMinutes: number = BREAK_REMINDER_MINUTES,
): boolean {
  if (!active || active.type !== 'break') return false;
  const startMs = Date.parse(active.start);
  if (!Number.isFinite(startMs)) return false;
  return nowMs - startMs >= thresholdMinutes * 60_000;
}

/** Speicherschlüssel pro Konto (Gast bekommt eigenen Schlüssel). */
export function planStorageKey(userId: string | null): string {
  return userId ? `stempel.project-plan.v1.user.${userId}` : 'stempel.project-plan.v1.guest';
}

export function readPlanBlocks(userId: string | null): ProjectPlanBlock[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(planStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ProjectPlanBlock =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as ProjectPlanBlock).id === 'string' &&
          isValidPlanDateKey((item as ProjectPlanBlock).dateKey) &&
          timeToMinutes((item as ProjectPlanBlock).startTime) !== null &&
          timeToMinutes((item as ProjectPlanBlock).endTime) !== null,
      )
      .map((item) => ({ ...item, note: typeof item.note === 'string' ? item.note : '' }));
  } catch {
    return [];
  }
}

export function writePlanBlocks(userId: string | null, blocks: ProjectPlanBlock[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(planStorageKey(userId), JSON.stringify(blocks));
  } catch {
    // Speicher voll oder gesperrt – lokale Ansicht bleibt trotzdem nutzbar.
  }
}
