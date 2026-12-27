import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, differenceInCalendarDays, format, getISOWeek, startOfMonth, startOfWeek } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Briefcase,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  FolderKanban,
  FolderPlus,
  LogOut,
  Palmtree,
  Play,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AbsenceBadge } from '../components/AbsenceBadge';
import { EntryModal } from '../components/EntryModal';
import { EmptyState } from '../components/EmptyState';
import { NotificationIcon, notificationTone } from '../components/NotificationCenter';
import { PageHeader } from '../components/PageHeader';
import { ProjectModal } from '../components/ProjectModal';
import { ProjectPlanCard } from '../components/ProjectPlanCard';
import { ProgressRing } from '../components/ProgressRing';
import { WeekBars } from '../components/WeekBars';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { getProjectCreditSeconds } from '../lib/categories';
import { ABSENCE_LABELS } from '../lib/catalog';
import {
  actualWorkSecondsForDay,
  actualWorkSecondsForWeek,
  dayRuleHints,
  normalizeEmploymentType,
  weekRuleHints,
} from '../lib/employment';
import {
  firstNameOf,
  formatClock,
  formatDateLong,
  formatDateTime,
  formatDuration,
  formatDurationWords,
  formatSignedDuration,
  formatTimer,
  greetingFor,
  pluralize,
} from '../lib/format';
import { getProjectColor, projectInk, projectTint } from '../lib/palette';
import { canManageStudio } from '../lib/permissions';
import {
  entrySeconds,
  formatDateRange,
  getActiveEntry,
  getDayStats,
  getProjectTotals,
  getRangeStats,
  rawEntrySeconds,
  sortEntriesDesc,
  toDateKey,
  todayKey,
  workEntrySeconds,
  workingDaysBetween,
} from '../lib/time';
import type { TimeEntry } from '../types';

export function HomeScreen() {
  const { state, clockIn, startBreak, resumeWork, clockOut, updateActiveProject } = useApp();
  const {
    user,
    notifications,
    unreadNotifications,
    markNotificationRead,
    setNotificationPanelOpen,
  } = useAuth();
  const { toast } = useToast();
  const active = getActiveEntry(state.entries);
  const now = useNow(active ? 250 : 1000);
  const nowMs = now.getTime();
  const today = new Date(nowMs);
  const todayK = todayKey(today);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<TimeEntry | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projectModalFromStart, setProjectModalFromStart] = useState(false);
  const [projectNotice, setProjectNotice] = useState<string | null>(null);
  const [manualProjectId, setManualProjectId] = useState<string | null>(null);

  const activeProjects = useMemo(() => state.projects.filter((project) => !project.archived), [state.projects]);
  const lastWorkEntry = useMemo(
    () =>
      sortEntriesDesc(state.entries.filter((entry) => entry.type === 'work' && entry.end !== null))[0] ?? null,
    [state.entries],
  );

  const activeWorkProjectId = active?.type === 'work' ? active.projectId ?? '' : null;
  const lastWorkProjectId =
    lastWorkEntry?.projectId && activeProjects.some((project) => project.id === lastWorkEntry.projectId)
      ? lastWorkEntry.projectId
      : null;
  // Ohne Vorauswahl startet die Stempeluhr bewusst bei „Ohne Projekt“, damit
  // niemand versehentlich in einer Kategorie mit Sonderregel (Azubispot) landet.
  const candidateProjectId = manualProjectId !== null ? manualProjectId : lastWorkProjectId ?? '';
  const selectedProjectId =
    activeWorkProjectId !== null
      ? activeWorkProjectId
      : candidateProjectId === '' || activeProjects.some((project) => project.id === candidateProjectId)
        ? candidateProjectId
        : activeProjects[0]?.id ?? '';

  const activeProject = active?.projectId
    ? state.projects.find((project) => project.id === active.projectId) ?? null
    : null;
  const clockProject =
    active?.type === 'work'
      ? activeProject
      : activeProjects.find((project) => project.id === selectedProjectId) ?? null;
  const clockCreditSeconds = getProjectCreditSeconds(clockProject);

  // Zeitraum-Kennzahlen
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const weekStartKey = toDateKey(weekStart);
  const weekDays = Array.from({ length: 7 }, (_, index) =>
    getDayStats(toDateKey(addDays(weekStart, index)), state, nowMs),
  );
  const weekStats = getRangeStats(weekStartKey, todayK, state, nowMs);
  const monthStartKey = toDateKey(startOfMonth(today));
  const monthStats = getRangeStats(monthStartKey, todayK, state, nowMs);
  const todayStats = getDayStats(todayK, state, nowMs);
  const projectTotals = useMemo(() => getProjectTotals(state, nowMs), [state, nowMs]);

  const recentEntries = useMemo(
    () =>
      sortEntriesDesc(state.entries.filter((entry) => entry.type === 'work')).slice(0, 5),
    [state.entries],
  );

  const topProjects = useMemo(
    () =>
      [...state.projects]
        .filter((project) => !project.archived)
        .map((project) => ({ project, totals: projectTotals[project.id] }))
        .sort((a, b) => (b.totals?.weekSeconds ?? 0) - (a.totals?.weekSeconds ?? 0) || (b.totals?.monthSeconds ?? 0) - (a.totals?.monthSeconds ?? 0))
        .slice(0, 4),
    [state.projects, projectTotals],
  );

  const upcomingAbsences = useMemo(
    () =>
      state.absences
        .filter((absence) => absence.endDate >= todayK)
        .sort((a, b) => (a.startDate < b.startDate ? -1 : 1)),
    [state.absences, todayK],
  );

  const pendingVacationRequests = useMemo(
    () =>
      state.vacationRequests
        .filter((request) => request.status === 'pending' && request.endDate >= todayK)
        .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0)),
    [state.vacationRequests, todayK],
  );

  const weekTotalProjectWork = topProjects.reduce((sum, item) => sum + (item.totals?.weekSeconds ?? 0), 0);

  // Mitarbeiter-Typ & Regelhinweise: Projekte und Einstellungen verwaltet die
  // Studioleitung; Mitarbeiter:innen stempeln, tragen nach und sehen Hinweise.
  const studioAccess = canManageStudio(user);
  const employmentType = normalizeEmploymentType(user?.employmentType ?? state.settings.employmentType);
  const todayActualWorkSeconds = actualWorkSecondsForDay(state, todayK, nowMs);
  const weekActualWorkSeconds = actualWorkSecondsForWeek(state, weekStartKey, nowMs);
  const ruleHints = [
    ...dayRuleHints(employmentType, {
      workSeconds: todayActualWorkSeconds,
      breakSeconds: todayStats.breakSeconds,
    }),
    ...weekRuleHints(employmentType, weekActualWorkSeconds),
  ];

  // Fortschritt & Texte für die Tageskarte
  const target = todayStats.targetSeconds;
  const credited = todayStats.creditSeconds;
  const progress =
    target > 0 ? Math.min(1, (todayStats.workSeconds + credited) / target) : todayStats.workSeconds > 0 ? 1 : 0;
  const percent = target > 0 ? Math.round(((todayStats.workSeconds + credited) / target) * 100) : 0;

  let ringMain: string;
  let ringSub: string;
  if (!state.trackingStartDate) {
    ringMain = '0:00';
    ringSub = 'Std. erfasst';
  } else if (target > 0) {
    ringMain = `${percent}%`;
    ringSub = `von ${formatDuration(target)}`;
  } else if (todayStats.workSeconds > 0) {
    ringMain = formatDuration(todayStats.workSeconds);
    ringSub = 'Extra heute';
  } else {
    ringMain = 'frei';
    ringSub = 'kein Soll';
  }

  let statusLine: string;
  let hintLine: string;
  if (active?.type === 'work') {
    statusLine = 'Du bist eingestempelt.';
    hintLine = `Seit ${formatClock(active.start)} Uhr läuft deine Zeit${activeProject ? ` für ${activeProject.name}` : ''}.`;
  } else if (active?.type === 'break') {
    statusLine = 'Pause läuft.';
    hintLine = `Seit ${formatClock(active.start)} Uhr – Pausen zählen nicht zur Arbeitszeit.`;
  } else if (!state.trackingStartDate) {
    statusLine = 'Noch keine Zeiten erfasst.';
    hintLine =
      activeProjects.length > 0
        ? 'Starte deinen ersten Stempel – dein Saldo beginnt bei null.'
        : studioAccess
          ? 'Lege dein erstes Projekt selbst an und starte dann deinen ersten Stempel.'
          : 'Stempel einfach mit „Ohne Projekt“ – die Kategorien legt die Studioleitung an.';
  } else if (todayStats.absenceType && target > 0) {
    statusLine = `${ABSENCE_LABELS[todayStats.absenceType]} ist eingetragen.`;
    hintLine = 'Dein Tagessoll gilt als erfüllt. Du musst nicht stempeln.';
  } else if (todayStats.absenceType) {
    statusLine = 'Heute bist du abwesend.';
    hintLine = `${ABSENCE_LABELS[todayStats.absenceType]} – das Soll entfällt für heute.`;
  } else if (target === 0 && todayStats.workSeconds === 0) {
    statusLine = 'Freier Tag laut Wochenplan.';
    hintLine = 'Genieß die Auszeit – oder stempl ein, wenn du doch arbeitest.';
  } else if (target === 0) {
    statusLine = 'Extra-Meilen heute.';
    hintLine = `An einem freien Tag hast du ${formatDurationWords(todayStats.workSeconds)} gearbeitet.`;
  } else if (todayStats.workSeconds === 0) {
    statusLine = 'Bereit für den ersten Stempel.';
    hintLine = `Dein Tagesziel liegt bei ${formatDurationWords(target)}.`;
  } else if (todayStats.saldoSeconds >= 0) {
    statusLine = 'Tagesziel erreicht – stark!';
    hintLine = `Du hast heute ${formatSignedDuration(todayStats.saldoSeconds)} aufgebaut.`;
  } else {
    statusLine = `Noch ${formatDurationWords(Math.abs(todayStats.saldoSeconds))} bis zum Tagesziel.`;
    hintLine = 'Kleine Schritte zählen – du bist auf einem guten Weg.';
  }

  // Aktionen
  const openProjectModalFromStart = () => {
    setProjectModalFromStart(true);
    setProjectModalOpen(true);
  };

  const handleSelectProject = (value: string) => {
    setManualProjectId(value);
    setProjectNotice(null);
    if (active?.type === 'work' && value !== selectedProjectId) {
      const result = updateActiveProject(value || null);
      if (!result.ok) {
        toast(result.error, 'error');
        return;
      }
      const targetName = value ? activeProjects.find((p) => p.id === value)?.name ?? 'neues Projekt' : 'Ohne Projekt';
      toast(`Aufgabe gewechselt zu ${targetName} – vorheriger Block beendet.`);
    }
  };

  const handleClockIn = () => {
    if (!selectedProjectId) {
      const message =
        'Bitte wähle ein Projekt für deine Arbeitszeit oder lege ein neues Projekt an – ohne Projektangabe startet die Zeit nicht.';
      setProjectNotice(message);
      toast('Hinweis: Bitte wähle oder lege ein Projekt an, bevor du startest.', 'info');
      openProjectModalFromStart();
      return;
    }
    setProjectNotice(null);
    const result = clockIn(selectedProjectId);
    if (!result.ok) {
      toast(result.error, 'error');
      return;
    }
    toast('Eingestempelt – leg los!');
  };

  const handleStartBreak = () => {
    const result = startBreak();
    if (!result.ok) toast(result.error, 'error');
    else toast('Pause läuft – erhol dich gut.', 'info');
  };

  const handleResumeWork = () => {
    const result = resumeWork(selectedProjectId || undefined);
    if (!result.ok) toast(result.error, 'error');
    else toast('Weiter geht’s – Pause beendet.');
  };

  const handleClockOut = () => {
    const result = clockOut();
    if (!result.ok) toast(result.error, 'error');
    else toast('Ausgestempelt – Feierabend!');
  };

  // Hero-Timer
  const heroSeconds = active ? rawEntrySeconds(active, nowMs) : todayStats.workSeconds;
  const heroCaption = active
    ? `seit ${formatClock(active.start)} Uhr · heute insgesamt ${formatDuration(todayStats.workSeconds)}`
    : todayStats.workSeconds > 0
      ? 'heute insgesamt gearbeitet'
      : activeProjects.length === 0
        ? studioAccess
          ? 'startklar – lege zuerst dein eigenes Projekt an'
          : 'startklar – stempel einfach mit „Ohne Projekt“'
        : 'noch keine Zeit heute erfasst';

  const statusPill = active
    ? active.type === 'work'
      ? { label: 'Arbeit läuft', tone: 'live' }
      : { label: 'Pause läuft', tone: 'pause' }
    : { label: format(today, 'EEEE', { locale: de }), tone: 'idle' };

  const firstName = firstNameOf(state.settings.name || user?.name || '');
  const greeting = greetingFor(today);
  const nextAbsence = upcomingAbsences[0] ?? null;
  const nextAbsenceDays = nextAbsence ? workingDaysBetween(nextAbsence.startDate, nextAbsence.endDate, state.settings) : 0;
  const nextPendingRequest = pendingVacationRequests[0] ?? null;
  const nextPendingRequestDays = nextPendingRequest
    ? workingDaysBetween(nextPendingRequest.startDate, nextPendingRequest.endDate, state.settings)
    : 0;
  const furtherPendingRequests = Math.max(0, pendingVacationRequests.length - 1);
  const nextAbsenceActive = nextAbsence ? nextAbsence.startDate <= todayK && nextAbsence.endDate >= todayK : false;
  const nextAbsenceStartsIn = nextAbsence
    ? differenceInCalendarDays(new Date(`${nextAbsence.startDate}T00:00:00`), today)
    : 0;
  const nextAbsenceWhen = nextAbsenceActive
    ? 'läuft gerade'
    : nextAbsenceStartsIn === 0
      ? 'heute'
      : nextAbsenceStartsIn === 1
        ? 'morgen'
        : `in ${nextAbsenceStartsIn} Tagen`;

  return (
    <div className="page page--home">
      <PageHeader
        eyebrow="Dein Tag"
        title={
          firstName ? (
            <>
              {greeting}, <em>{firstName}.</em>
            </>
          ) : (
            <>
              {greeting}, <em>willkommen.</em>
            </>
          )
        }
        subtitle={
          <>
            {formatDateLong(today)} · KW {getISOWeek(today)}
          </>
        }
        actions={
          <button
            type="button"
            className="btn btn--soft"
            onClick={() => {
              setEditEntry(null);
              setEntryModalOpen(true);
            }}
          >
            <Plus size={17} aria-hidden="true" />
            Zeit nachtragen
          </button>
        }
      />

      <div className="home-hero">
        <section className={`clock-card ${active ? 'is-active' : ''}`} aria-label="Stempeluhr">
          <div className="clock-card__pattern" aria-hidden="true" />
          <div className="clock-card__ring clock-card__ring--one" aria-hidden="true" />
          <div className="clock-card__ring clock-card__ring--two" aria-hidden="true" />

          <div className="clock-card__top">
            <span className={`clock-status clock-status--${statusPill.tone}`}>
              <span className="clock-status__dot" aria-hidden="true" />
              {statusPill.label}
            </span>
            {active?.type === 'break' && <Coffee size={18} aria-hidden="true" />}
          </div>

          <div className="clock-card__timer" aria-live="off">
            {formatTimer(heroSeconds)}
          </div>
          <p className="clock-card__caption">{heroCaption}</p>

          <div className="clock-card__project">
            <span className="clock-card__project-label">
              {active?.type === 'break' ? 'Danach weiter mit' : active?.type === 'work' ? 'Aufgabe / Projekt (hier wechseln)' : 'Projekt'}
            </span>
            {activeProjects.length > 0 ? (
              <>
                <div className="clock-select-wrap">
                  <span
                    className="clock-select__dot"
                    style={{
                      backgroundColor: activeProject
                        ? getProjectColor(activeProject.color).hex
                        : selectedProjectId
                          ? getProjectColor(activeProjects.find((p) => p.id === selectedProjectId)?.color).hex
                          : '#9aa79f',
                    }}
                    aria-hidden="true"
                  />
                  <select
                    className="clock-select"
                    value={selectedProjectId}
                    onChange={(event) => handleSelectProject(event.target.value)}
                    aria-label="Projekt für die Stempeluhr"
                  >
                    <option value="">Ohne Projekt</option>
                    {activeProjects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="clock-select__chevron" size={15} aria-hidden="true" />
                </div>
                {studioAccess && (
                  <button
                    type="button"
                    className="clock-add-btn"
                    onClick={() => setProjectModalOpen(true)}
                    aria-label="Neues Projekt anlegen"
                    title="Neues Projekt anlegen"
                  >
                    <Plus size={16} aria-hidden="true" />
                  </button>
                )}
              </>
            ) : studioAccess ? (
              <button
                type="button"
                className="clock-select-wrap clock-select-wrap--link"
                onClick={() => setProjectModalOpen(true)}
              >
                <Plus size={15} aria-hidden="true" /> Eigenes Projekt anlegen
              </button>
            ) : (
              <span className="clock-card__project-empty">
                Ohne Projekt – die Kategorien legt die Studioleitung an.
              </span>
            )}
          </div>

          {projectNotice && !active && (
            <div className="clock-project-notice" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{projectNotice}</span>
            </div>
          )}

          {active?.type === 'work' && activeProjects.length > 0 && (
            <p className="clock-card__switch-hint">
              Projekt wechseln geht jederzeit: Der aktuelle Arbeitsblock wird gestoppt und direkt auf dem neuen Projekt fortgesetzt.
            </p>
          )}

          {clockCreditSeconds !== null && (
            <p className="clock-card__credit">
              <Clock size={14} aria-hidden="true" />
              <span>
                {clockProject?.name ?? 'Azubispot'}: Jeder Eintrag zählt automatisch{' '}
                {formatDuration(clockCreditSeconds)} Arbeitszeit – unabhängig von der gestempelten Dauer.
              </span>
            </p>
          )}

          <div className="clock-card__actions">
            {!active && activeProjects.length === 0 && studioAccess && (
              <>
                <button
                  type="button"
                  className="btn btn--accent btn--lg clock-action-main"
                  onClick={() => setProjectModalOpen(true)}
                >
                  <FolderPlus size={18} aria-hidden="true" />
                  Projekt anlegen
                </button>
                <button
                  type="button"
                  className="btn btn--on-dark btn--lg"
                  onClick={() => {
                    setEditEntry(null);
                    setEntryModalOpen(true);
                  }}
                >
                  <Plus size={18} aria-hidden="true" />
                  Nachtragen
                </button>
              </>
            )}
            {!active && (activeProjects.length > 0 || !studioAccess) && (
              <>
                <button type="button" className="btn btn--accent btn--lg clock-action-main" onClick={handleClockIn}>
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                  Arbeit starten
                </button>
                <button
                  type="button"
                  className="btn btn--on-dark btn--lg"
                  onClick={() => {
                    setEditEntry(null);
                    setEntryModalOpen(true);
                  }}
                >
                  <Plus size={18} aria-hidden="true" />
                  Nachtragen
                </button>
              </>
            )}
            {active?.type === 'work' && (
              <>
                <button type="button" className="btn btn--lime btn--lg clock-action-main" onClick={handleStartBreak}>
                  <Coffee size={18} aria-hidden="true" />
                  Pause beginnen
                </button>
                <button type="button" className="btn btn--on-dark btn--lg" onClick={handleClockOut}>
                  <LogOut size={18} aria-hidden="true" />
                  Ausstempeln
                </button>
              </>
            )}
            {active?.type === 'break' && (
              <>
                <button type="button" className="btn btn--lime btn--lg clock-action-main" onClick={handleResumeWork}>
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                  Weiterarbeiten
                </button>
                <button type="button" className="btn btn--on-dark btn--lg" onClick={handleClockOut}>
                  <LogOut size={18} aria-hidden="true" />
                  Ausstempeln
                </button>
              </>
            )}
          </div>
        </section>

        <section className="card today-card" aria-label="Tagesübersicht">
          <header className="today-card__head">
            <div>
              <p className="card-kicker">Heute</p>
              <h2 className="today-card__date">{format(today, 'd. MMMM', { locale: de })}</h2>
            </div>
            {todayStats.absenceType ? (
              <AbsenceBadge type={todayStats.absenceType} />
            ) : (
              <span className="today-card__dow">{format(today, 'EEEE', { locale: de })}</span>
            )}
          </header>

          <div className="today-card__main">
            <ProgressRing
              progress={progress}
              size={138}
              stroke={11}
              color="var(--cobalt)"
              ariaLabel={`Tagesfortschritt: ${percent} Prozent`}
            >
              <span className="ring__value">{ringMain}</span>
              <span className="ring__sub">{ringSub}</span>
            </ProgressRing>
            <div className="today-card__copy">
              <p className="today-card__status">{statusLine}</p>
              <p className="today-card__hint">{hintLine}</p>
            </div>
          </div>

          <div className="today-stats">
            <div className="today-stat">
              <span className="today-stat__icon today-stat__icon--pine" aria-hidden="true">
                <Clock size={16} />
              </span>
              <div>
                <span className="today-stat__label">Arbeitszeit</span>
                <strong className="today-stat__value">{formatDuration(todayStats.workSeconds)}</strong>
              </div>
            </div>
            <div className="today-stat">
              <span className="today-stat__icon today-stat__icon--butter" aria-hidden="true">
                <Coffee size={16} />
              </span>
              <div>
                <span className="today-stat__label">Pausen</span>
                <strong className="today-stat__value">{formatDuration(todayStats.breakSeconds)}</strong>
              </div>
            </div>
            <div className="today-stat">
              <span className="today-stat__icon today-stat__icon--sky" aria-hidden="true">
                <Briefcase size={16} />
              </span>
              <div>
                <span className="today-stat__label">Soll</span>
                <strong className="today-stat__value">
                  {todayStats.absenceType && credited === 0 ? 'frei' : formatDuration(target)}
                </strong>
              </div>
            </div>
            <div className="today-stat">
              <span
                className={`today-stat__icon ${todayStats.saldoSeconds >= 0 ? 'today-stat__icon--mint' : 'today-stat__icon--rose'}`}
                aria-hidden="true"
              >
                {todayStats.saldoSeconds >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
              </span>
              <div>
                <span className="today-stat__label">Saldo</span>
                <strong
                  className={`today-stat__value ${todayStats.saldoSeconds > 0 ? 'is-positive' : todayStats.saldoSeconds < 0 ? 'is-negative' : ''}`}
                >
                  {formatSignedDuration(todayStats.saldoSeconds)}
                </strong>
              </div>
            </div>
          </div>
        </section>
      </div>

      <ProjectPlanCard />

      {ruleHints.length > 0 && (
        <div className="home-rule-hints" aria-live="polite" aria-label="Hinweise zu Arbeitszeit-Regeln">
          {ruleHints.map((hint) => (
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

      <div className="home-row home-row--charts">
        <section className="card week-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Wochenübersicht</p>
              <h2 className="card-title">Deine Woche</h2>
            </div>
            <div className="week-card__summary">
              <strong>{formatDuration(weekStats.workSeconds)}</strong>
              <span>
                {state.trackingStartDate
                  ? `von ${formatDuration(weekStats.targetSeconds)} Soll bis heute`
                  : 'starte mit deinem ersten Stempel'}
              </span>
            </div>
          </header>

          <WeekBars days={weekDays} todayKey={todayK} />

          <footer className="week-card__foot">
            <div className="week-foot-stat">
              <span>Saldo diese Woche</span>
              <strong className={weekStats.saldoSeconds >= 0 ? 'is-positive' : 'is-negative'}>
                {formatSignedDuration(weekStats.saldoSeconds)}
              </strong>
            </div>
            <div className="week-foot-stat">
              <span>Dieser Monat</span>
              <strong>{formatDuration(monthStats.workSeconds)}</strong>
            </div>
            <div className="week-foot-stat">
              <span>Saldo diesen Monat</span>
              <strong className={monthStats.saldoSeconds >= 0 ? 'is-positive' : 'is-negative'}>
                {formatSignedDuration(monthStats.saldoSeconds)}
              </strong>
            </div>
            <Link to="/berichte" className="text-link week-card__link">
              Bericht öffnen <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </footer>
        </section>

        <section className="card projects-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Projekte</p>
              <h2 className="card-title">Wo deine Zeit hingeht</h2>
            </div>
            <Link
              to={studioAccess ? '/projekte' : '/zeiten'}
              className="icon-btn icon-btn--soft"
              aria-label={studioAccess ? 'Alle Projekte ansehen' : 'Alle Zeiten ansehen'}
            >
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </header>

          {topProjects.length > 0 ? (
            <div className="project-mini-list">
              {topProjects.map(({ project, totals }) => {
                const color = getProjectColor(project.color);
                const weekSeconds = totals?.weekSeconds ?? 0;
                const share = weekTotalProjectWork > 0 ? weekSeconds / weekTotalProjectWork : 0;
                return (
                  <Link
                    key={project.id}
                    to={`/zeiten?projekt=${project.id}`}
                    className="project-mini"
                    aria-label={`${project.name}: ${formatDuration(weekSeconds)} diese Woche`}
                  >
                    <span
                      className="project-mini__badge"
                      style={{ backgroundColor: projectTint(color.hex, 18), color: projectInk(color.hex) }}
                      aria-hidden="true"
                    >
                      <FolderKanban size={17} />
                    </span>
                    <span className="project-mini__body">
                      <span className="project-mini__top">
                        <strong>{project.name}</strong>
                        <span className="project-mini__hours">{formatDuration(weekSeconds)}</span>
                      </span>
                      <span className="project-mini__meta">
                        {project.note || 'Ohne Notiz'} · diese Woche
                      </span>
                      <span className="project-mini__track" aria-hidden="true">
                        <span
                          className="project-mini__fill"
                          style={{ width: `${Math.max(share * 100, weekSeconds > 0 ? 5 : 0)}%`, backgroundColor: color.hex }}
                        />
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<FolderKanban size={22} />}
              title="Noch keine Projekte"
              description={
                studioAccess
                  ? 'Lege dein erstes Projekt selbst an – Kategorie, kurze Notiz und Farbe bestimmst du.'
                  : 'Die Studioleitung legt die Kategorien an. Deine Zeiten erfasst du trotzdem – wähle einfach „Ohne Projekt“.'
              }
              action={
                studioAccess ? (
                  <button type="button" className="btn btn--soft btn--sm" onClick={() => setProjectModalOpen(true)}>
                    <Plus size={15} aria-hidden="true" /> Eigenes Projekt anlegen
                  </button>
                ) : undefined
              }
            />
          )}
        </section>
      </div>

      {user && notifications.length > 0 && (
        <section className="card home-notif" aria-label="Benachrichtigungen">
          <header className="card-head">
            <div>
              <p className="card-kicker">Für dich</p>
              <h2 className="card-title">
                Benachrichtigungen{' '}
                {unreadNotifications > 0 && <span className="home-notif__count">{unreadNotifications}</span>}
              </h2>
            </div>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => setNotificationPanelOpen(true)}
            >
              <Bell size={15} aria-hidden="true" /> Alle anzeigen
            </button>
          </header>
          <div className="home-notif__list">
            {notifications.slice(0, 3).map((item) => (
              <Link
                key={item.id}
                to={item.link || '/abwesenheiten'}
                className={`home-notif__item ${item.readAt ? '' : 'is-unread'}`}
                onClick={() => {
                  void markNotificationRead(item.id);
                  if (item.requestId) window.dispatchEvent(new Event('stempel:vacations-updated'));
                }}
              >
                <span className={`notif-icon notif-icon--${notificationTone(item.type)}`} aria-hidden="true">
                  <NotificationIcon type={item.type} size={16} />
                </span>
                <span className="home-notif__body">
                  <strong>{item.title}</strong>
                  <span>{item.message}</span>
                </span>
                <span className="home-notif__time">{formatDateTime(item.createdAt)}</span>
                <ArrowRight size={15} className="home-notif__chev" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="home-row home-row--bottom">
        <section className="card recent-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Chronik</p>
              <h2 className="card-title">Letzte Einträge</h2>
            </div>
            <Link to="/zeiten" className="text-link">
              Alle Zeiten <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </header>

          {recentEntries.length > 0 ? (
            <div className="recent-list">
              {recentEntries.map((entry) => {
                const project = entry.projectId
                  ? state.projects.find((item) => item.id === entry.projectId) ?? null
                  : null;
                const color = project ? getProjectColor(project.color) : null;
                const dayKey = toDateKey(new Date(entry.start));
                const dayLabel =
                  dayKey === todayK
                    ? 'Heute'
                    : dayKey === toDateKey(addDays(today, -1))
                      ? 'Gestern'
                      : format(new Date(entry.start), 'EEE, d. MMM', { locale: de });
                const creditSeconds = entry.type === 'work' ? getProjectCreditSeconds(project) : null;
                const duration =
                  entry.type === 'break'
                    ? entrySeconds(entry, nowMs, state.settings.roundingMinutes)
                    : workEntrySeconds(
                        entry,
                        state.entries,
                        nowMs,
                        state.settings.roundingMinutes,
                        state.projects,
                      );
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="recent-row"
                    onClick={() => {
                      if (entry.type === 'break' && entry.linkedWorkId && entry.end !== null) {
                        const parentWork = state.entries.find(
                          (item) => item.id === entry.linkedWorkId && item.type === 'work',
                        );
                        if (parentWork) {
                          setEditEntry(parentWork);
                          setEntryModalOpen(true);
                          return;
                        }
                      }
                      setEditEntry(entry);
                      setEntryModalOpen(true);
                    }}
                  >
                    <span
                      className="recent-row__icon"
                      style={
                        color
                          ? { backgroundColor: projectTint(color.hex, 16), color: color.hex }
                          : { backgroundColor: 'var(--surface-3)', color: 'var(--ink-2)' }
                      }
                      aria-hidden="true"
                    >
                      <Briefcase size={17} />
                    </span>
                    <span className="recent-row__main">
                      <span className="recent-row__title">
                        {project?.name ?? 'Ohne Projekt'}
                        {entry.end === null && <span className="badge badge--live">läuft</span>}
                      </span>
                      <span className="recent-row__sub">
                        {entry.note || 'Arbeitszeit'} · {dayLabel}
                      </span>
                    </span>
                    <span className="recent-row__time">
                      {formatClock(entry.start)}–{entry.end ? formatClock(entry.end) : 'läuft'}
                    </span>
                    <span
                      className="recent-row__duration"
                      title={
                        creditSeconds !== null
                          ? `Automatisch ${formatDuration(creditSeconds)} Arbeitszeit pro Eintrag`
                          : undefined
                      }
                    >
                      {formatDuration(duration)}
                    </span>
                    <ChevronRight size={16} className="recent-row__chev" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<Clock size={22} />}
              title="Noch keine Zeiten erfasst"
              description="Starte oben die Stempeluhr oder trage eine Arbeitszeit nach."
              action={
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => {
                    setEditEntry(null);
                    setEntryModalOpen(true);
                  }}
                >
                  <Plus size={15} aria-hidden="true" /> Zeit nachtragen
                </button>
              }
            />
          )}
        </section>

        <section className="card upcoming-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Freie Tage</p>
              <h2 className="card-title">Demnächst</h2>
            </div>
            <Link
              to="/abwesenheiten"
              className="icon-btn icon-btn--soft"
              aria-label="Urlaub einreichen"
            >
              <Plus size={17} aria-hidden="true" />
            </Link>
          </header>

          {nextPendingRequest && (
            <div className="upcoming upcoming--pending">
              <div className="upcoming__top">
                <span className="badge badge--pending">In Bearbeitung</span>
                <span className="upcoming__when">wartet auf Entscheidung</span>
              </div>
              <p className="upcoming__dates">
                {formatDateRange(
                  new Date(`${nextPendingRequest.startDate}T00:00:00`),
                  new Date(`${nextPendingRequest.endDate}T00:00:00`),
                )}
              </p>
              <p className="upcoming__meta">
                Urlaub beantragt · {nextPendingRequestDays}{' '}
                {pluralize(nextPendingRequestDays, 'Arbeitstag', 'Arbeitstage')}
                {furtherPendingRequests > 0
                  ? ` · ${furtherPendingRequests} ${pluralize(furtherPendingRequests, 'weiterer Antrag', 'weitere Anträge')} in Bearbeitung`
                  : ''}
              </p>
              <p className="upcoming__note">
                Dein Antrag ist in Bearbeitung, bis er genehmigt oder abgelehnt wird.
                {nextPendingRequest.note ? ` Notiz: ${nextPendingRequest.note}` : ''}
              </p>
            </div>
          )}

          {nextAbsence ? (
            <div className={`upcoming ${nextAbsenceActive ? 'is-current' : ''}`}>
              <div className="upcoming__top">
                <AbsenceBadge type={nextAbsence.type} />
                <span className="upcoming__when">{nextAbsenceWhen}</span>
              </div>
              <p className="upcoming__dates">
                {formatDateRange(new Date(`${nextAbsence.startDate}T00:00:00`), new Date(`${nextAbsence.endDate}T00:00:00`))}
              </p>
              <p className="upcoming__meta">
                {nextAbsenceDays} {pluralize(nextAbsenceDays, 'Arbeitstag', 'Arbeitstage')}
              </p>
              <p className="upcoming__note">{nextAbsence.note || 'Keine Notiz hinterlegt.'}</p>
            </div>
          ) : (
            !nextPendingRequest && (
              <EmptyState
                compact
                icon={<Palmtree size={22} />}
                title="Freie Tage im Blick"
                description="Reiche deinen Urlaub ein – mit Bestätigung per E-Mail und Genehmigung."
              />
            )
          )}

          <div className="upcoming-card__foot">
            <Link to="/abwesenheiten" className="btn btn--soft btn--sm">
              <CalendarDays size={15} aria-hidden="true" />
              Alle Abwesenheiten
            </Link>
            <Link to="/abwesenheiten" className="btn btn--ghost btn--sm">
              <Plus size={15} aria-hidden="true" /> Urlaub einreichen
            </Link>
          </div>
        </section>
      </div>

      <EntryModal
        open={entryModalOpen}
        onClose={() => {
          setEntryModalOpen(false);
          setEditEntry(null);
        }}
        entry={editEntry}
        defaultProjectId={selectedProjectId || null}
      />
      <ProjectModal
        open={projectModalOpen}
        onClose={() => {
          setProjectModalOpen(false);
          setProjectModalFromStart(false);
        }}
        onSaved={(project) => {
          setManualProjectId(project.id);
          setProjectNotice(null);
          if (projectModalFromStart) {
            setProjectModalFromStart(false);
            const started = clockIn(project.id);
            if (started.ok) toast('Eingestempelt – leg los!');
            else toast(started.error, 'error');
          }
        }}
      />
    </div>
  );
}
