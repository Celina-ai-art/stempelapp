import { useId, useLayoutEffect, useMemo, useState, type FormEvent } from 'react';
import { addDays, format } from 'date-fns';
import { AlertCircle, Briefcase, Clock, Coffee, MoonStar } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AZUBISPOT_CATEGORY, getCategoryCreditSeconds } from '../lib/categories';
import { normalizeEmploymentType, workEntryRuleHints } from '../lib/employment';
import { dateKeyToDate, formatDurationWords } from '../lib/format';
import { combineDateAndTime, rawEntrySeconds, toDateKey } from '../lib/time';
import type { EntryDraft, EntryType, PauseInterval, TimeEntry } from '../types';
import { Modal } from './Modal';

interface EntryModalProps {
  open: boolean;
  onClose: () => void;
  entry?: TimeEntry | null;
  defaultDate?: string;
  defaultProjectId?: string | null;
  onSaved?: () => void;
}

type Mode = 'work' | 'pause';

interface FormState {
  date: string;
  startTime: string;
  endTime: string;
  projectId: string;
  note: string;
  pauseEnabled: boolean;
  pauseStart: string;
  pauseEnd: string;
}

const PAUSE_PRESETS = [15, 30, 45, 60];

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
  return {
    date,
    startTime,
    endTime,
    projectId,
    note: '',
    pauseEnabled: false,
    pauseStart: '',
    pauseEnd: '',
  };
}

/** Findet ein Pausenintervall innerhalb des Arbeitsblocks (auch über Mitternacht). */
function buildPauseInterval(
  dateKey: string,
  workStart: Date | null,
  workEnd: Date | null,
  pauseStartTime: string,
  pauseEndTime: string,
): PauseInterval | null {
  if (!workStart || !workEnd || !pauseStartTime || !pauseEndTime) return null;
  if (pauseStartTime === pauseEndTime) return null;
  const baseDate = dateKeyToDate(dateKey);
  for (const offset of [0, 1]) {
    const baseKey = toDateKey(addDays(baseDate, offset));
    const start = combineDateAndTime(baseKey, pauseStartTime);
    let end = combineDateAndTime(baseKey, pauseEndTime);
    if (end <= start) end = addDays(end, 1);
    if (start >= workStart && end <= workEnd) return { start, end };
  }
  return null;
}

export function EntryModal({ open, onClose, entry, defaultDate, defaultProjectId, onSaved }: EntryModalProps) {
  const { state, addEntry, updateEntry, addWorkEntry, updateWorkEntry } = useApp();
  const { user } = useAuth();
  const { toast } = useToast();
  const formId = useId();
  const [mode, setMode] = useState<Mode>('work');
  const [form, setForm] = useState<FormState>(() => defaultFormState(''));
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(entry);
  const isRunning = Boolean(entry && entry.end === null);
  const editingWork = entry?.type === 'work';
  const pauseEditable = mode === 'work' && !isRunning;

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
      const linked =
        entry.type === 'work'
          ? state.entries.find(
              (item) => item.type === 'break' && item.linkedWorkId === entry.id && item.end !== null,
            )
          : null;
      setMode(entry.type === 'work' ? 'work' : 'pause');
      setForm({
        date: toDateKey(start),
        startTime: format(start, 'HH:mm'),
        endTime: entry.end ? format(new Date(entry.end), 'HH:mm') : '',
        projectId: entry.projectId ?? '',
        note: entry.note,
        pauseEnabled: Boolean(linked),
        pauseStart: linked ? format(new Date(linked.start), 'HH:mm') : '',
        pauseEnd: linked?.end ? format(new Date(linked.end), 'HH:mm') : '',
      });
      return;
    }
    const preferred =
      defaultProjectId && state.projects.some((project) => project.id === defaultProjectId && !project.archived)
        ? defaultProjectId
        : state.projects.find((project) => !project.archived)?.id ?? '';
    const defaults = defaultFormState(preferred);
    if (defaultDate) defaults.date = defaultDate;
    setMode('work');
    setForm(defaults);
  }, [open, entry, defaultDate, defaultProjectId, state.projects, state.entries]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const dates = useMemo(() => {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(form.date);
    const validStart = /^\d{2}:\d{2}$/.test(form.startTime);
    const validEnd = /^\d{2}:\d{2}$/.test(form.endTime);
    if (!validDate || !validStart) {
      return { start: null, end: null, nextDay: false, grossSeconds: 0, equal: false };
    }
    const start = combineDateAndTime(form.date, form.startTime);
    if (isRunning) {
      return {
        start,
        end: null,
        nextDay: false,
        grossSeconds: Math.max(0, rawEntrySeconds(entry as TimeEntry, Date.now())),
        equal: false,
      };
    }
    if (!validEnd) return { start, end: null, nextDay: false, grossSeconds: 0, equal: false };
    const equal = form.startTime === form.endTime;
    const nextDay = form.endTime < form.startTime;
    const end = nextDay
      ? addDays(combineDateAndTime(form.date, form.endTime), 1)
      : combineDateAndTime(form.date, form.endTime);
    return {
      start,
      end,
      nextDay,
      grossSeconds: Math.max(0, (end.getTime() - start.getTime()) / 1000),
      equal,
    };
  }, [form.date, form.startTime, form.endTime, isRunning, entry]);

  const pauseData = useMemo(() => {
    if (!pauseEditable || !form.pauseEnabled) {
      return { interval: null as PauseInterval | null, seconds: 0, problem: null as string | null };
    }
    if (!dates.start || !dates.end) {
      return { interval: null, seconds: 0, problem: 'Bitte gib zuerst gültige Arbeitszeiten an.' };
    }
    if (!form.pauseStart || !form.pauseEnd) {
      return { interval: null, seconds: 0, problem: 'Bitte Pause von und bis angeben.' };
    }
    if (form.pauseStart === form.pauseEnd) {
      return { interval: null, seconds: 0, problem: 'Das Pausenende muss nach dem Pausenbeginn liegen.' };
    }
    const interval = buildPauseInterval(form.date, dates.start, dates.end, form.pauseStart, form.pauseEnd);
    if (!interval) {
      return { interval: null, seconds: 0, problem: 'Die Pause muss innerhalb der Arbeitszeit liegen.' };
    }
    const seconds = Math.max(0, Math.round((interval.end.getTime() - interval.start.getTime()) / 1000));
    if (seconds >= dates.grossSeconds) {
      return { interval: null, seconds: 0, problem: 'Die Pause muss kürzer als die Arbeitszeit sein.' };
    }
    return { interval, seconds, problem: null };
  }, [pauseEditable, form.pauseEnabled, form.pauseStart, form.pauseEnd, form.date, dates]);

  const netSeconds = Math.max(0, dates.grossSeconds - (form.pauseEnabled && pauseEditable ? pauseData.seconds : 0));
  const pauseValid = !form.pauseEnabled || !pauseEditable || (pauseData.problem === null && pauseData.interval !== null);
  const selectedWorkProject =
    mode === 'work' ? selectableProjects.find((project) => project.id === form.projectId) ?? null : null;
  const creditSeconds = mode === 'work' ? getCategoryCreditSeconds(selectedWorkProject?.name) : null;

  const employmentType = normalizeEmploymentType(user?.employmentType ?? state.settings.employmentType);
  const workRuleHints = useMemo(() => {
    if (mode !== 'work') return [];
    const timesValid = Boolean(dates.start && dates.end) && (isRunning || !dates.equal);
    if (!timesValid) return [];
    const pausesKnown = !isRunning && !dates.equal && (!form.pauseEnabled || pauseValid);
    const pauseSeconds = form.pauseEnabled && pauseValid ? pauseData.seconds : 0;
    return workEntryRuleHints(employmentType, {
      netSeconds,
      pauseSeconds,
      pausesKnown,
    });
  }, [
    mode,
    dates.start,
    dates.end,
    dates.equal,
    isRunning,
    form.pauseEnabled,
    pauseValid,
    pauseData.seconds,
    netSeconds,
    employmentType,
  ]);

  const autoPlacePause = (minutes: number): PauseInterval | null => {
    if (!dates.start || !dates.end || dates.equal) return null;
    const grossMs = dates.end.getTime() - dates.start.getTime();
    if (grossMs <= (minutes + 5) * 60 * 1000) return null;
    const midMs = dates.start.getTime() + grossMs / 2 - (minutes * 60 * 1000) / 2;
    const rounded = Math.round(midMs / (5 * 60 * 1000)) * (5 * 60 * 1000);
    const latestStart = dates.end.getTime() - minutes * 60 * 1000;
    const startMs = Math.min(Math.max(rounded, dates.start.getTime()), latestStart);
    return { start: new Date(startMs), end: new Date(startMs + minutes * 60 * 1000) };
  };

  const handleTogglePause = (enabled: boolean) => {
    setForm((current) => {
      const next = { ...current, pauseEnabled: enabled };
      if (enabled && (!current.pauseStart || !current.pauseEnd)) {
        const placed = autoPlacePause(30);
        if (placed) {
          next.pauseStart = format(placed.start, 'HH:mm');
          next.pauseEnd = format(placed.end, 'HH:mm');
        }
      }
      return next;
    });
    setError(null);
  };

  const applyPreset = (minutes: number) => {
    const placed = autoPlacePause(minutes);
    if (!placed) {
      setError('Die Arbeitszeit ist zu kurz für diese Pause – bitte verlängere den Arbeitsblock oder wähle eine kürzere Pause.');
      return;
    }
    setForm((current) => ({
      ...current,
      pauseEnabled: true,
      pauseStart: format(placed.start, 'HH:mm'),
      pauseEnd: format(placed.end, 'HH:mm'),
    }));
    setError(null);
  };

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

    if (mode === 'work' && !isRunning && form.pauseEnabled) {
      if (!form.pauseStart || !form.pauseEnd) {
        setError('Bitte gib Pause von und bis an – oder deaktiviere die Pause.');
        return;
      }
      if (pauseData.problem || !pauseData.interval) {
        setError(pauseData.problem || 'Bitte prüfe die Pausenangaben.');
        return;
      }
    }

    const draft: EntryDraft = {
      type: mode as EntryType,
      start: dates.start,
      end: isRunning ? null : dates.end,
      projectId: mode === 'work' && form.projectId ? form.projectId : null,
      note: form.note,
    };
    const pause = mode === 'work' && !isRunning && form.pauseEnabled ? pauseData.interval : null;

    if (mode === 'work') {
      const result = entry ? updateWorkEntry(entry.id, draft, pause) : addWorkEntry(draft, pause);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      if (entry) {
        toast('Eintrag aktualisiert.');
      } else if (pause) {
        toast('Arbeitszeit und Pause nachgetragen.');
      } else {
        toast('Arbeitszeit nachgetragen.');
      }
      onSaved?.();
      return;
    }

    const result = entry ? updateEntry(entry.id, draft) : addEntry(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
    toast(entry ? 'Eintrag aktualisiert.' : 'Pause nachgetragen.');
    onSaved?.();
  };

  const today = toDateKey(new Date());
  const title = isEditing
    ? editingWork
      ? isRunning
        ? 'Laufenden Eintrag bearbeiten'
        : 'Arbeitszeit & Pause bearbeiten'
      : isRunning
        ? 'Laufende Pause bearbeiten'
        : 'Pause bearbeiten'
    : mode === 'work'
      ? 'Arbeitszeit & Pause nachtragen'
      : 'Pause nachtragen';
  const subtitle = isEditing
    ? editingWork
      ? isRunning
        ? 'Beginn, Projekt oder Notiz anpassen – die Uhr läuft weiter.'
        : 'Arbeitsblock und optionale Pause gemeinsam in einer Maske anpassen.'
      : 'Pausenzeit, Datum oder Notiz anpassen.'
    : mode === 'work'
      ? 'Arbeitsblock und Pause gemeinsam erfassen – die Netto-Arbeitszeit wird automatisch berechnet.'
      : 'Nur eine Pause erfassen – zum Beispiel als Nachtrag für einen bestehenden Arbeitstag.';
  const submitLabel = isEditing
    ? 'Änderungen speichern'
    : mode === 'work'
      ? 'Arbeitszeit speichern'
      : 'Pause speichern';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      icon={mode === 'work' ? <Clock size={20} /> : <Coffee size={20} />}
      size="md"
    >
      <form id={formId} className="form" onSubmit={handleSubmit} noValidate>
        {!isEditing && (
          <div className="form-field">
            <span className="form-label">Was möchtest du nachtragen?</span>
            <div className="segmented" role="radiogroup" aria-label="Eintragsart">
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'work'}
                className={`segmented__btn ${mode === 'work' ? 'is-active' : ''}`}
                onClick={() => {
                  setMode('work');
                  setError(null);
                }}
              >
                <Briefcase size={16} aria-hidden="true" /> Arbeitszeit
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'pause'}
                className={`segmented__btn ${mode === 'pause' ? 'is-active' : ''}`}
                onClick={() => {
                  setMode('pause');
                  setError(null);
                }}
              >
                <Coffee size={16} aria-hidden="true" /> Nur Pause
              </button>
            </div>
          </div>
        )}

        <div className={`entry-block ${mode === 'pause' ? 'entry-block--pause' : ''}`}>
          <div className="entry-block__head">
            <span className="entry-block__title">
              {mode === 'work' ? <Briefcase size={16} aria-hidden="true" /> : <Coffee size={16} aria-hidden="true" />}
              {mode === 'work' ? (isRunning ? 'Laufende Arbeitszeit' : 'Arbeitszeit') : isRunning ? 'Laufende Pause' : 'Pause'}
            </span>
            <span className="entry-block__hint">{mode === 'work' ? 'von – bis' : 'Zeitraum'}</span>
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

          {dates.nextDay && !dates.equal && !isRunning && (
            <p className="form-hint form-hint--inline">
              <MoonStar size={15} aria-hidden="true" />
              {mode === 'work' ? 'Der Arbeitsblock' : 'Die Pause'} endet am Folgetag, dem{' '}
              {format(dates.end as Date, 'dd.MM.yyyy')}.
            </p>
          )}
        </div>

        {mode === 'work' && !isRunning && (
          <div className={`entry-block entry-block--pause ${form.pauseEnabled ? 'is-enabled' : ''}`}>
            <div className="entry-block__head">
              <span className="entry-block__title">
                <Coffee size={16} aria-hidden="true" /> Pause
              </span>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={form.pauseEnabled}
                  onChange={(event) => handleTogglePause(event.target.checked)}
                />
                <span className="switch__track" aria-hidden="true">
                  <span className="switch__thumb" />
                </span>
                <span className="switch__label">Pause abziehen</span>
              </label>
            </div>

            {form.pauseEnabled ? (
              <>
                <div className="form-grid form-grid--two">
                  <div className="form-field">
                    <label className="form-label" htmlFor={`${formId}-pause-start`}>
                      Pause von
                    </label>
                    <input
                      id={`${formId}-pause-start`}
                      type="time"
                      className="input"
                      value={form.pauseStart}
                      onChange={(event) => update('pauseStart', event.target.value)}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label" htmlFor={`${formId}-pause-end`}>
                      Pause bis
                    </label>
                    <input
                      id={`${formId}-pause-end`}
                      type="time"
                      className="input"
                      value={form.pauseEnd}
                      onChange={(event) => update('pauseEnd', event.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="pause-presets" role="group" aria-label="Pausendauer">
                  <span>Schnellwahl:</span>
                  {PAUSE_PRESETS.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      className="pause-chip"
                      onClick={() => applyPreset(minutes)}
                      title={`${minutes} Minuten in die Mitte des Arbeitsblocks legen`}
                    >
                      {minutes} Min.
                    </button>
                  ))}
                  <span className="pause-presets__hint">wird mittig platziert</span>
                </div>
                {pauseData.problem && (
                  <p className="form-hint form-hint--warn" role="alert">
                    <AlertCircle size={14} aria-hidden="true" /> {pauseData.problem}
                  </p>
                )}
              </>
            ) : (
              <p className="entry-block__empty">
                Keine Pause abgezogen. Aktiviere „Pause abziehen“, um eine Pause innerhalb der Arbeitszeit anzugeben –
                die Netto-Zeit wird automatisch berechnet.
              </p>
            )}
          </div>
        )}

        {mode === 'work' && isRunning && (
          <p className="form-hint">
            Eine Pause kann ergänzt werden, sobald du diesen laufenden Eintrag beendet hast.
          </p>
        )}

        {mode === 'work' && (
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

        {mode === 'work' && creditSeconds !== null && (
          <p className="form-hint form-hint--credit" role="note">
            <Clock size={15} aria-hidden="true" />
            <span>
              <strong>{selectedWorkProject?.name ?? AZUBISPOT_CATEGORY}:</strong> Dieser Eintrag zählt automatisch{' '}
              {formatDurationWords(creditSeconds)} Arbeitszeit – unabhängig von der gestempelten Dauer und Pausen.
            </span>
          </p>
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
            placeholder={mode === 'pause' ? 'z. B. Mittagspause' : 'Woran hast du gearbeitet?'}
            value={form.note}
            onChange={(event) => update('note', event.target.value)}
          />
        </div>

        {isRunning ? (
          <div className="entry-preview" aria-live="polite">
            <div className="entry-preview__left">
              <span className="entry-preview__icon" aria-hidden="true">
                {mode === 'work' ? <Clock size={17} /> : <Coffee size={17} />}
              </span>
              <div>
                <span className="entry-preview__label">{mode === 'work' ? 'Laufende Arbeitszeit' : 'Laufende Pause'}</span>
                <strong className="entry-preview__value">{formatDurationWords(dates.grossSeconds)}</strong>
              </div>
            </div>
            <span className="badge badge--live">läuft</span>
          </div>
        ) : mode === 'work' ? (
          <div className="time-summary" aria-live="polite">
            <div>
              <span>Brutto</span>
              <strong>{dates.equal ? '–' : formatDurationWords(dates.grossSeconds)}</strong>
            </div>
            <div>
              <span>Pause</span>
              <strong>
                {form.pauseEnabled
                  ? pauseValid
                    ? formatDurationWords(pauseData.seconds)
                    : '–'
                  : '0 Min.'}
              </strong>
            </div>
            <div className="time-summary__net">
              <span>Netto-Arbeitszeit</span>
              <strong>
                {creditSeconds !== null
                  ? formatDurationWords(creditSeconds)
                  : dates.equal || (form.pauseEnabled && !pauseValid)
                    ? '–'
                    : formatDurationWords(netSeconds)}
              </strong>
            </div>
          </div>
        ) : (
          <div className="time-summary time-summary--single" aria-live="polite">
            <div>
              <span>Pausendauer</span>
              <strong>{dates.equal ? 'Bitte Ende anpassen' : formatDurationWords(dates.grossSeconds)}</strong>
            </div>
          </div>
        )}

        {workRuleHints.length > 0 && (
          <div className="entry-rule-hints" aria-live="polite">
            {workRuleHints.map((hint) => (
              <p
                key={hint.id}
                className={`rule-hint ${hint.tone === 'danger' ? 'rule-hint--danger' : ''}`}
                role="note"
              >
                <AlertCircle size={15} aria-hidden="true" />
                <span>{hint.text}</span>
              </p>
            ))}
          </div>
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
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
