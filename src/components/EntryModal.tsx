import { useId, useLayoutEffect, useMemo, useState, type FormEvent } from 'react';
import { addDays, format } from 'date-fns';
import { AlertCircle, Briefcase, Clock, Coffee, MoonStar } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { formatDurationWords } from '../lib/format';
import { combineDateAndTime, rawEntrySeconds, toDateKey } from '../lib/time';
import type { EntryDraft, EntryType, TimeEntry } from '../types';
import { Modal } from './Modal';

interface EntryModalProps {
  open: boolean;
  onClose: () => void;
  entry?: TimeEntry | null;
  defaultDate?: string;
  defaultProjectId?: string | null;
  onSaved?: () => void;
}

interface FormState {
  type: EntryType;
  date: string;
  startTime: string;
  endTime: string;
  projectId: string;
  note: string;
}

function defaultFormState(projectId: string): FormState {
  const now = new Date();
  const date = toDateKey(now);
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  let startTime: string;
  let endTime: string;
  if (minutesNow < 60) {
    startTime = '00:00';
    endTime = format(now, 'HH:mm');
  } else {
    const endMinutes = Math.floor(minutesNow / 5) * 5;
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(endMinutes / 60), endMinutes % 60);
    const start = new Date(end.getTime() - 60 * 60 * 1000);
    startTime = format(start, 'HH:mm');
    endTime = format(end, 'HH:mm');
  }
  return { type: 'work', date, startTime, endTime, projectId, note: '' };
}

export function EntryModal({ open, onClose, entry, defaultDate, defaultProjectId, onSaved }: EntryModalProps) {
  const { state, addEntry, updateEntry } = useApp();
  const { toast } = useToast();
  const formId = useId();
  const [form, setForm] = useState<FormState>(() => defaultFormState(''));
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(entry);
  const isRunning = Boolean(entry && entry.end === null);

  const selectableProjects = useMemo(() => {
    const active = state.projects.filter((project) => !project.archived);
    if (entry?.projectId && !active.some((project) => project.id === entry.projectId)) {
      const current = state.projects.find((project) => project.id === entry.projectId);
      if (current) return [current, ...active];
    }
    return active;
  }, [state.projects, entry]);

  useLayoutEffect(() => {
    if (!open) return;
    setError(null);
    if (entry) {
      const start = new Date(entry.start);
      setForm({
        type: entry.type,
        date: toDateKey(start),
        startTime: format(start, 'HH:mm'),
        endTime: entry.end ? format(new Date(entry.end), 'HH:mm') : '',
        projectId: entry.projectId ?? '',
        note: entry.note,
      });
      return;
    }
    const preferred = defaultProjectId && state.projects.some((p) => p.id === defaultProjectId && !p.archived)
      ? defaultProjectId
      : state.projects.find((project) => !project.archived)?.id ?? '';
    const defaults = defaultFormState(preferred);
    if (defaultDate) defaults.date = defaultDate;
    setForm(defaults);
  }, [open, entry, defaultDate, defaultProjectId, state.projects]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const dates = useMemo(() => {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(form.date);
    const validStart = /^\d{2}:\d{2}$/.test(form.startTime);
    const validEnd = /^\d{2}:\d{2}$/.test(form.endTime);
    if (!validDate || !validStart) return { start: null, end: null, nextDay: false, durationSeconds: 0, equal: false };
    const start = combineDateAndTime(form.date, form.startTime);
    if (isRunning) {
      return {
        start,
        end: null,
        nextDay: false,
        durationSeconds: Math.max(0, rawEntrySeconds(entry as TimeEntry, Date.now())),
        equal: false,
      };
    }
    if (!validEnd) return { start, end: null, nextDay: false, durationSeconds: 0, equal: false };
    const equal = form.startTime === form.endTime;
    const nextDay = form.endTime < form.startTime;
    const end = nextDay
      ? addDays(combineDateAndTime(form.date, form.endTime), 1)
      : combineDateAndTime(form.date, form.endTime);
    return {
      start,
      end,
      nextDay,
      durationSeconds: Math.max(0, (end.getTime() - start.getTime()) / 1000),
      equal,
    };
  }, [form.date, form.startTime, form.endTime, isRunning, entry]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.date || !form.startTime) {
      setError('Bitte gib Datum und Beginn an.');
      return;
    }
    if (!isRunning) {
      if (!form.endTime) {
        setError('Bitte gib ein Ende an.');
        return;
      }
      if (form.startTime === form.endTime) {
        setError('Ende und Beginn dürfen nicht gleich sein.');
        return;
      }
    }
    if (!dates.start) {
      setError('Bitte prüfe Datum und Uhrzeit.');
      return;
    }

    const draft: EntryDraft = {
      type: form.type,
      start: dates.start,
      end: isRunning ? null : dates.end,
      projectId: form.type === 'work' && form.projectId ? form.projectId : null,
      note: form.note,
    };

    const wasDemo = state.isDemo;
    const result = entry ? updateEntry(entry.id, draft) : addEntry(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
    if (wasDemo && !entry) {
      toast('Demodaten entfernt – dein Eintrag ist jetzt echt gespeichert.');
    } else if (entry) {
      toast('Eintrag aktualisiert.');
    } else if (form.type === 'break') {
      toast('Pause nachgetragen.');
    } else {
      toast('Arbeitszeit nachgetragen.');
    }
    onSaved?.();
  };

  const today = toDateKey(new Date());

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? (isRunning ? 'Laufenden Eintrag bearbeiten' : 'Eintrag bearbeiten') : 'Zeit nachtragen'}
      subtitle={
        isEditing
          ? 'Passe Zeiten, Projekt oder Notiz an.'
          : 'Arbeitszeit oder Pause manuell erfassen – alles wird sofort berechnet.'
      }
      icon={<Clock size={20} />}
      size="md"
    >
      <form id={formId} className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <span className="form-label">Art des Eintrags</span>
          <div className="segmented" role="radiogroup" aria-label="Art des Eintrags">
            <button
              type="button"
              role="radio"
              aria-checked={form.type === 'work'}
              className={`segmented__btn ${form.type === 'work' ? 'is-active' : ''}`}
              onClick={() => update('type', 'work')}
              disabled={isRunning}
            >
              <Briefcase size={16} aria-hidden="true" /> Arbeit
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={form.type === 'break'}
              className={`segmented__btn ${form.type === 'break' ? 'is-active' : ''}`}
              onClick={() => update('type', 'break')}
              disabled={isRunning}
            >
              <Coffee size={16} aria-hidden="true" /> Pause
            </button>
          </div>
        </div>

        <div className="form-grid form-grid--entry">
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-date`}>
              Datum
            </label>
            <input
              id={`${formId}-date`}
              type="date"
              className="input"
              value={form.date}
              max={today}
              onChange={(event) => update('date', event.target.value)}
              required
              data-autofocus={isRunning ? undefined : true}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-start`}>
              Beginn
            </label>
            <input
              id={`${formId}-start`}
              type="time"
              className="input"
              value={form.startTime}
              onChange={(event) => update('startTime', event.target.value)}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-end`}>
              Ende
            </label>
            {isRunning ? (
              <div className="input input--static">
                <span className="status-dot status-dot--live" aria-hidden="true" /> läuft gerade
              </div>
            ) : (
              <input
                id={`${formId}-end`}
                type="time"
                className="input"
                value={form.endTime}
                onChange={(event) => update('endTime', event.target.value)}
                required
              />
            )}
          </div>
        </div>

        {dates.nextDay && !dates.equal && (
          <p className="form-hint form-hint--inline">
            <MoonStar size={15} aria-hidden="true" />
            Der Eintrag endet am Folgetag, dem {format(dates.end as Date, 'dd.MM.yyyy')}.
          </p>
        )}

        {form.type === 'work' && (
          <div className="form-field">
            <label className="form-label" htmlFor={`${formId}-project`}>
              Projekt
            </label>
            <select
              id={`${formId}-project`}
              className="input select"
              value={form.projectId}
              onChange={(event) => update('projectId', event.target.value)}
            >
              <option value="">Ohne Projekt</option>
              {selectableProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                  {project.archived ? ' (archiviert)' : ''}
                </option>
              ))}
            </select>
          </div>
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
            placeholder={form.type === 'break' ? 'z. B. Mittagspause' : 'Woran hast du gearbeitet?'}
            value={form.note}
            onChange={(event) => update('note', event.target.value)}
          />
        </div>

        <div className="entry-preview" aria-live="polite">
          <div className="entry-preview__left">
            <span className="entry-preview__icon" aria-hidden="true">
              {form.type === 'work' ? <Clock size={17} /> : <Coffee size={17} />}
            </span>
            <div>
              <span className="entry-preview__label">
                {isRunning ? 'Laufender Eintrag' : form.type === 'work' ? 'Arbeitszeit' : 'Pause'}
              </span>
              <strong className="entry-preview__value">
                {dates.equal ? 'Bitte Ende anpassen' : formatDurationWords(dates.durationSeconds)}
              </strong>
            </div>
          </div>
          {isRunning && <span className="badge badge--live">läuft</span>}
        </div>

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
            {isEditing ? 'Änderungen speichern' : form.type === 'break' ? 'Pause speichern' : 'Eintrag speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
