import { useId, useLayoutEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CircleSlash,
  Lock,
  Mail,
  Palmtree,
  PartyPopper,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ABSENCE_DESCRIPTIONS, ABSENCE_LABELS, ABSENCE_TYPES } from '../lib/catalog';
import { formatDateMedium } from '../lib/format';
import { toDateKey, todayKey, workingDaysBetween } from '../lib/time';
import type { Absence, AbsenceInput, AbsenceType, VacationRequest } from '../types';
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
  initialType?: AbsenceType;
  onSaved?: (absence: Absence) => void;
  onRequestSubmitted?: (request: VacationRequest) => void;
}

export function AbsenceModal({
  open,
  onClose,
  absence,
  defaultDate,
  initialType,
  onSaved,
  onRequestSubmitted,
}: AbsenceModalProps) {
  const { state, addAbsence, updateAbsence, updateSettings, submitVacationRequest } = useApp();
  const { user } = useAuth();
  const { toast } = useToast();
  const formId = useId();
  const [type, setType] = useState<AbsenceType>(initialType ?? 'urlaub');
  const [startDate, setStartDate] = useState(defaultDate ?? todayKey());
  const [endDate, setEndDate] = useState(defaultDate ?? todayKey());
  const [note, setNote] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [employeeEmail, setEmployeeEmail] = useState('');
  const [approverEmail, setApproverEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    setEmployeeName(state.settings.name || user?.name || '');
    setEmployeeEmail(state.settings.email || user?.email || '');
    setApproverEmail(state.settings.approverEmail);
    if (absence) {
      setType(absence.type);
      setStartDate(absence.startDate);
      setEndDate(absence.endDate);
      setNote(absence.note);
    } else {
      const start = defaultDate ?? toDateKey(new Date());
      setType(initialType ?? 'urlaub');
      setStartDate(start);
      setEndDate(start);
      setNote('');
    }
    // Absichtlich nur beim Öffnen/Wechsel des Antrags initialisieren.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, absence, defaultDate, initialType]);

  const requestMode = !absence && type === 'urlaub';
  const availableTypes = absence
    ? ABSENCE_TYPES.filter((item) => item !== 'urlaub' || absence.type === 'urlaub')
    : ABSENCE_TYPES;

  const workDays = useMemo(() => {
    if (!startDate || !endDate || startDate > endDate) return 0;
    return workingDaysBetween(startDate, endDate, state.settings);
  }, [startDate, endDate, state.settings]);

  const onStartChange = (value: string) => {
    setStartDate(value);
    if (value && endDate && endDate < value) setEndDate(value);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    if (requestMode) {
      setSaving(true);
      setError(null);
      // Angemeldete Konten: Name, E-Mail und Studioleitung kommen vom Server.
      const result = await submitVacationRequest({
        startDate,
        endDate,
        note,
        employeeName: user ? user.name : employeeName,
        employeeEmail: user ? user.email : employeeEmail,
        approverEmail: user ? state.settings.approverEmail || user.email : approverEmail,
        workingDays: workDays,
      });
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Kontaktdaten für das nächste Mal merken.
      if (user) {
        updateSettings({
          ...state.settings,
          name: user.name,
          email: user.email,
        });
      } else {
        updateSettings({
          ...state.settings,
          name: employeeName.trim() || state.settings.name,
          email: employeeEmail.trim(),
          approverEmail: approverEmail.trim(),
        });
      }
      onClose();
      const submittedSent = result.data.emailStatus?.submitted === 'sent';
      const pendingInfo = 'Dein Antrag ist in Bearbeitung, bis er genehmigt oder abgelehnt wird.';
      if (user) {
        if (submittedSent) {
          toast(
            `Urlaub eingereicht – ${pendingInfo} Deine Bestätigung ist per E-Mail unterwegs. Die Studioleitung wird benachrichtigt und entscheidet.`,
          );
        } else {
          toast(
            `Urlaub eingereicht – ${pendingInfo} Die Studioleitung sieht deinen Antrag in ihrem Bereich und entscheidet dort.`,
            'info',
          );
        }
        onRequestSubmitted?.(result.data);
        return;
      }
      const requestedSent = result.data.emailStatus?.approvalRequested === 'sent';
      if (submittedSent && requestedSent) {
        toast(`Urlaub eingereicht – ${pendingInfo} Bestätigung und Genehmigungsanfrage sind per E-Mail unterwegs.`);
      } else if (submittedSent) {
        toast(`Urlaub eingereicht – ${pendingInfo} Deine Bestätigung ist per E-Mail unterwegs. Die Genehmigungsanfrage konnte nicht versendet werden.`, 'info');
      } else {
        const fallbackHint =
          result.data.ownerBound || !result.data.approvalUrl
            ? 'Die Studioleitung sieht deinen Antrag in ihrem Bereich und entscheidet dort.'
            : 'Der E-Mail-Versand ist noch nicht eingerichtet – nutze den Genehmigungslink in der Antragsliste.';
        toast(`Urlaub eingereicht – ${pendingInfo} ${fallbackHint}`, 'info');
      }
      onRequestSubmitted?.(result.data);
      return;
    }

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
  const title = requestMode
    ? 'Urlaub einreichen'
    : absence
      ? 'Abwesenheit bearbeiten'
      : 'Abwesenheit eintragen';
  const subtitle = requestMode
    ? 'Reiche deinen Urlaubsantrag ein – er bleibt in Bearbeitung, bis er genehmigt oder abgelehnt wird.'
    : absence
      ? 'Zeitraum, Art oder Notiz anpassen.'
      : 'Krankheit, Feiertag oder freie Tage sauber erfassen.';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      icon={requestMode ? <Palmtree size={20} /> : <CalendarDays size={20} />}
      size="md"
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <span className="form-label">Art der Abwesenheit</span>
          <div className="type-picker" role="radiogroup" aria-label="Art der Abwesenheit">
            {availableTypes.map((item) => {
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
                  disabled={saving}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{ABSENCE_LABELS[item]}</span>
                </button>
              );
            })}
          </div>
          <p className="form-hint">
            {requestMode
              ? 'Urlaub wird als Antrag eingereicht: Er bleibt in Bearbeitung, bis er genehmigt oder abgelehnt wird, und wird erst nach der Genehmigung als bezahlte Abwesenheit angerechnet.'
              : ABSENCE_DESCRIPTIONS[type]}
          </p>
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

        {requestMode && (
          <>
            {user ? (
              <div className="request-identity" aria-label="Antragsdaten aus deinem Konto">
                <div className="request-identity__row">
                  <span className="request-identity__icon" aria-hidden="true">
                    <Lock size={16} />
                  </span>
                  <div>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </div>
                </div>
                <p>
                  Dein Antrag wird deinem Konto zugeordnet. Die <strong>Bestätigung</strong> geht per E-Mail an deine
                  Konto-Adresse; die <strong>Studioleitung</strong> wird automatisch per E-Mail und im Dashboard
                  benachrichtigt. Du kannst deinen eigenen Urlaub nicht selbst genehmigen.
                </p>
              </div>
            ) : (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor={`${formId}-name`}>
                    Dein Name
                  </label>
                  <input
                    id={`${formId}-name`}
                    type="text"
                    className="input"
                    placeholder="z. B. Alex Berger"
                    value={employeeName}
                    maxLength={80}
                    onChange={(event) => {
                      setEmployeeName(event.target.value);
                      setError(null);
                    }}
                    required
                  />
                </div>
                <div className="form-grid form-grid--two">
                  <div className="form-field">
                    <label className="form-label" htmlFor={`${formId}-email`}>
                      Deine E-Mail <span className="form-optional">für die Bestätigung</span>
                    </label>
                    <input
                      id={`${formId}-email`}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      className="input"
                      placeholder="du@beispiel.de"
                      value={employeeEmail}
                      maxLength={254}
                      onChange={(event) => {
                        setEmployeeEmail(event.target.value);
                        setError(null);
                      }}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor={`${formId}-approver`}>
                      E-Mail Genehmigung <span className="form-optional">Führungskraft</span>
                    </label>
                    <input
                      id={`${formId}-approver`}
                      type="email"
                      inputMode="email"
                      className="input"
                      placeholder="führung@beispiel.de"
                      value={approverEmail}
                      maxLength={254}
                      onChange={(event) => {
                        setApproverEmail(event.target.value);
                        setError(null);
                      }}
                      required
                    />
                  </div>
                </div>
                <div className="mail-notice">
                  <span className="mail-notice__icon" aria-hidden="true">
                    <Mail size={17} />
                  </span>
                  <p>
                    Nach dem Einreichen bekommst du eine <strong>Bestätigung per E-Mail</strong>. Die Führungskraft erhält
                    eine Genehmigungsanfrage mit Link – sobald sie entscheidet, bekommst du eine weitere E-Mail.
                  </p>
                </div>
              </>
            )}
          </>
        )}

        <div className="form-field">
          <label className="form-label" htmlFor={`${formId}-note`}>
            Notiz <span className="form-optional">optional</span>
          </label>
          <textarea
            id={`${formId}-note`}
            className="input textarea"
            rows={2}
            maxLength={280}
            placeholder={requestMode ? 'z. B. Winterurlaub in den Bergen' : 'z. B. Erkältung – vor allem Ruhe und Tee.'}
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
          <span
            className={`badge ${
              requestMode ? 'badge--sky' : credited ? 'badge--mint' : 'badge--neutral'
            }`}
          >
            {requestMode ? 'Genehmigung ausstehend' : credited ? 'Soll gilt als erfüllt' : 'Soll entfällt'}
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
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={saving}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving
              ? 'Wird eingereicht …'
              : requestMode
                ? 'Urlaub einreichen'
                : absence
                  ? 'Änderungen speichern'
                  : 'Abwesenheit speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
