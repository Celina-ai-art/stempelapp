import { ABSENCE_LABELS } from '../lib/catalog';
import type { AbsenceType } from '../types';
import { ABSENCE_ICONS } from './AbsenceModal';

export function AbsenceBadge({ type, small = false }: { type: AbsenceType; small?: boolean }) {
  const Icon = ABSENCE_ICONS[type];
  return (
    <span className={`absence-badge absence-badge--${type} ${small ? 'absence-badge--sm' : ''}`}>
      <Icon size={small ? 12 : 13} strokeWidth={2.2} aria-hidden="true" />
      {ABSENCE_LABELS[type]}
    </span>
  );
}
