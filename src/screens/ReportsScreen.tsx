import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  ArrowRight,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Download,
  Euro,
  Minus,
  Printer,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AbsenceBadge } from '../components/AbsenceBadge';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ReportChart } from '../components/ReportChart';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { ABSENCE_LABELS } from '../lib/catalog';
import { downloadEntriesCsv } from '../lib/csv';
import {
  formatCurrency,
  formatDateShort,
  formatSignedDuration,
  formatDuration,
  pluralize,
} from '../lib/format';
import {
  canShiftPeriodForward,
  clampRangeToPeriod,
  formatDateRange,
  formatReportStamp,
  getPeriod,
  getPeriodBuckets,
  getProjectBreakdown,
  getRangeStats,
  shiftPeriod,
  toDateKey,
  todayKey,
  workingDaysBetween,
  type PeriodKind,
} from '../lib/time';

const PERIOD_TABS: Array<{ kind: PeriodKind; label: string }> = [
  { kind: 'week', label: 'Woche' },
  { kind: 'month', label: 'Monat' },
  { kind: 'quarter', label: 'Quartal' },
  { kind: 'year', label: 'Jahr' },
];

export function ReportsScreen() {
  const { state } = useApp();
  const { toast } = useToast();
  const now = useNow(30000);
  const nowMs = now.getTime();
  const today = new Date(nowMs);
  const todayK = todayKey(today);

  const [kind, setKind] = useState<PeriodKind>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());

  const period = getPeriod(kind, anchorDate);
  const currentPeriod = getPeriod(kind, today);
  const isCurrentPeriod = period.startKey === currentPeriod.startKey;
  const canGoNext = canShiftPeriodForward(kind, anchorDate, today);
  const rangeStats = getRangeStats(period.startKey, period.endKey, state, nowMs, true);
  const effectiveEndKey = rangeStats.effectiveEndKey;
  const buckets = getPeriodBuckets(period, state, nowMs);
  const breakdown = useMemo(
    () => getProjectBreakdown(rangeStats, state, nowMs),
    // rangeStats wird bei jedem Tick neu berechnet; die Abhängigkeiten unten decken alle Eingaben ab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, period.startKey, period.endKey, effectiveEndKey, nowMs],
  );

  const absenceRows = useMemo(() => {
    if (effectiveEndKey < period.startKey) return [];
    return state.absences
      .filter((absence) => absence.startDate <= effectiveEndKey && absence.endDate >= period.startKey)
      .map((absence) => {
        const clipped = clampRangeToPeriod(absence.startDate, absence.endDate, period.startKey, effectiveEndKey);
        return {
          absence,
          startKey: clipped.startKey,
          endKey: clipped.endKey,
          days: workingDaysBetween(clipped.startKey, clipped.endKey, state.settings),
        };
      })
      .sort((a, b) => (a.startKey < b.startKey ? -1 : 1));
  }, [state.absences, state.settings, period.startKey, effectiveEndKey]);

  const totalAbsenceDays = absenceRows.reduce((sum, row) => sum + row.days, 0);
  const absenceSummary =
    absenceRows.length > 0
      ? Array.from(new Set(absenceRows.map((row) => ABSENCE_LABELS[row.absence.type]))).join(', ')
      : 'Keine Abwesenheiten im Zeitraum';

  const daysWithWork = rangeStats.days.filter((day) => day.workSeconds > 0).length;
  const presenceSeconds = rangeStats.workSeconds + rangeStats.breakSeconds;
  const breakShare = presenceSeconds > 0 ? Math.round((rangeStats.breakSeconds / presenceSeconds) * 100) : 0;
  const csvEntriesCount = state.entries.filter((entry) => {
    const key = toDateKey(new Date(entry.start));
    return key >= period.startKey && key <= effectiveEndKey;
  }).length;
  const canExport = effectiveEndKey >= period.startKey && csvEntriesCount > 0;

  const reportDays = rangeStats.days.filter(
    (day) => day.workSeconds > 0 || day.breakSeconds > 0 || day.targetSeconds > 0 || day.absenceType !== null,
  );

  const handleExportCsv = () => {
    if (!canExport) {
      toast('Für diesen Zeitraum gibt es keine Einträge zum Exportieren.', 'info');
      return;
    }
    downloadEntriesCsv(state, period.startKey, effectiveEndKey, nowMs);
    toast(`CSV mit ${csvEntriesCount} ${pluralize(csvEntriesCount, 'Eintrag', 'Einträgen')} exportiert.`);
  };

  const handlePrint = () => {
    window.print();
  };

  const saldoTone = rangeStats.saldoSeconds >= 0 ? 'mint' : 'rose';
  const SaldoIcon = rangeStats.saldoSeconds > 0 ? TrendingUp : rangeStats.saldoSeconds < 0 ? TrendingDown : Minus;

  return (
    <div className="page page--reports">
      <div className="print-only print-head">
        <div className="print-head__brand">
          <strong>stempel.</strong>
          <span>Zeiterfassung</span>
        </div>
        <div className="print-head__title">
          <h1>Stundenzettel</h1>
          <p>
            {period.label} · {period.subLabel}
          </p>
        </div>
        <div className="print-head__meta">
          <span>{state.settings.name}</span>
          {state.settings.role && <span>{state.settings.role}</span>}
          <span>Erstellt am {formatReportStamp(today)}</span>
        </div>
      </div>

      <div className="no-print">
        <PageHeader
          eyebrow="Auswertung"
          title={
            <>
              Dein <em>Stundenzettel.</em>
            </>
          }
          subtitle="Arbeitszeit, Saldo, Projekte und Abwesenheiten – übersichtlich aufbereitet und druckfertig."
          actions={
            <>
              <button type="button" className="btn btn--soft" onClick={handleExportCsv} disabled={!canExport}>
                <Download size={17} aria-hidden="true" />
                CSV exportieren
              </button>
              <button type="button" className="btn btn--dark" onClick={handlePrint}>
                <Printer size={17} aria-hidden="true" />
                Drucken / PDF
              </button>
            </>
          }
        />

        <section className="card report-controls" aria-label="Zeitraum wählen">
          <div className="segmented segmented--tabs" role="tablist" aria-label="Zeitraumtyp">
            {PERIOD_TABS.map((tab) => (
              <button
                key={tab.kind}
                type="button"
                role="tab"
                aria-selected={kind === tab.kind}
                className={`segmented__btn ${kind === tab.kind ? 'is-active' : ''}`}
                onClick={() => setKind(tab.kind)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="period-nav">
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => setAnchorDate(shiftPeriod(kind, anchorDate, -1))}
              aria-label="Vorheriger Zeitraum"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <div className="period-nav__label">
              <strong>{period.label}</strong>
              <span>{period.subLabel}</span>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => setAnchorDate(shiftPeriod(kind, anchorDate, 1))}
              disabled={!canGoNext}
              aria-label="Nächster Zeitraum"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className="btn btn--ghost btn--sm report-controls__today"
            onClick={() => setAnchorDate(new Date())}
            disabled={isCurrentPeriod}
          >
            Heute
          </button>
        </section>

        <div className="report-stats">
          <div className="report-stat report-stat--coral">
            <div className="report-stat__head">
              <span className="report-stat__icon" aria-hidden="true">
                <Clock size={18} />
              </span>
              <span className="report-stat__label">Arbeitszeit</span>
            </div>
            <strong className="report-stat__value">{formatDuration(rangeStats.workSeconds)}</strong>
            <span className="report-stat__sub">
              {daysWithWork} {pluralize(daysWithWork, 'Tag', 'Tage')} mit Arbeitszeit
            </span>
          </div>

          <div className="report-stat report-stat--sky">
            <div className="report-stat__head">
              <span className="report-stat__icon" aria-hidden="true">
                <Target size={18} />
              </span>
              <span className="report-stat__label">{isCurrentPeriod ? 'Soll bis heute' : 'Soll im Zeitraum'}</span>
            </div>
            <strong className="report-stat__value">{formatDuration(rangeStats.targetSeconds)}</strong>
            <span className="report-stat__sub">
              {rangeStats.creditSeconds > 0
                ? `${formatDuration(rangeStats.creditSeconds)} anerkannt`
                : 'laut deinem Wochenplan'}
            </span>
          </div>

          <div className={`report-stat report-stat--${saldoTone}`}>
            <div className="report-stat__head">
              <span className="report-stat__icon" aria-hidden="true">
                <SaldoIcon size={18} />
              </span>
              <span className="report-stat__label">Saldo</span>
            </div>
            <strong className="report-stat__value">{formatSignedDuration(rangeStats.saldoSeconds)}</strong>
            <span className="report-stat__sub">
              {rangeStats.creditSeconds > 0 ? 'inkl. anerkannter Abwesenheit' : 'Arbeitszeit minus Soll'}
            </span>
          </div>

          <div className="report-stat report-stat--butter">
            <div className="report-stat__head">
              <span className="report-stat__icon" aria-hidden="true">
                <Coffee size={18} />
              </span>
              <span className="report-stat__label">Pausen</span>
            </div>
            <strong className="report-stat__value">{formatDuration(rangeStats.breakSeconds)}</strong>
            <span className="report-stat__sub">
              {presenceSeconds > 0 ? `${breakShare}% der Anwesenheit` : 'keine Pausen erfasst'}
            </span>
          </div>

          <div className="report-stat report-stat--lilac">
            <div className="report-stat__head">
              <span className="report-stat__icon" aria-hidden="true">
                <Euro size={18} />
              </span>
              <span className="report-stat__label">Umsatz</span>
            </div>
            <strong className="report-stat__value">{formatCurrency(breakdown.totalAmount)}</strong>
            <span className="report-stat__sub">
              {breakdown.totalAmount > 0 ? 'aus abrechenbaren Projekten' : 'keine Stundensätze hinterlegt'}
            </span>
          </div>

          <div className="report-stat report-stat--teal">
            <div className="report-stat__head">
              <span className="report-stat__icon" aria-hidden="true">
                <CalendarOff size={18} />
              </span>
              <span className="report-stat__label">Abwesenheit</span>
            </div>
            <strong className="report-stat__value">
              {totalAbsenceDays} {pluralize(totalAbsenceDays, 'Tag', 'Tage')}
            </strong>
            <span className="report-stat__sub">{absenceSummary}</span>
          </div>
        </div>
      </div>

      <section className="card report-chart-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Verlauf</p>
              <h2 className="card-title">Arbeitszeit im Zeitraum</h2>
            </div>
            <span className="report-chart-card__hint">Balken antippen oder mit der Maus überfahren für Details</span>
          </header>
          <ReportChart buckets={buckets} kind={kind} />
      </section>

      <div className="report-grid">
        <section className="card report-projects">
          <header className="card-head">
            <div>
              <p className="card-kicker">Verteilung</p>
              <h2 className="card-title">Nach Projekten</h2>
            </div>
            {breakdown.rows.length > 0 && (
              <span className="report-total-hours">{formatDuration(breakdown.totalSeconds)}</span>
            )}
          </header>

          {breakdown.rows.length > 0 ? (
            <>
              <div className="breakdown-list">
                {breakdown.rows.map((row) => (
                  <div key={row.projectId ?? 'none'} className="breakdown-row">
                    <div className="breakdown-row__top">
                      <span className="breakdown-row__dot" style={{ backgroundColor: row.color.hex }} aria-hidden="true" />
                      <div className="breakdown-row__name">
                        <strong>{row.name}</strong>
                        <small>
                          {row.client || (row.projectId ? 'Ohne Kunde' : 'Nicht zugeordnet')}
                          {row.hourlyRate ? ` · ${formatCurrency(row.hourlyRate)}/Std.` : ''}
                        </small>
                      </div>
                      <div className="breakdown-row__values">
                        <strong>{formatDuration(row.seconds)}</strong>
                        <small>
                          {Math.round(row.share * 100)}%
                          {row.amount > 0 ? ` · ${formatCurrency(row.amount)}` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="breakdown-row__track" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.max(row.share * 100, 2)}%`,
                          backgroundColor: row.color.hex,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {breakdown.totalAmount > 0 && (
                <footer className="breakdown-total">
                  <span>Gesamtumsatz im Zeitraum</span>
                  <strong>{formatCurrency(breakdown.totalAmount)}</strong>
                </footer>
              )}
            </>
          ) : (
            <EmptyState
              compact
              icon={<Target size={22} />}
              title="Noch keine Projektzeiten"
              description="Sobald du Arbeitszeit erfasst, siehst du hier die Verteilung nach Projekten."
            />
          )}
        </section>

        <section className="card report-absences">
          <header className="card-head">
            <div>
              <p className="card-kicker">Abwesenheiten</p>
              <h2 className="card-title">Freie Tage im Zeitraum</h2>
            </div>
            <Link to="/abwesenheiten" className="text-link no-print">
              Verwalten <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </header>

          {absenceRows.length > 0 ? (
            <div className="report-absence-list">
              {absenceRows.map(({ absence, startKey, endKey, days }) => (
                <div key={absence.id} className="report-absence">
                  <AbsenceBadge type={absence.type} />
                  <div className="report-absence__body">
                    <strong>
                      {startKey === endKey
                        ? formatDateShort(startKey)
                        : formatDateRange(new Date(`${startKey}T00:00:00`), new Date(`${endKey}T00:00:00`))}
                    </strong>
                    <span>
                      {days} {pluralize(days, 'Arbeitstag', 'Arbeitstage')}
                      {absence.note ? ` · ${absence.note}` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<CalendarOff size={22} />}
              title="Keine Abwesenheiten"
              description="In diesem Zeitraum sind keine Urlaubs-, Krank- oder Feiertage erfasst."
            />
          )}
        </section>
      </div>

      <section className="card report-days">
        <header className="card-head">
          <div>
            <p className="card-kicker">Stundenzettel</p>
            <h2 className="card-title">Tagesübersicht</h2>
          </div>
          <span className="report-days__hint">
            {period.label}
            {isCurrentPeriod ? ' · bis heute' : ''}
          </span>
        </header>

        {reportDays.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Datum</th>
                  <th scope="col" className="is-num">
                    Arbeitszeit
                  </th>
                  <th scope="col" className="is-num">
                    Pausen
                  </th>
                  <th scope="col" className="is-num">
                    Soll
                  </th>
                  <th scope="col" className="is-num">
                    Saldo
                  </th>
                  <th scope="col">Abwesenheit</th>
                </tr>
              </thead>
              <tbody>
                {reportDays.map((day) => (
                  <tr key={day.dateKey}>
                    <th scope="row">
                      <span className="data-table__date">
                        {format(day.date, 'EEE, dd.MM.', { locale: de })}
                      </span>
                      {day.dateKey === todayK && isCurrentPeriod && <span className="badge badge--live">heute</span>}
                    </th>
                    <td className="is-num is-strong">{formatDuration(day.workSeconds)}</td>
                    <td className="is-num">{formatDuration(day.breakSeconds)}</td>
                    <td className="is-num">
                      {day.absenceType && day.targetSeconds === 0 ? 'frei' : formatDuration(day.targetSeconds)}
                    </td>
                    <td
                      className={`is-num is-strong ${day.saldoSeconds > 0 ? 'is-positive' : day.saldoSeconds < 0 ? 'is-negative' : ''}`}
                    >
                      {formatSignedDuration(day.saldoSeconds)}
                    </td>
                    <td>{day.absenceType ? <AbsenceBadge type={day.absenceType} small /> : <span className="muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            compact
            icon={<Clock size={22} />}
            title="Noch keine Daten für diesen Zeitraum"
            description="Es gibt weder Arbeitszeiten noch Soll-Tage oder Abwesenheiten."
          />
        )}
      </section>

      <p className="print-only print-foot">
        Stempel · Zeiterfassung · {state.settings.name} · {period.label} · Erstellt am {formatReportStamp(today)} ·
        Alle Angaben ohne Gewähr.
      </p>

      <p className="report-note no-print">
        <Clock size={14} aria-hidden="true" />
        {period.startKey <= effectiveEndKey
          ? `Zeitraum für Berechnungen: ${formatDateRange(new Date(`${period.startKey}T00:00:00`), new Date(`${effectiveEndKey}T00:00:00`))}`
          : 'Dieser Zeitraum liegt in der Zukunft.'}
        {state.settings.roundingMinutes > 0
          ? ` · Arbeitsblöcke auf ${state.settings.roundingMinutes} Minuten gerundet`
          : ' · sekundengenaue Berechnung'}
      </p>
    </div>
  );
}
