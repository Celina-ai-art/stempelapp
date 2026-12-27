import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import type { FeedbackCategory, FeedbackItem, FeedbackStatus } from '../types';

export const FEEDBACK_TITLE_MAX = 120;
export const FEEDBACK_TEXT_MIN = 5;
export const FEEDBACK_TEXT_MAX = 2000;
export const FEEDBACK_RESPONSE_MAX = 2000;

export interface FeedbackCategoryInfo {
  id: FeedbackCategory;
  label: string;
  short: string;
  description: string;
  className: string;
}

export const FEEDBACK_CATEGORIES: FeedbackCategoryInfo[] = [
  {
    id: 'idee',
    label: 'Idee',
    short: 'Idee',
    description: 'Neue Funktion oder Verbesserung vorschlagen',
    className: 'badge--sky',
  },
  {
    id: 'verbesserung',
    label: 'Verbesserung',
    short: 'Verbesserung',
    description: 'Bestehende Abläufe einfacher machen',
    className: 'badge--mint',
  },
  {
    id: 'erfahrung',
    label: 'Erfahrung',
    short: 'Erfahrung',
    description: 'Wie läuft es mit Stempel im Alltag?',
    className: 'badge--lilac',
  },
  {
    id: 'fehler',
    label: 'Fehler',
    short: 'Fehler',
    description: 'Etwas funktioniert nicht wie erwartet',
    className: 'badge--coral',
  },
];

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  open: 'Offen',
  done: 'Umgesetzt',
};

export function feedbackCategoryInfo(category: FeedbackCategory): FeedbackCategoryInfo {
  return FEEDBACK_CATEGORIES.find((item) => item.id === category) ?? FEEDBACK_CATEGORIES[0];
}

export function feedbackStatusLabel(status: FeedbackStatus): string {
  return FEEDBACK_STATUS_LABELS[status] ?? FEEDBACK_STATUS_LABELS.open;
}

export interface FeedbackDraft {
  category: FeedbackCategory;
  title: string;
  text: string;
}

export type FeedbackDraftResult = { ok: true; data: FeedbackDraft } | { ok: false; error: string };

/** Prüft und normalisiert eine neue Idee oder Erfahrung (gleiche Regeln wie die API). */
export function validateFeedbackDraft(input: {
  category?: unknown;
  title?: unknown;
  text?: unknown;
}): FeedbackDraftResult {
  const category = FEEDBACK_CATEGORIES.some((item) => item.id === input.category)
    ? (input.category as FeedbackCategory)
    : null;
  if (!category) return { ok: false, error: 'Bitte wähle eine Kategorie aus.' };

  const title = typeof input.title === 'string' ? input.title.trim().replace(/\s+/g, ' ') : '';
  if (title.length > FEEDBACK_TITLE_MAX) {
    return { ok: false, error: `Der Titel darf höchstens ${FEEDBACK_TITLE_MAX} Zeichen lang sein.` };
  }

  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (text.length < FEEDBACK_TEXT_MIN) {
    return { ok: false, error: 'Bitte beschreibe deine Idee oder Erfahrung mit mindestens 5 Zeichen.' };
  }
  if (text.length > FEEDBACK_TEXT_MAX) {
    return { ok: false, error: 'Dein Feedback darf höchstens 2.000 Zeichen lang sein.' };
  }

  return { ok: true, data: { category, title, text } };
}

/** Titel für die Anzeige – ohne expliziten Titel die erste Zeile des Textes. */
export function feedbackDisplayTitle(item: Pick<FeedbackItem, 'title' | 'text'>): string {
  const explicit = item.title.trim();
  if (explicit) return explicit;
  const firstLine = item.text.trim().split(/\r?\n/)[0].trim();
  return firstLine.length > 72 ? `${firstLine.slice(0, 71).trimEnd()}…` : firstLine;
}

export function formatFeedbackDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return format(date, 'd. MMMM yyyy, HH:mm', { locale: de });
}
