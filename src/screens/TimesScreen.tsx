import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subMonths, subWeeks } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  Briefcase,
  Clock,
  Coffee,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { AbsenceBadge } from '../components/AbsenceBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { EntryModal } from '../components/EntryModal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { getProjectCreditSeconds } from '../lib/categories';
import {
  formatClock,
  formatDuration,
  formatDurationWords,
  formatSignedDuration,
} from '../lib/format';
import { getProjectColor, projectTint } from '../lib/palette';
import {
  getActiveEntry,
  getDayStats,
  getRangeStats,
  groupEntriesByDate,
  linkedBreakSecondsForWork,
  rawEntrySeconds,
  toDateKey,
  todayKey,
  workEntrySeconds,
} from '../lib/time';
import type { TimeEntry } from '../types';

type RangeFilter = 'thisMonth' | 'lastMonth' | 'thisWeek' | 'lastWeek' | 'all';

const RANGE_LABELS: Record<RangeFilter, string> = {
  thisMonth: 'Dieser Monat',
  lastMonth: 'Letzter Monat',
  thisWeek: 'Diese Woche',
  lastWeek: 'Letzte Woche',
  all: 'Alle Zeiten',
};

function rangeFor(filter: RangeFilter, entries: TimeEntry[], now: Date): { startKey: string; endKey: string } {
  switch (filter) {
    case 'thisMonth':
      return { startKey: toDateKey(startOfMonth(now)), endKey: toDateKey(endOfMonth(now)) };
    case 'lastMonth': {
      const previous = subMonths(now, 1);
      return { startKey: toDateKey(startOfMonth(previous)), endKey: toDateKey(endOfMonth(previous)) };
    }
    case 'thisWeek':
      return {
        startKey: toDateKey(startOfWeek(now, { weekStartsOn: 1 })),
        endKey: toDateKey(endOfWeek(now, { weekStartsOn: 1 })),
      };
    case 'lastWeek': {
      const previous = subWeeks(now, 1);
      return {
        startKey: toDateKey(startOfWeek(previous, { weekStartsOn: 1 })),
        endKey: toDateKey(endOfWeek(previous, { weekStartsOn: 1 })),
      };
    }
    case 'all': {
      const earliest = entries.reduce<string | null>((min, entry) => {
        const key = toDateKey(new Date(entry.start));
        return min === null || key < min ? key : min;
      }, null);
      const today = todayKey(now);
      return { startKey: earliest && earliest < today ? earliest : today, endKey: today };
    }
  }
}

export function TimesScreen() {
  const { state, clockOut, deleteEntry } = useApp();
  const { user } = useAuth();
  const { toast } = useToast();
  const canDeleteEntries = user?.role !== 'mitarbeiter';
  const now = useNow(1000);
  const nowMs = now.getTime();
  const todayK = todayKey(now);

  const [searchParams, setSearchParams] = useSearchParams();
  const projectParam = searchParams.get('projekt');
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('thisMonth');
  const [projectFilter, setProjectFilter] = useState<string>(projectParam ?? 'all');
  const [search, setSearch] = useState('');
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editEntry, setEditEntry] = useState<TimeEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TimeEntry | null>(null);

  useEffect(() => {
    if (projectParam) setProjectFilter(projectParam);
  }, [projectParam]);

  const active = getActiveEntry(state.entries);
  const projectMap = useMemo(() => new Map(state.projects.map((project) => [project.id, project])), [state.projects]);

  const range = rangeFor(rangeFilter, state.entries, now);
  const rangeStats = getRangeStats(range.startKey, range.endKey, state, nowMs, true);

  const trimmedSearch = search.trim().toLowerCase();

  const filteredEntries = useMemo(() => {
    return state.entries.filter((entry) => {
      const key = toDateKey(new Date(entry.start));
      if (key < range.startKey || key > range.endKey) return false;

      if (projectFilter !== 'all') {
        if (entry.type !== 'work') return false;
        if (projectFilter === 'none') {
          if (entry.projectId !== null) return false;
        } else if (entry.projectId !== projectFilter) {
          return false;
        }
      }

      if (trimmedSearch) {
        const project = entry.projectId ? projectMap.get(entry.projectId) : undefined;
        const haystack = [
          entry.note,
          project?.name ?? '',
          project?.note ?? '',
          entry.type === 'break' ? 'pause' : 'arbeit',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(trimmedSearch)) return false;
      }
      return true;
    });
    // range.startKey / range.endKey sind Strings und reichen als Abhängigkeiten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.entries, projectFilter, trimmedSearch, projectMap, range.startKey, range.endKey]);

  const groups = useMemo(() => groupEntriesByDate(filteredEntries), [filteredEntries]);
  const rounding = state.settings.roundingMinutes;

  const filteredWorkSeconds = filteredEntries
    .filter((entry) => entry.type === 'work')
    .reduce((sum, entry) => sum + workEntrySeconds(entry, state.entries, nowMs, rounding, state.projects), 0);
  const filteredBreakSeconds = filteredEntries
    .filter((entry) => entry.type === 'break')
    .reduce((sum, entry) => sum + rawEntrySeconds(entry, nowMs), 0);
  const filteredProjectCount = new Set(
    filteredEntries.filter((entry) => entry.type === 'work' && entry.projectId).map((entry) => entry.projectId),
  ).size;

  const fullView = projectFilter === 'all' && trimmedSearch === '';
  const showSaldo = fullView && rangeFilter !== 'all';
  const hasActiveFilters = rangeFilter !== 'thisMonth' || projectFilter !== 'all' || search.trim() !== '';

  const openNewEntry = () => {
    setEditEntry(null);
    setEntryModalOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    // Eine Pause aus derselben Maske (verknüpft mit einem Arbeitsblock) wird
    // gemeinsam mit ihrem Arbeitsblock bearbeitet.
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
  };

  const resetFilters = () => {
    setRangeFilter('thisMonth');
    setProjectFilter('all');
    setSearch('');
    if (projectParam) setSearchParams({}, { replace: true });
  };

  const handleProjectFilterChange = (value: string) => {
    setProjectFilter(value);
    if (value === 'all' || value === 'none') {
      if (projectParam) setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ projekt: value }, { replace: true });
    }
  };

  const handleStopActive = () => {
    const result = clockOut();
    if (!result.ok) toast(result.error, 'error');
    else toast('Laufender Eintrag beendet.');
  };

  return (
    <div className="page page--times">
      <PageHeader
        eyebrow="Chronik"
        title={
          <>
            Deine <em>Zeiten.</em>
          </>
        }
        subtitle="Jede Minute sauber erfasst – filtere, prüfe und passe deine Einträge an."
        actions={
          <button type="button" className="btn btn--primary" onClick={openNewEntry}>
            <Plus size={17} aria-hidden="true" />
            Zeit nachtragen
          </button>
        }
      />

      <section className="card filter-card" aria-label="Filter">
        <div className="filter-grid">
          <div className="form-field filter-search">
            <label className="form-label" htmlFor="times-search">
              Suche
            </label>
            <div className="input-wrap">
              <Search size={17} className="input-wrap__icon" aria-hidden="true" />
              <input
                id="times-search"
                type="search"
                className="input input--with-icon"
                placeholder="Kategorie oder Notiz …"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="times-project">
              Projekt
            </label>
            <select
              id="times-project"
              className="input select"
              value={projectFilter}
              onChange={(event) => handleProjectFilterChange(event.target.value)}
            >
              <option value="all">Alle Projekte</option>
              <option value="none">Ohne Projekt</option>
              {state.projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                  {project.archived ? ' (archiviert)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="times-range">
              Zeitraum
            </label>
            <select
              id="times-range"
              className="input select"
              value={rangeFilter}
              onChange={(event) => setRangeFilter(event.target.value as RangeFilter)}
            >
              {(Object.keys(RANGE_LABELS) as RangeFilter[]).map((key) => (
                <option key={key} value={key}>
                  {RANGE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-grid__action">
            <button
              type="button"
              className="btn btn--soft filter-reset"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              title="Filter zurücksetzen"
            >
              <RotateCcw size={16} aria-hidden="true" />
              Zurücksetzen
            </button>
          </div>
        </div>

        <div className="summary-strip">
          <div className="summary-item">
            <span className="summary-item__label">Arbeitszeit</span>
            <strong className="summary-item__value">{formatDuration(filteredWorkSeconds)}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Pausen</span>
            <strong className="summary-item__value">{formatDuration(filteredBreakSeconds)}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-item__label">Einträge</span>
            <strong className="summary-item__value">{filteredEntries.length}</strong>
          </div>
          {showSaldo ? (
            <div className="summary-item">
              <span className="summary-item__label">Saldo im Zeitraum</span>
              <strong
                className={`summary-item__value ${rangeStats.saldoSeconds > 0 ? 'is-positive' : rangeStats.saldoSeconds < 0 ? 'is-negative' : ''}`}
              >
                {formatSignedDuration(rangeStats.saldoSeconds)}
              </strong>
            </div>
          ) : (
            <div className="summary-item">
              <span className="summary-item__label">Projekte</span>
              <strong className="summary-item__value">{filteredProjectCount}</strong>
            </div>
          )}
        </div>
      </section>

      {groups.length === 0 ? (
        <section className="card times-empty">
          {state.entries.length === 0 ? (
            <EmptyState
              icon={<Clock size={26} />}
              title="Noch keine Zeiten erfasst"
              description="Starte die Stempeluhr auf der Heute-Seite oder trage deinen ersten Eintrag manuell nach."
              action={
                <button type="button" className="btn btn--primary" onClick={openNewEntry}>
                  <Plus size={17} aria-hidden="true" /> Erste Zeit nachtragen
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search size={26} />}
              title="Keine Einträge gefunden"
              description="Für diese Kombination aus Zeitraum, Projekt und Suche gibt es keine passenden Einträge."
              action={
                <button type="button" className="btn btn--soft" onClick={resetFilters}>
                  <RotateCcw size={16} aria-hidden="true" /> Filter zurücksetzen
                </button>
              }
            />
          )}
        </section>
      ) : (
        <div className="times-groups">
          {groups.map((group) => {
            const dayStats = getDayStats(group.dateKey, state, nowMs);
            const dayWork = dayStats.workSeconds;
            const dayBreak = group.entries
              .filter((entry) => entry.type === 'break')
              .reduce((sum, entry) => sum + rawEntrySeconds(entry, nowMs), 0);
            const date = new Date(`${group.dateKey}T00:00:00`);
            const isToday = group.dateKey === todayK;
            const dayTitle =
              group.dateKey === todayK
                ? 'Heute'
                : group.dateKey === toDateKey(new Date(nowMs - 86400000))
                  ? 'Gestern'
                  : format(date, 'EEEE', { locale: de });

            return (
              <section key={group.dateKey} className={`card day-group ${isToday ? 'is-today' : ''}`}>
                <header className="day-head">
                  <div className="day-head__date">
                    <span className="day-head__num" aria-hidden="true">
                      {format(date, 'd')}
                    </span>
                    <div>
                      <h2 className="day-head__title">{dayTitle}</h2>
                      <p className="day-head__sub">{format(date, 'd. MMMM yyyy', { locale: de })}</p>
                    </div>
                  </div>
                  <div className="day-head__meta">
                    {dayStats.absenceType && <AbsenceBadge type={dayStats.absenceType} small />}
                    <span className="day-chip">Arbeit {formatDuration(dayWork)}</span>
                    {dayBreak > 0 && <span className="day-chip day-chip--muted">Pause {formatDuration(dayBreak)}</span>}
                    {fullView && (
                      <span
                        className={`day-chip ${dayStats.saldoSeconds > 0 ? 'day-chip--pos' : dayStats.saldoSeconds < 0 ? 'day-chip--neg' : ''}`}
                      >
                        Saldo {formatSignedDuration(dayStats.saldoSeconds)}
                      </span>
                    )}
                  </div>
                </header>

                <div className="entry-list">
                  {group.entries.map((entry) => {
                    const isBreak = entry.type === 'break';
                    const isRunning = entry.end === null;
                    const project = entry.projectId ? projectMap.get(entry.projectId) ?? null : null;
                    const color = project ? getProjectColor(project.color) : null;
                    const linkedBreak = isBreak ? 0 : linkedBreakSecondsForWork(entry, state.entries);
                    const creditSeconds = isBreak ? null : getProjectCreditSeconds(project);
                    const duration = isBreak
                      ? rawEntrySeconds(entry, nowMs)
                      : workEntrySeconds(entry, state.entries, nowMs, rounding, state.projects);
                    return (
                      <article key={entry.id} className={`entry-row ${isBreak ? 'entry-row--break' : ''} ${isRunning ? 'is-running' : ''}`}>
                        <span
                          className="entry-row__icon"
                          style={
                            isBreak
                              ? { backgroundColor: 'var(--butter)', color: 'var(--butter-ink)' }
                              : color
                                ? { backgroundColor: projectTint(color.hex, 16), color: color.hex }
                                : { backgroundColor: 'var(--surface-3)', color: 'var(--ink-2)' }
                          }
                          aria-hidden="true"
                        >
                          {isBreak ? <Coffee size={18} /> : <Briefcase size={18} />}
                        </span>

                        <div className="entry-row__main">
                          <div className="entry-row__title-line">
                            <strong>{isBreak ? 'Pause' : project?.name ?? 'Ohne Projekt'}</strong>
                            {isRunning && <span className="badge badge--live">läuft</span>}
                            {!isBreak && creditSeconds !== null && (
                              <span
                                className="badge badge--neutral"
                                title={`${project?.name ?? 'Azubispot'}: Jeder Arbeitszeit-Eintrag zählt automatisch ${formatDuration(creditSeconds)} – unabhängig von der gestempelten Dauer.`}
                              >
                                {formatDurationWords(creditSeconds)} angerechnet
                              </span>
                            )}
                            {!isBreak && creditSeconds === null && linkedBreak > 0 && (
                              <span
                                className="badge badge--neutral"
                                title={`Netto-Arbeitszeit inkl. ${formatDuration(linkedBreak)} Pause`}
                              >
                                inkl. Pause
                              </span>
                            )}
                            {isBreak && !isRunning && entry.linkedWorkId && (
                              <span className="badge badge--neutral" title="Gehört zu einem Arbeitsblock und wird dort mitbearbeitet">
                                im Arbeitsblock
                              </span>
                            )}
                          </div>
                          <p className="entry-row__note">
                            {entry.note || (isBreak ? 'Unterbrechung' : project?.name || 'Arbeitszeit')}
                          </p>
                        </div>

                        <div className="entry-row__time">
                          <strong>
                            {formatClock(entry.start)} – {entry.end ? formatClock(entry.end) : 'jetzt'}
                          </strong>
                          <span
                            title={
                              creditSeconds !== null
                                ? `Automatisch ${formatDuration(creditSeconds)} Arbeitszeit pro Eintrag`
                                : linkedBreak > 0
                                  ? `Netto nach ${formatDuration(linkedBreak)} Pause`
                                  : undefined
                            }
                          >
                            {formatDuration(duration)}
                          </span>
                        </div>

                        <div className="entry-row__actions">
                          {isRunning && (
                            <button
                              type="button"
                              className="btn btn--lime btn--xs entry-row__stop"
                              onClick={handleStopActive}
                            >
                              <Square size={11} fill="currentColor" aria-hidden="true" />
                              Stoppen
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn icon-btn--ghost"
                            onClick={() => openEditEntry(entry)}
                            aria-label={isRunning ? 'Laufenden Eintrag bearbeiten' : 'Eintrag bearbeiten'}
                          >
                            <Pencil size={16} aria-hidden="true" />
                          </button>
                          {canDeleteEntries && (
                            <button
                              type="button"
                              className="icon-btn icon-btn--ghost icon-btn--danger"
                              onClick={() => setDeleteTarget(entry)}
                              aria-label="Eintrag löschen"
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {active && (
        <p className="times-live-note">
          <span className="status-dot status-dot--live" aria-hidden="true" />
          {active.type === 'work' ? 'Ein Arbeitseintrag läuft gerade.' : 'Eine Pause läuft gerade.'} Du kannst ihn oben
          direkt stoppen.
        </p>
      )}

      <EntryModal
        open={entryModalOpen}
        onClose={() => {
          setEntryModalOpen(false);
          setEditEntry(null);
        }}
        entry={editEntry}
      />

      {active && !canDeleteEntries && (
        <p className="times-live-note">Bei falsch gestempelten Zeiten hilft dir die Leitung – das Löschen von Stundeneinträgen ist nur der Studioleitung erlaubt.</p>
      )}

      <ConfirmDialog
        open={canDeleteEntries && deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={
          deleteTarget?.end === null
            ? 'Laufenden Eintrag löschen?'
            : deleteTarget?.type === 'work' &&
                state.entries.some((item) => item.type === 'break' && item.linkedWorkId === deleteTarget.id)
              ? 'Arbeitszeit inkl. Pause löschen?'
              : deleteTarget?.type === 'break' &&
                  deleteTarget.linkedWorkId &&
                  state.entries.some((item) => item.id === deleteTarget.linkedWorkId && item.type === 'work')
                ? 'Pause löschen?'
                : 'Eintrag löschen?'
        }
        message={
          deleteTarget ? (
            <p>
              Der {deleteTarget.type === 'work' ? 'Arbeitseintrag' : 'Pauseneintrag'} vom{' '}
              <strong>{format(new Date(deleteTarget.start), 'dd.MM.yyyy', { locale: de })}</strong> (
              {formatClock(deleteTarget.start)}–{deleteTarget.end ? formatClock(deleteTarget.end) : 'läuft'}) wird
              dauerhaft entfernt.
              {deleteTarget.type === 'work' &&
                state.entries.some((item) => item.type === 'break' && item.linkedWorkId === deleteTarget.id) &&
                ' Die zugehörige Pause wird ebenfalls gelöscht.'}
              {deleteTarget.type === 'break' &&
                deleteTarget.linkedWorkId &&
                state.entries.some((item) => item.id === deleteTarget.linkedWorkId && item.type === 'work') &&
                ' Der Arbeitsblock bleibt bestehen; die Pause wird aus ihm entfernt.'}{' '}
              Das lässt sich nicht rückgängig machen.
            </p>
          ) : null
        }
        confirmLabel="Eintrag löschen"
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteEntry(deleteTarget.id);
          toast('Eintrag gelöscht.');
        }}
      />
    </div>
  );
}
