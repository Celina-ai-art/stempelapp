import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { addDays } from 'date-fns';
import {
  AlertCircle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { Modal } from './Modal';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { newId } from '../lib/id';
import { getProjectColor } from '../lib/palette';
import { getActiveEntry, toDateKey } from '../lib/time';
import {
  findCurrentPlanBlock,
  findNextPlanBlock,
  minutesToTimeLabel,
  readPlanBlocks,
  sortPlanBlocksForDate,
  timeToMinutes,
  validatePlanBlock,
  writePlanBlocks,
  type ProjectPlanBlock,
} from '../lib/time-plan';

function parseKeyDate(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function shiftDateKey(key: string, amount: number): string {
  const base = parseKeyDate(key);
  return toDateKey(addDays(base, amount));
}

function roundUpToQuarter(now: Date): string {
  const total = now.getHours() * 60 + now.getMinutes();
  const rounded = Math.min(22 * 60 + 45, Math.ceil((total + 5) / 15) * 15);
  return minutesToTimeLabel(rounded);
}

export function ProjectPlanCard() {
  const { state, clockIn, resumeWork, updateActiveProject, addProject } = useApp();
  const { user } = useAuth();
  const { toast } = useToast();
  const now = useNow(15000);
  const nowMs = now.getTime();
  const todayK = toDateKey(now);

  const [blocks, setBlocks] = useState<ProjectPlanBlock[]>(() => readPlanBlocks(user?.id ?? null));
  const [dateKey, setDateKey] = useState<string>(() => toDateKey(new Date()));

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState(todayK);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [projectId, setProjectId] = useState('');
  const [note, setNote] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const userId = user?.id ?? null;
  useEffect(() => {
    setBlocks(readPlanBlocks(userId));
  }, [userId]);

  useEffect(() => {
    writePlanBlocks(userId, blocks);
  }, [blocks, userId]);

  // Täglicher Wechsel: Wenn das Datum auf „heute“ steht, folgt es dem Tageswechsel.
  useEffect(() => {
    setDateKey((current) => {
      const previousDay = toDateKey(new Date(nowMs - 60_000));
      return current === previousDay ? todayK : current;
    });
  }, [todayK, nowMs]);

  const activeProjects = useMemo(() => state.projects.filter((p) => !p.archived), [state.projects]);
  const projectById = useMemo(() => new Map(state.projects.map((p) => [p.id, p])), [state.projects]);
  const dayBlocks = useMemo(() => sortPlanBlocksForDate(blocks, dateKey), [blocks, dateKey]);

  const isToday = dateKey === todayK;
  const currentPlan = isToday ? findCurrentPlanBlock(blocks, todayK, now) : null;
  const nextPlan = isToday ? findNextPlanBlock(blocks, todayK, now) : null;
  const active = getActiveEntry(state.entries);

  const projectLabel = (id: string | null) => (id ? projectById.get(id)?.name ?? 'Gelöschte Kategorie' : 'Ohne Projekt');

  const notifyKeyFor = (block: ProjectPlanBlock) => `stempel.plan-notified.${block.dateKey}.${block.id}`;

  // Erinnerung zur Startzeit eines geplanten Blocks (einmal pro Block pro Sitzung).
  useEffect(() => {
    const check = () => {
      const nowDate = new Date();
      const hm = minutesToTimeLabel(nowDate.getHours() * 60 + nowDate.getMinutes());
      for (const block of blocks) {
        if (block.dateKey !== toDateKey(nowDate) || block.startTime !== hm) continue;
        try {
          if (window.sessionStorage.getItem(notifyKeyFor(block))) continue;
          window.sessionStorage.setItem(notifyKeyFor(block), '1');
        } catch {
          // sessionStorage optional
        }
        toast(`Zeitplan: Jetzt ist „${projectLabel(block.projectId)}“ geplant (${block.startTime}–${block.endTime}).`, 'info');
      }
    };
    check();
    const timer = window.setInterval(check, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, projectById]);

  const openNew = () => {
    const start = dateKey === todayK ? roundUpToQuarter(now) : '09:00';
    const startMin = timeToMinutes(start) ?? 540;
    const endMin = Math.min(23 * 60 + 59, startMin + 60);
    setEditingId(null);
    setDraftDate(dateKey);
    setStartTime(start);
    setEndTime(minutesToTimeLabel(endMin));
    setProjectId(activeProjects[0]?.id ?? '');
    setNote('');
    setCreatingNew(false);
    setNewProjectName('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (block: ProjectPlanBlock) => {
    setEditingId(block.id);
    setDraftDate(block.dateKey);
    setStartTime(block.startTime);
    setEndTime(block.endTime);
    setProjectId(block.projectId ?? '');
    setNote(block.note);
    setCreatingNew(false);
    setNewProjectName('');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    let chosenProjectId = projectId || null;

    if (creatingNew && newProjectName.trim()) {
      const created = addProject({ name: newProjectName, note: '', color: 'sky', archived: false });
      if (!created.ok) {
        setFormError(created.error);
        return;
      }
      chosenProjectId = created.data.id;
    } else if (chosenProjectId && !state.projects.some((p) => p.id === chosenProjectId)) {
      chosenProjectId = null;
    }

    const draft = { dateKey: draftDate, startTime, endTime, projectId: chosenProjectId, note: note.trim() };
    const error = validatePlanBlock(draft, blocks, editingId);
    if (error) {
      setFormError(error);
      return;
    }

    if (editingId) {
      setBlocks((current) =>
        current.map((block) => (block.id === editingId ? { ...block, ...draft } : block)),
      );
      toast('Geplanter Zeitblock aktualisiert.');
    } else {
      const item: ProjectPlanBlock = {
        id: newId(),
        ...draft,
        createdAt: new Date().toISOString(),
      };
      setBlocks((current) => [...current, item]);
      toast(`Zeitblock ${startTime}–${endTime} eingeplant.`);
    }
    setDateKey(draft.dateKey);
    setFormOpen(false);
  };

  const handleDelete = (block: ProjectPlanBlock) => {
    setBlocks((current) => current.filter((item) => item.id !== block.id));
    toast(`Geplanter Block ${block.startTime}–${block.endTime} gelöscht.`, 'info');
  };

  /** Startet ein Projekt oder wechselt mitten in der laufenden Arbeit dorthin. */
  const startOrSwitchTo = (targetProjectId: string | null) => {
    const name = projectLabel(targetProjectId);
    if (!active) {
      const result = clockIn(targetProjectId);
      if (!result.ok) return toast(result.error, 'error');
      toast(`Arbeitszeit gestartet: ${name}`);
      return;
    }
    if (active.type === 'break') {
      const result = resumeWork(targetProjectId);
      if (!result.ok) return toast(result.error, 'error');
      toast(`Pause beendet – weiter mit ${name}`);
      return;
    }
    if ((active.projectId ?? null) === targetProjectId) {
      toast(`„${name}“ läuft bereits.`, 'info');
      return;
    }
    const result = updateActiveProject(targetProjectId);
    if (!result.ok) return toast(result.error, 'error');
    toast(`Aufgabe gewechselt zu ${name} – vorheriger Block beendet.`);
  };

  const renderPlanAction = (block: ProjectPlanBlock) => {
    const runningThis = active?.type === 'work' && (active.projectId ?? null) === block.projectId;
    return (
      <button
        type="button"
        className={`btn btn--sm ${runningThis ? 'btn--soft' : 'btn--primary'} plan-block__start`}
        onClick={() => startOrSwitchTo(block.projectId)}
        disabled={runningThis}
      >
        <Play size={13} fill="currentColor" aria-hidden="true" />
        {runningThis ? 'Läuft' : active ? 'Wechseln' : 'Starten'}
      </button>
    );
  };

  return (
    <section className="card project-plan-card" aria-label="Projektplan nach Uhrzeit">
      <header className="card-head project-plan-card__head">
        <div className="project-plan-card__title-wrap">
          <span className="project-plan-card__icon" aria-hidden="true">
            <CalendarClock size={20} />
          </span>
          <div>
            <p className="card-kicker">Zeitplan nach Uhrzeit</p>
            <h2 className="card-title">Projektplan</h2>
            <p className="project-plan-card__subtitle">
              Plane deine Aufgaben und Projekte nach Uhrzeit – starte sie zur geplanten Zeit oder wechsle jederzeit dorthin.
            </p>
          </div>
        </div>
        <button type="button" className="btn btn--primary btn--sm" onClick={openNew}>
          <Plus size={15} aria-hidden="true" /> Zeitblock planen
        </button>
      </header>

      <div className="project-plan-nav">
        <div className="project-plan-nav__arrows">
          <button
            type="button"
            className="icon-btn icon-btn--soft"
            onClick={() => setDateKey(shiftDateKey(dateKey, -1))}
            aria-label="Geplanten Tag zurück"
            title="Vorheriger Tag"
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <input
            type="date"
            className="input project-plan-nav__input"
            value={dateKey}
            onChange={(event) => event.target.value && setDateKey(event.target.value)}
            aria-label="Datum des Projektplans"
          />
          <button
            type="button"
            className="icon-btn icon-btn--soft"
            onClick={() => setDateKey(shiftDateKey(dateKey, 1))}
            aria-label="Geplanten Tag vor"
            title="Nächster Tag"
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
        {!isToday && (
          <button type="button" className="btn btn--soft btn--sm" onClick={() => setDateKey(todayK)}>
            Zum heutigen Tag
          </button>
        )}
      </div>

      {isToday && (currentPlan || nextPlan) && (
        <div className={`project-plan-now ${currentPlan ? 'is-current' : ''}`}>
          {currentPlan ? (
            <>
              <div>
                <span className="project-plan-now__tag">Jetzt laut Plan</span>
                <strong>
                  {projectLabel(currentPlan.projectId)} · {currentPlan.startTime}–{currentPlan.endTime}
                </strong>
              </div>
              {renderPlanAction(currentPlan)}
            </>
          ) : nextPlan ? (
            <div>
              <span className="project-plan-now__tag">Als Nächstes geplant</span>
              <strong>
                {nextPlan.startTime} Uhr · {projectLabel(nextPlan.projectId)}
              </strong>
              <small>Bis {nextPlan.endTime} Uhr</small>
            </div>
          ) : null}
        </div>
      )}

      {dayBlocks.length === 0 ? (
        <p className="project-plan-empty">
          Für diesen Tag ist noch kein Projektblock geplant. Lege z. B. einen Block von 09:00 bis 10:30 Uhr für dein erstes
          Projekt an.
        </p>
      ) : (
        <ol className="project-plan-list">
          {dayBlocks.map((block) => {
            const project = block.projectId ? projectById.get(block.projectId) : undefined;
            return (
              <li key={block.id} className="plan-block">
                <span className="plan-block__time">{block.startTime}–{block.endTime}</span>
                <span className="plan-block__dot" style={{ backgroundColor: project ? getProjectColor(project.color).hex : '#9aa79f' }} aria-hidden="true" />
                <div className="plan-block__main">
                  <strong>{projectLabel(block.projectId)}</strong>
                  {block.note && <small>{block.note}</small>}
                </div>
                <div className="plan-block__actions">
                  {renderPlanAction(block)}
                  <button
                    type="button"
                    className="icon-btn icon-btn--soft"
                    onClick={() => openEdit(block)}
                    aria-label={`Zeitblock ${block.startTime} bearbeiten`}
                    title="Zeitblock bearbeiten"
                  >
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--soft"
                    onClick={() => handleDelete(block)}
                    aria-label={`Zeitblock ${block.startTime} löschen`}
                    title="Zeitblock löschen"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <Modal
        open={formOpen}
        onClose={() => {
          if (!formOpen) return;
          setFormOpen(false);
        }}
        title={editingId ? 'Geplanten Block bearbeiten' : 'Projekt nach Uhrzeit planen'}
        subtitle="Wähle Datum, Uhrzeit und Projekt für deinen geplanten Arbeitsblock."
        icon={<CalendarClock size={20} />}
        size="sm"
      >
        <form className="form plan-form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label className="form-label" htmlFor="plan-date">
              Datum
            </label>
            <input
              id="plan-date"
              type="date"
              className="input"
              value={draftDate}
              onChange={(event) => {
                setDraftDate(event.target.value);
                setFormError(null);
              }}
              required
            />
          </div>
          <div className="plan-form__times">
            <div className="form-field">
              <label className="form-label" htmlFor="plan-start">
                Beginn
              </label>
              <input
                id="plan-start"
                type="time"
                className="input"
                value={startTime}
                onChange={(event) => {
                  setStartTime(event.target.value);
                  setFormError(null);
                }}
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="plan-end">
                Ende
              </label>
              <input
                id="plan-end"
                type="time"
                className="input"
                value={endTime}
                onChange={(event) => {
                  setEndTime(event.target.value);
                  setFormError(null);
                }}
                required
              />
            </div>
          </div>

          {!creatingNew ? (
            <div className="form-field">
              <label className="form-label" htmlFor="plan-project">
                Projekt
              </label>
              <select
                id="plan-project"
                className="input"
                value={projectId}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setFormError(null);
                }}
              >
                <option value="">Ohne Projekt</option>
                {activeProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn--ghost btn--sm plan-new-toggle" onClick={() => setCreatingNew(true)}>
                <Plus size={14} aria-hidden="true" /> Neues Projekt direkt anlegen
              </button>
            </div>
          ) : (
            <div className="form-field">
              <label className="form-label" htmlFor="plan-new-project-name">
                Name des neuen Projekts
              </label>
              <input
                id="plan-new-project-name"
                type="text"
                className="input"
                value={newProjectName}
                maxLength={80}
                placeholder="z. B. Website Redesign"
                onChange={(event) => {
                  setNewProjectName(event.target.value);
                  setFormError(null);
                }}
                data-autofocus
              />
              <button type="button" className="btn btn--ghost btn--sm plan-new-toggle" onClick={() => setCreatingNew(false)}>
                Doch aus vorhandenen Projekten wählen
              </button>
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="plan-note">
              Aufgabe / Notiz <span className="form-optional">optional</span>
            </label>
            <input
              id="plan-note"
              type="text"
              className="input"
              value={note}
              maxLength={200}
              placeholder="z. B. Konzeptphase, Feedback einbauen"
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          {formError && (
            <div className="form-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="modal__footer">
            <button type="button" className="btn btn--ghost" onClick={() => setFormOpen(false)}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn--primary">
              {editingId ? 'Änderungen speichern' : 'Block einplanen'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
