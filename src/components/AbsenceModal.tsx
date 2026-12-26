import { useId, useLayoutEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CircleSlash,
  Palmtree,
  PartyPopper,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { ABSENCE_DESCRIPTIONS, ABSENCE_LABELS, ABSENCE_TYPES } from '../lib/catalog';
import { formatDateMedium } from '../lib/format';
import { toDateKey, todayKey, workingDaysBetween } from '../lib/time';
import type { Absence, AbsenceInput, AbsenceType } from '../types';
import { Modal } from './Modal';

export const ABSENCE_ICONS: Record<AbsenceType, typeof Palmtree> = {
  urlaub: Palmtree,
  krank: Thermometer,
  feiertag: PartyPopper,
  unbezahlt: CircleSlash,
  sonstiges: Sparkles,
};

interface AbsenceModalProps {
  open: boolean;
  onClose: () => void;
  absence?: Absence | null;
  defaultDate?: string;
  onSaved?: (absence: Absence) => void;
}

export function AbsenceModal({ open, onClose, absence, defaultDate, onSaved }: AbsenceModalProps) {
  const { state, addAbsence, updateAbsence } = useApp();
  const { toast } = useToast();
  const formId = useId();
  const [type, setType] = useState<AbsenceType>('urlaub');
  const [startDate, setStartDate] = useState(defaultDate ?? todayKey());
  const [endDate, setEndDate] = useState(defaultDate ?? todayKey());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    setError(null);
    if (absence) {
      setType(absence.type);
      setStartDate(absence.startDate);
      setEndDate(absence.endDate);
      setNote(absence.note);
    } else {
      const start = defaultDate ?? toDateKey(new Date());
      setType('urlaub');
      setStartDate(start);
      setEndDate(start);
      setNote('');
    }
  }, [open, absence, defaultDate]);

  const workDays = useMemo(() => {
    if (!startDate || !endDate || startDate > endDate) return 0;
    return workingDaysBetween(startDate, endDate, state.settings);
  }, [startDate, endDate, state.settings]);

  const onStartChange = (value: string) => {
    setStartDate(value);
    if (value && endDate && endDate < value) setEndDate(value);
    setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input: AbsenceInput = { type, startDate, endDate, note };
    const result = absence ? updateAbsence(absence.id, input) : addAbsence(input);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
    toast(absence ? 'Abwesenheit aktualisiert.' : 'Abwesenheit eingetragen.');
    onSaved?.(result.data);
  };

  const credited = type === 'urlaub' || type === 'krank' || type === 'feiertag';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={absence ? 'Abwesenheit bearbeiten' : 'Abwesenheit eintragen'}
      subtitle="Urlaub, Krankheit oder freie Tage sauber erfassen."
      icon={<CalendarDays size={20} />}
      size="md"
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <span className="form-label">Art der Abwesenheit</span>
          <div className="type-picker" role="radiogroup" aria-label="Art der Abwesenheit">
            {ABSENCE_TYPES.map((item) => {
              const Icon = ABSENCE_ICONS[item];
              return (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={type === item}
                  className={`type-option type-option--${item} ${type === item ? 'is-active' : ''}`}
                  onClick={() => {
                    setType(item);
                    setError(null);
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{ABSENCE_LABELS[item]}</span>
                </button>
              );
            })}
          </div>
          <p className="form-hint">{ABSENCE_DESCRIPTIONS[type]}</p>
        </div>

        <div className="form-grid form-grid--two">
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-start`}>
              Von
            </label>
            <input
              id={`${formId}-start`}
              type="date"
              className="input"
              value={startDate}
              onChange={(event) => onStartChange(event.target.value)}
              required
              data-autofocus
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-end`}>
              Bis
            </label>
            <input
              id={`${formId}-end`}
              type="date"
              className="input"
              value={endDate}
              min={startDate}
              onChange={(event) => {
                setEndDate(event.target.value);
                setError(null);
              }}
              required
            />
          </div>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-note`}>
            Notiz <span className="form-optional">optional</span>
          </label>
          <textarea
            id={`${formId}-note`}
            className="input textarea"
            rows={2}
            maxLength={280}
            placeholder="z. B. Winterurlaub in den Bergen"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setError(null);
            }}
          />
        </div>

        <div className="entry-preview" aria-live="polite">
          <div className="entry-preview__left">
            <span className="entry-preview__icon" aria-hidden="true">
              <CalendarDays size={17} />
            </span>
            <div>
              <span className="entry-preview__label">Zeitraum</span>
              <strong className="entry-preview__value">
                {workDays > 0
                  ? `${workDays} ${workDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`
                  : 'Keine Arbeitstage'}
              </strong>
            </div>
          </div>
          <span className={`badge ${credited ? 'badge--mint' : 'badge--neutral'}`}>
            {credited ? 'Soll gilt als erfüllt' : 'Soll entfällt'}
          </span>
        </div>

        {startDate && endDate && startDate <= endDate && (
          <p className="form-hint form-hint--inline">
            <CalendarDays size={15} aria-hidden="true" />
            {startDate === endDate
              ? formatDateMedium(startDate)
              : `${formatDateMedium(startDate)} bis ${formatDateMedium(endDate)}`}
          </p>
        )}

        {error && (
          <div className="form-error" role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            {absence ? 'Änderungen speichern' : 'Abwesenheit speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
