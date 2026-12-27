import type { AbsenceType } from '../types';

export const ABSENCE_TYPES: AbsenceType[] = ['urlaub', 'krank', 'feiertag', 'unbezahlt', 'sonstiges'];

export const ABSENCE_LABELS: Record<AbsenceType, string> = {
  urlaub: 'Urlaub',
  krank: 'Krank',
  feiertag: 'Feiertag',
  unbezahlt: 'Unbezahlt',
  sonstiges: 'Sonstiges',
};

export const ABSENCE_DESCRIPTIONS: Record<AbsenceType, string> = {
  urlaub: 'Bezahlte Freistellung – 8 Stunden pro Urlaubstag werden automatisch angerechnet.',
  krank: 'Krankmeldung – das Soll gilt als erfüllt.',
  feiertag: 'Gesetzlicher oder betrieblicher Feiertag – 8 Stunden pro Arbeitstag werden angerechnet.',
  unbezahlt: 'Freistellung ohne Fortzahlung – das Soll entfällt.',
  sonstiges: 'Sonstige Abwesenheit – das Soll entfällt.',
};

/** Bei diesen Abwesenheiten bleibt das Tages-Soll erhalten und wird als erfüllt angerechnet. */
export const CREDITED_ABSENCE_TYPES: AbsenceType[] = ['urlaub', 'krank', 'feiertag'];

export function isCreditedAbsence(type: AbsenceType): boolean {
  return CREDITED_ABSENCE_TYPES.includes(type);
}
