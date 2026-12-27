import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ChevronDown,
  Landmark,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Palmtree,
  Pencil,
  Thermometer,
  Timer,
} from 'lucide-react';
import { AbsenceBadge } from '../components/AbsenceBadge';
import { AbsenceModal } from '../components/AbsenceModal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useNow } from '../hooks/useNow';
import {
  MONTH_NAMES,
  WEEKDAY_SHORT,
  absencesOnDay,
  buildMonthGrid,
  compactWorkHours,
  formatDayLong,
  monthKeyOfDate,
  monthKeyOfDateKey,
  monthLabel,
  parseMonthKey,
  pendingRequestsOnDay,
  shiftMonthKey,
} from '../lib/calendar';
import { ABSENCE_LABELS } from '../lib/catalog';
import { getProjectCreditSeconds } from '../lib/categories';
import {
  formatClock,
  formatDateNumeric,
  formatDuration,
  formatDurationWords,
  formatTimeRange,
  formatWeekdayShort,
  pluralize,
} from '../lib/format';
import { getProjectColor } from '../lib/palette';
import {
  actualWorkEntrySeconds,
  formatDateRange,
  getDayStats,
  rawEntrySeconds,
  toDateKey,
  workEntrySeconds,
} from '../lib/time';
import { countDaysInYear, getVacationSummary } from '../lib/personal';
import {
  BUNDESLAENDER,
  BUNDESLAND_NAMES,
  compactCodesLabel,
  computeStatutoryHolidays,
  describeHolidayScope,
  holidayAppliesToFilter,
  stateListForHoliday,
  type HolidayStateFilter,
  type StatutoryHoliday,
} from '../lib/holidays';
import type { Absence, AbsenceType, TimeEntry } from '../types';

function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function clampText(text: string, max = 70): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function breaksForWorkEntry(work: TimeEntry, entries: TimeEntry[], nowMs: number): TimeEntry[] {
  const workStart = Date.parse(work.start);
  const workEnd = work.end ? Date.parse(work.end) : nowMs;
  return entries
    .filter((entry) => {
      if (entry.type !== 'break') return false;
      if (entry.linkedWorkId === work.id) return true;
      if (entry.linkedWorkId) return false;
      const start = Date.parse(entry.start);
      return Number.isFinite(start) && start >= workStart && start < workEnd;
    })
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

interface DayModalState {
  type: AbsenceType;
  absence: Absence | null;
}

const HOLIDAY_FILTER_STORAGE = 'stempel.holiday-filter';
const HOLIDAY_VISIBLE_STORAGE = 'stempel.holidays-visible';

function readSavedHolidayFilter(): HolidayStateFilter {
  try {
    const raw = window.localStorage.getItem(HOLIDAY_FILTER_STORAGE);
    if (raw === 'ALL') return 'ALL';
    if (BUNDESLAENDER.some((b) => b.code === raw)) return raw as HolidayStateFilter;
  } catch {
    // localStorage optional
  }
  return 'ALL';
}

function readSavedShowHolidays(): boolean {
  try {
    return window.localStorage.getItem(HOLIDAY_VISIBLE_STORAGE) !== '0';
  } catch {
    return true;
  }
}

function holidayWeekday(iso: string): string {
  return formatWeekdayShort(iso);
}

export function CalendarScreen() {
  const { state, updateSettings } = useApp();
  const { user } = useAuth();
  const now = useNow(1000);
  const nowMs = now.getTime();
  const todayK = toDateKey(now);

  const [monthKey, setMonthKey] = useState(() => monthKeyOfDate(now));
  const [selectedKey, setSelectedKey] = useState(todayK);
  const [modal, setModal] = useState<DayModalState | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [holidayFilter, setHolidayFilter] = useState<HolidayStateFilter>(readSavedHolidayFilter);
  const [showHolidays, setShowHolidays] = useState<boolean>(readSavedShowHolidays);

  useEffect(() => {
    try {
      window.localStorage.setItem(HOLIDAY_FILTER_STORAGE, holidayFilter);
    } catch {
      // optional
    }
  }, [holidayFilter]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HOLIDAY_VISIBLE_STORAGE, showHolidays ? '1' : '0');
    } catch {
      // optional
    }
  }, [showHolidays]);

  const grid = useMemo(() => buildMonthGrid(monthKey, todayK), [monthKey, todayK]);

  const marks = useMemo(() => {
    const map = new Map<
      string,
      {
        stats: ReturnType<typeof getDayStats>;
        absences: Absence[];
        pending: boolean;
      }
    >();
    for (const day of grid) {
      map.set(day.dateKey, {
        stats: getDayStats(day.dateKey, state, nowMs),
        absences: absencesOnDay(state.absences, day.dateKey),
        pending: pendingRequestsOnDay(state.vacationRequests, day.dateKey).length > 0,
      });
    }
    return map;
    // nowMs aktualisiert laufende Timer; die übrigen Daten kommen aus dem Zustand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, state.entries, state.absences, state.vacationRequests, state.projects, state.settings, nowMs]);

  const selected = marks.get(selectedKey) ?? {
    stats: getDayStats(selectedKey, state, nowMs),
    absences: absencesOnDay(state.absences, selectedKey),
    pending: pendingRequestsOnDay(state.vacationRequests, selectedKey).length > 0,
  };
  const selectedPending = useMemo(
    () => pendingRequestsOnDay(state.vacationRequests, selectedKey),
    [state.vacationRequests, selectedKey],
  );
  const selectedStats = selected.stats;
  const dayAbsences = selected.absences;

  // Auswahl der Detailansicht zurücksetzen, sobald ein anderer Tag gewählt wird.
  useEffect(() => {
    setExpanded({});
  }, [selectedKey]);

  const projectById = useMemo(() => new Map(state.projects.map((project) => [project.id, project])), [state.projects]);

  const workRows = selectedStats.workEntries.map((entry) => {
    const project = entry.projectId ? projectById.get(entry.projectId) ?? null : null;
    const seconds = workEntrySeconds(
      entry,
      state.entries,
      nowMs,
      state.settings.roundingMinutes,
      state.projects,
    );
    const credit = getProjectCreditSeconds(project);
    return {
      entry,
      project,
      seconds,
      credit,
      breaks: breaksForWorkEntry(entry, state.entries, nowMs),
      running: entry.end === null,
    };
  });

  const openMonth = (nextMonthKey: string) => {
    setMonthKey(nextMonthKey);
    setSelectedKey((current) => {
      if (monthKeyOfDateKey(current) === nextMonthKey) return current;
      return nextMonthKey === monthKeyOfDate(new Date()) ? todayK : `${nextMonthKey}-01`;
    });
  };

  const goToMonth = (delta: number) => {
    openMonth(shiftMonthKey(monthKey, delta));
  };

  const goToToday = () => {
    setMonthKey(monthKeyOfDate(now));
    setSelectedKey(todayK);
  };

  const selectDay = (dateKey: string) => {
    setSelectedKey(dateKey);
    if (monthKeyOfDateKey(dateKey) !== monthKey) setMonthKey(monthKeyOfDateKey(dateKey));
  };

  const onMonthInput = (value: string) => {
    if (parseMonthKey(value)) openMonth(value);
  };

  const parsedMonth = parseMonthKey(monthKey) ?? { year: now.getFullYear(), month: now.getMonth() + 1 };
  const displayedMonthName = MONTH_NAMES[parsedMonth.month - 1];
  const displayedMonthDays = new Date(parsedMonth.year, parsedMonth.month, 0).getDate();
  const displayedYear = parsedMonth.year;
  // Gesetzliche Feiertage für das Raster (Randausgaben anderer Jahre mit abgedeckt)
  // und die Jahresübersicht unten.
  const yearHolidays = useMemo(() => {
    const all = computeStatutoryHolidays(displayedYear);
    return all.filter((holiday) => holidayAppliesToFilter(holiday, holidayFilter));
  }, [displayedYear, holidayFilter]);

  const detailHolidaysByDate = useMemo(() => {
    const map = new Map<string, StatutoryHoliday[]>();
    for (const y of [displayedYear - 1, displayedYear, displayedYear + 1]) {
      for (const holiday of computeStatutoryHolidays(y)) {
        if (!holidayAppliesToFilter(holiday, holidayFilter)) continue;
        const list = map.get(holiday.date);
        if (list) list.push(holiday);
        else map.set(holiday.date, [holiday]);
      }
    }
    return map;
  }, [displayedYear, holidayFilter]);

  const gridHolidaysByDate = useMemo(() => {
    if (showHolidays) return detailHolidaysByDate;
    return new Map<string, StatutoryHoliday[]>();
  }, [detailHolidaysByDate, showHolidays]);

  const selectedHolidays = detailHolidaysByDate.get(selectedKey) ?? [];

  // Jahresliste nach Monaten gruppiert
  const holidayGroups = useMemo(() => {
    const groups: { monthKey: string; label: string; items: StatutoryHoliday[] }[] = [];
    for (const holiday of yearHolidays) {
      const key = holiday.date.slice(0, 7);
      const existing = groups[groups.length - 1];
      if (existing && existing.monthKey === key) existing.items.push(holiday);
      else groups.push({ monthKey: key, label: monthLabel(key), items: [holiday] });
    }
    return groups;
  }, [yearHolidays]);

  const filterLabel =
    holidayFilter === 'ALL'
      ? 'Alle 16 Bundesländer'
      : `${BUNDESLAND_NAMES[holidayFilter]} (${holidayFilter})`;

  const vacation = getVacationSummary(state, displayedYear);
  const sickDays = countDaysInYear(state.absences, 'krank', displayedYear, state.settings);
  const holidayDays = countDaysInYear(state.absences, 'feiertag', displayedYear, state.settings);
  const otherDays = countDaysInYear(state.absences, ['unbezahlt', 'sonstiges'], displayedYear, state.settings);
  const vacationOver = vacation.open < 0;

  const activeRow = workRows.find((row) => row.running) ?? null;
  const standaloneBreaks = selectedStats.breakEntries.filter(
    (pause) => !workRows.some((row) => row.breaks.some((item) => item.id === pause.id)),
  );
  const selectedDate = parseKey(selectedKey);
  const tomorrowK = toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

  const runningSeconds = activeRow
    ? actualWorkEntrySeconds(activeRow.entry, state.entries, nowMs, state.settings.roundingMinutes)
    : 0;

  return (
    <div className="page page--calendar">
      <PageHeader
        eyebrow="Kalender"
        title={
          <>
            Urlaub, Krankheit &amp; <em>Zeiten</em> im Blick.
          </>
        }
        subtitle="Alle Urlaubs- und Krankheitstage auf einen Blick – Monat für Monat, so weit du willst. Tippe auf einen Tag, um Abwesenheiten einzutragen, die Stempeluhr zu sehen und Pausen nachzuschauen."
        actions={
          <button type="button" className="btn btn--soft" onClick={goToToday}>
            <CalendarDays size={16} aria-hidden="true" /> Heute
          </button>
        }
      />

      <div className="cal-year-overview">
        <p className="cal-year-overview__caption">
          Jahresübersicht {displayedYear}{' '}
          <span className="cal-year-overview__hint"> · Jahreszahlen für das Kalenderjahr des gewählten Monats</span>
        </p>
      <div className="cal-stats" aria-label={`Jahresübersicht ${displayedYear}`}>
        <section className="card cal-stat cal-stat--vacation" aria-label="Urlaubsübersicht">
          <div className="cal-stat__head">
            <span className="cal-stat__icon" aria-hidden="true">
              <Palmtree size={18} />
            </span>
            <span className="cal-stat__label">Urlaub {displayedYear}</span>
          </div>
          <strong className="cal-stat__value">
            {vacationOver
              ? `${Math.abs(vacation.open)} ${pluralize(Math.abs(vacation.open), 'Tag', 'Tage')} überzogen`
              : `${vacation.open} ${pluralize(vacation.open, 'Tag', 'Tage')} übrig`}
          </strong>
          <div
            className={`cal-stat__bar ${vacationOver ? 'is-over' : ''}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={vacation.progress}
            aria-label="Genutzter Urlaubsanspruch"
          >
            <span style={{ width: `${vacation.progress}%` }} />
          </div>
          <p className="cal-stat__sub">
            {vacation.used} von {vacation.entitlement} genehmigt
            {vacation.planned > 0 ? ` · ${vacation.planned} in Bearbeitung` : ''}
          </p>
        </section>

        <section className="card cal-stat cal-stat--sick" aria-label="Krankheitstage">
          <div className="cal-stat__head">
            <span className="cal-stat__icon" aria-hidden="true">
              <Thermometer size={18} />
            </span>
            <span className="cal-stat__label">Krankheit {displayedYear}</span>
          </div>
          <strong className="cal-stat__value">
            {sickDays} {pluralize(sickDays, 'Tag', 'Tage')}
          </strong>
          <p className="cal-stat__sub">
            {sickDays === 0
              ? 'Keine Krankmeldungen in diesem Jahr.'
              : 'Alle Krankmeldungen des Jahres als bezahlte Abwesenheit anerkannt.'}
          </p>
        </section>

        <section className="card cal-stat cal-stat--other" aria-label="Weitere Abwesenheiten">
          <div className="cal-stat__head">
            <span className="cal-stat__icon" aria-hidden="true">
              <Timer size={18} />
            </span>
            <span className="cal-stat__label">Weitere {displayedYear}</span>
          </div>
          <strong className="cal-stat__value">
            {holidayDays + otherDays} {pluralize(holidayDays + otherDays, 'Tag', 'Tage')}
          </strong>
          <p className="cal-stat__sub">
            {holidayDays} {pluralize(holidayDays, 'Feiertag', 'Feiertage')} · {otherDays}{' '}
            {pluralize(otherDays, 'sonstiger Tag', 'sonstige Tage')}
          </p>
        </section>
      </div>

      </div>

      <div className="cal-layout">
        <section className="card cal-card" aria-label={`Kalender ${monthLabel(monthKey)}`}>
          <header className="cal-toolbar">
            <div className="cal-toolbar__nav">
              <button
                type="button"
                className="icon-btn icon-btn--soft"
                onClick={() => goToMonth(-1)}
                aria-label="Vorheriger Monat"
                title="Vorheriger Monat"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <div className="cal-toolbar__month">
                <h2 className="cal-toolbar__title" aria-live="polite">
                  {displayedMonthName} <span className="cal-toolbar__year">{parsedMonth.year}</span>
                </h2>
                <p className="cal-toolbar__range">
                  1. – {displayedMonthDays}. {displayedMonthName} {parsedMonth.year}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn--soft"
                onClick={() => goToMonth(1)}
                aria-label="Nächster Monat"
                title="Nächster Monat"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
            <label className="cal-month-pick">
              <span className="cal-month-pick__label">Springen zu</span>
              <input
                type="month"
                className="input cal-month-input"
                value={monthKey}
                onChange={(event) => onMonthInput(event.target.value)}
                aria-label="Monat und Jahr auswählen"
              />
            </label>
          </header>

          <div className="cal-holiday-bar" aria-label="Gesetzliche Feiertage nach Bundesland">
            <label className="cal-holiday-bar__label" htmlFor="cal-holiday-state">
              <Landmark size={15} aria-hidden="true" /> Feiertage für
            </label>
            <select
              id="cal-holiday-state"
              className="input cal-holiday-bar__select"
              value={holidayFilter}
              onChange={(event) => {
                const next = event.target.value as HolidayStateFilter;
                setHolidayFilter(next);
                updateSettings({ ...state.settings, federalState: next });
              }}
            >
              <option value="ALL">Alle Bundesländer</option>
              {BUNDESLAENDER.map((state) => (
                <option key={state.code} value={state.code}>
                  {state.name} ({state.code})
                </option>
              ))}
            </select>
            <label className="cal-holiday-bar__toggle">
              <input
                type="checkbox"
                checked={showHolidays}
                onChange={(event) => setShowHolidays(event.target.checked)}
              />
              <span>Im Raster einblenden</span>
            </label>
            <p className="cal-holiday-bar__credit-hint">
              {holidayFilter === 'ALL'
                ? 'Bundesweite Feiertage werden automatisch mit 8 Std./Arbeitstag angerechnet.'
                : `${BUNDESLAND_NAMES[holidayFilter]}-Feiertage werden automatisch mit 8 Std./Arbeitstag angerechnet.`}
            </p>
          </div>

          <div className="cal-weekdays" aria-hidden="true">
            {WEEKDAY_SHORT.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="cal-grid">
            {grid.map((day) => {
              const mark = marks.get(day.dateKey);
              const stats = mark?.stats;
              const uniqueTypes = mark ? Array.from(new Set(mark.absences.map((absence) => absence.type))) : [];
              const pending = mark?.pending ?? false;
              const hasWork = (stats?.workSeconds ?? 0) > 0;
              const running = Boolean(stats?.activeEntry);
              const selectedDay = day.dateKey === selectedKey;
              const dayHolidays = gridHolidaysByDate.get(day.dateKey) ?? [];
              const labelParts = [formatDayLong(day.dateKey)];
              for (const holiday of dayHolidays) {
                labelParts.push(`${holiday.name} (${holiday.national ? 'Bundesweit' : compactCodesLabel(holiday, holidayFilter)})`);
              }
              if (mark && mark.absences.length > 0) {
                labelParts.push(
                  Array.from(new Set(mark.absences.map((absence) => ABSENCE_LABELS[absence.type]))).join(', '),
                );
              }
              if (pending) labelParts.push('Urlaub in Bearbeitung');
              if (running) labelParts.push('Stempeluhr läuft');
              if (hasWork && stats) labelParts.push(`${compactWorkHours(stats.workSeconds)} gearbeitet`);
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  data-date={day.dateKey}
                  className={[
                    'cal-day',
                    day.inMonth ? '' : 'is-outside',
                    day.isToday ? 'is-today' : '',
                    selectedDay ? 'is-selected' : '',
                    day.isWeekend ? 'is-weekend' : '',
                    running ? 'is-running' : '',
                    dayHolidays.length > 0 ? 'has-holiday' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => selectDay(day.dateKey)}
                  aria-label={labelParts.join(' · ')}
                  aria-pressed={selectedDay}
                >
                  <span className="cal-day__top">
                    <span className="cal-day__num">{day.day}</span>
                    {dayHolidays.length > 0 && (
                      <span className="cal-day__holiday-dot" aria-hidden="true" />
                    )}
                    {running && <span className="cal-day__live-dot" aria-hidden="true" />}
                  </span>
                  <span className="cal-day__bars" aria-hidden="true">
                    {uniqueTypes.map((type) => (
                      <i key={type} className={`cal-bar cal-bar--${type}`} />
                    ))}
                    {pending && <i className="cal-bar cal-bar--pending" />}
                  </span>
                  <span className={`cal-day__hours ${hasWork ? '' : 'is-empty'}`}>
                    {hasWork && stats ? compactWorkHours(stats.workSeconds) : '\u00a0'}
                  </span>
                  {dayHolidays.length > 0 && (
                    <span className="cal-day__holidays">
                      {dayHolidays.slice(0, 2).map((holiday) => (
                        <span
                          key={holiday.id}
                          className="cal-day__holiday"
                          title={`${holiday.name} – ${describeHolidayScope(holiday)}`}
                        >
                          <span className="cal-day__holiday-name">{holiday.shortName}</span>
                          <span className="cal-day__holiday-codes">
                            {compactCodesLabel(holiday, holidayFilter)}
                          </span>
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="cal-legend" aria-label="Legende">
            <span className="cal-legend__item">
              <i className="cal-bar cal-bar--urlaub" aria-hidden="true" /> Urlaub
            </span>
            <span className="cal-legend__item">
              <i className="cal-bar cal-bar--pending" aria-hidden="true" /> In Bearbeitung
            </span>
            <span className="cal-legend__item">
              <i className="cal-bar cal-bar--krank" aria-hidden="true" /> Krank
            </span>
            <span className="cal-legend__item">
              <i className="cal-bar cal-bar--feiertag" aria-hidden="true" /> Feiertag / Sonstiges
            </span>
            <span className="cal-legend__item">
              <span className="cal-day__holiday-dot" aria-hidden="true" /> Gesetzlicher Feiertag (Landesregelung)
            </span>
            <span className="cal-legend__item">
              <span className="cal-day__live-dot" aria-hidden="true" /> Stempeluhr läuft
            </span>
            <span className="cal-legend__item cal-legend__item--hours">Std. = gearbeitete Zeit</span>
          </div>
        </section>

        <aside className="card cal-day-card" aria-label="Tagesdetails">
          <header className="cal-day-card__head">
            <div>
              <p className="card-kicker">
                {selectedKey === todayK ? 'Heute' : selectedKey === tomorrowK ? 'Morgen' : 'Tagesdetails'}
              </p>
              <h2 className="cal-day-card__title">{formatDayLong(selectedKey)}</h2>
            </div>
            <span className="cal-day-card__date-badge" aria-hidden="true">
              {selectedDate.getDate()}
            </span>
          </header>

          {selectedHolidays.length > 0 && (
            <div className="cal-selected-holidays" aria-label="Gesetzliche Feiertage an diesem Tag">
              <p className="cal-selected-holidays__kicker">
                <Landmark size={14} aria-hidden="true" /> Gesetzliche Feiertage an diesem Tag
              </p>
              {selectedHolidays.map((holiday) => (
                <div key={holiday.id} className="cal-selected-holiday">
                  <div className="cal-selected-holiday__title">
                    <strong>{holiday.name}</strong>
                    {holiday.national && <span className="badge badge--mint">Bundesweit</span>}
                  </div>
                  <p className="cal-selected-holiday__scope">{describeHolidayScope(holiday)}</p>
                  {!holiday.national && (
                  <div className="cal-state-chips">
                    {stateListForHoliday(holiday).map((item) => (
                      <span
                        key={item.code}
                        className={`cal-state-chip ${item.regional ? 'is-regional' : ''}`}
                        title={item.regional ? `${BUNDESLAND_NAMES[item.code]}: ${item.note}` : BUNDESLAND_NAMES[item.code]}
                      >
                        {item.code}
                        {item.regional ? '*' : ''}
                      </span>
                    ))}
                  </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {(dayAbsences.length > 0 || selectedPending.length > 0) && (
            <div className="cal-absences">
              {dayAbsences.map((absence) => (
                <div key={absence.id} className={`cal-absence cal-absence--${absence.type}`}>
                  <div className="cal-absence__main">
                    <AbsenceBadge type={absence.type} small />
                    <p className="cal-absence__range">
                      {formatDateRange(parseKey(absence.startDate), parseKey(absence.endDate))}
                    </p>
                    {absence.note && <p className="cal-absence__note">{clampText(absence.note, 140)}</p>}
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => setModal({ type: absence.type, absence })}
                    aria-label={`${ABSENCE_LABELS[absence.type]} am ${formatDayLong(selectedKey)} bearbeiten`}
                  >
                    <Pencil size={13} aria-hidden="true" /> Bearbeiten
                  </button>
                </div>
              ))}
              {selectedPending.map((request) => (
                <div key={request.id} className="cal-absence cal-absence--pending">
                  <div className="cal-absence__main">
                    <span className="badge badge--pending">In Bearbeitung</span>
                    <p className="cal-absence__range">
                      {formatDateRange(parseKey(request.startDate), parseKey(request.endDate))} ·{' '}
                      {request.workingDays} {pluralize(request.workingDays, 'Arbeitstag', 'Arbeitstage')}
                    </p>
                    <p className="cal-absence__note">
                      Urlaubsantrag wartet auf Entscheidung der Studioleitung
                      {request.note ? ` · „${clampText(request.note, 100)}“` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeRow && (
            <div className="cal-running" role="status" aria-live="polite">
              <span className="cal-running__dot" aria-hidden="true" />
              <div>
                <strong>Stempeluhr läuft gerade</strong>
                <p>
                  {activeRow.project?.name ?? 'Ohne Projekt'} · seit {formatClock(activeRow.entry.start)} ·{' '}
                  <span className="cal-running__time">{formatDuration(runningSeconds)}</span> gearbeitet
                </p>
              </div>
            </div>
          )}

          {(workRows.length > 0 || selectedStats.breakEntries.length > 0 || selectedStats.creditSeconds > 0) && (
            <div className="cal-summary">
              <div>
                <span>Arbeitszeit</span>
                <strong>{formatDuration(selectedStats.workSeconds + selectedStats.creditSeconds)}</strong>
                {selectedStats.absenceType === 'urlaub' && selectedStats.creditSeconds > 0 ? (
                  <small>{formatDuration(selectedStats.creditSeconds)} Urlaub angerechnet</small>
                ) : selectedStats.statutoryHoliday && selectedStats.creditSeconds > 0 ? (
                  <small>{formatDuration(selectedStats.creditSeconds)} {selectedStats.statutoryHoliday.name} angerechnet</small>
                ) : selectedStats.absenceType === 'feiertag' && selectedStats.creditSeconds > 0 ? (
                  <small>{formatDuration(selectedStats.creditSeconds)} Feiertag angerechnet</small>
                ) : (
                  workRows.some((row) => row.credit !== null) && <small>inkl. Zeitgutschrift</small>
                )}
              </div>
              <div>
                <span>Pausen</span>
                <strong>
                  {selectedStats.breakSeconds > 0 ? formatDurationWords(selectedStats.breakSeconds) : 'Keine Pause'}
                </strong>
                <small>{selectedStats.breakEntries.length} erfasst</small>
              </div>
            </div>
          )}

          {workRows.length > 0 ? (
            <div className="cal-entries">
              <h3 className="cal-subtitle">
                Arbeitszeit <span>Antippen zeigt die Pausen</span>
              </h3>
              <div className="cal-entry-list">
                {workRows.map(({ entry, project, seconds, credit, breaks, running }) => {
                  const open = Boolean(expanded[entry.id]);
                  const color = project ? getProjectColor(project.color).hex : 'var(--ink-3)';
                  const breaksId = `cal-breaks-${entry.id}`;
                  return (
                    <div key={entry.id} className={`cal-entry ${open ? 'is-open' : ''}`}>
                      <button
                        type="button"
                        className="cal-entry__toggle"
                        onClick={() => setExpanded((current) => ({ ...current, [entry.id]: !current[entry.id] }))}
                        aria-expanded={open}
                        aria-controls={breaksId}
                      >
                        <span className="cal-entry__dot" style={{ backgroundColor: color }} aria-hidden="true" />
                        <span className="cal-entry__main">
                          <strong>{project?.name ?? 'Ohne Projekt'}</strong>
                          <small>
                            {formatTimeRange(entry.start, entry.end)}
                            {running ? ' · läuft' : ''}
                            {entry.note ? ` · ${clampText(entry.note, 48)}` : ''}
                          </small>
                        </span>
                        <span className="cal-entry__dur">
                          <strong>{formatDuration(seconds)}</strong>
                          {credit !== null && <small>{formatDuration(credit)} angerechnet</small>}
                        </span>
                        <ChevronDown size={16} className="cal-entry__chevron" aria-hidden="true" />
                      </button>
                      {open && (
                        <div className="cal-entry__breaks" id={breaksId}>
                          {breaks.length > 0 ? (
                            breaks.map((pause) => (
                              <p key={pause.id} className="cal-pause">
                                <Coffee size={14} aria-hidden="true" />
                                <span>
                                  Pause {formatTimeRange(pause.start, pause.end)}
                                  {pause.end === null ? ' (läuft)' : ''}
                                </span>
                                <strong>{formatDurationWords(rawEntrySeconds(pause, nowMs))}</strong>
                              </p>
                            ))
                          ) : (
                            <p className="cal-pause cal-pause--none">
                              <Coffee size={14} aria-hidden="true" />
                              <span>Keine Pause in diesem Arbeitsblock erfasst.</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {standaloneBreaks.length > 0 && (
                <div className="cal-standalone-breaks">
                  <h3 className="cal-subtitle">Weitere Pausen</h3>
                  {standaloneBreaks.map((pause) => (
                    <p key={pause.id} className="cal-pause">
                      <Coffee size={14} aria-hidden="true" />
                      <span>
                        Pause {formatTimeRange(pause.start, pause.end)}
                        {pause.end === null ? ' (läuft)' : ''}
                      </span>
                      <strong>{formatDurationWords(rawEntrySeconds(pause, nowMs))}</strong>
                    </p>
                  ))}
                </div>
              )}
              <Link to="/zeiten" className="text-link cal-entries__link">
                Alle Einträge unter „Zeiten“ ansehen <ChevronRight size={15} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            dayAbsences.length === 0 &&
            selectedPending.length === 0 &&
            !activeRow && (
              <p className="cal-empty-note">
                Für diesen Tag ist weder eine Abwesenheit noch eine Arbeitszeit erfasst. Trage unten eine Krankmeldung
                oder einen Urlaubsantrag ein – oder starte die Stempeluhr auf „Heute“.
              </p>
            )
          )}

          <div className="cal-actions">
            <button
              type="button"
              className="btn btn--soft"
              onClick={() => setModal({ type: 'krank', absence: null })}
            >
              <Thermometer size={16} aria-hidden="true" /> Krank eintragen
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setModal({ type: 'urlaub', absence: null })}
            >
              <Palmtree size={16} aria-hidden="true" /> Urlaub eintragen
            </button>
          </div>
          <p className="cal-actions__hint">
            {user?.role === 'mitarbeiter'
              ? 'Urlaub wird als Antrag an die Studioleitung geschickt und bleibt „In Bearbeitung“, bis sie entscheidet. Krankmeldungen werden direkt erfasst.'
              : 'Urlaub wird als Antrag eingereicht und bleibt „In Bearbeitung“, bis die Studioleitung entscheidet. Krankmeldungen werden direkt erfasst.'}
          </p>
        </aside>
      </div>

      <section className="card cal-holidays-list-card" aria-label={`Gesetzliche Feiertage ${displayedYear}`}>
        <header className="card-head cal-holidays-list__head">
          <div>
            <p className="card-kicker">Landesregelungen im Überblick</p>
            <h2 className="card-title">
              Gesetzliche Feiertage {displayedYear}{' '}
              <span className="employer-count">{yearHolidays.length}</span>
            </h2>
          </div>
          <span className="cal-holidays-list__filter">Für: {filterLabel}</span>
        </header>
        <p className="cal-holidays-list__intro">
          Alle gesetzlichen Feiertage Deutschlands mit Angabe des jeweiligen Bundeslandes. Angeklickt werden die
          Tage direkt im Kalender oben geöffnet. Kürzel mit <strong>*</strong> gelten nur in bestimmten Gemeinden bzw. Regionen
          des Bundeslandes (Hinweis steht im Text).
        </p>

        {yearHolidays.length === 0 ? (
          <p className="cal-holidays-list__empty">Für diese Auswahl sind keine Feiertage hinterlegt.</p>
        ) : (
          <div className="cal-holiday-groups">
            {holidayGroups.map((group) => (
              <div key={group.monthKey} className="cal-holiday-group">
                <h3 className="cal-holiday-group__title">{group.label}</h3>
                <div className="cal-holiday-group__rows">
                  {group.items.map((holiday) => (
                    <button
                      key={holiday.id}
                      type="button"
                      className={`cal-holiday-row ${selectedKey === holiday.date ? 'is-selected' : ''}`}
                      onClick={() => selectDay(holiday.date)}
                      aria-label={`${holidayWeekday(holiday.date)}, ${formatDateNumeric(holiday.date)}: ${holiday.name} – ${holiday.national ? 'Bundesweit' : describeHolidayScope(holiday)} ansehen`}
                    >
                      <span className="cal-holiday-row__date">
                        <strong>{formatDateNumeric(holiday.date).slice(0, 6)}</strong>
                        <small>{holidayWeekday(holiday.date)}</small>
                      </span>
                      <span className="cal-holiday-row__main">
                        <span className="cal-holiday-row__name">
                          <strong>{holiday.name}</strong>
                          {holiday.national && <span className="badge badge--mint">Bundesweit</span>}
                        </span>
                        <span className="cal-holiday-row__scope">{describeHolidayScope(holiday)}</span>
                      </span>
                      <span className="cal-state-chips cal-holiday-row__chips" aria-hidden="true">
                        {holiday.national ? (
                          <span className="cal-state-chip">16/16 Länder</span>
                        ) : (
                          stateListForHoliday(holiday).map((item) => (
                            <span key={item.code} className={`cal-state-chip ${item.regional ? 'is-regional' : ''}`}>
                              {item.code}
                              {item.regional ? '*' : ''}
                            </span>
                          ))
                        )}
                      </span>
                      <ChevronRight size={16} className="cal-holiday-row__arrow" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AbsenceModal
        open={modal !== null}
        onClose={() => setModal(null)}
        absence={modal?.absence ?? null}
        defaultDate={selectedKey}
        initialType={modal?.type ?? 'urlaub'}
      />
    </div>
  );
}

