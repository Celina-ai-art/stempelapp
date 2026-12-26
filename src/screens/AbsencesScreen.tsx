import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Palmtree,
  Pencil,
  Plus,
  Sparkles,
  Thermometer,
  Trash2,
} from 'lucide-react';
import { ABSENCE_ICONS, AbsenceModal } from '../components/AbsenceModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { ABSENCE_LABELS } from '../lib/catalog';
import { pluralize } from '../lib/format';
import { clampRangeToPeriod, formatDateRange, todayKey, workingDaysBetween } from '../lib/time';
import type { Absence, AbsenceType } from '../types';

interface AbsenceRow {
  absence: Absence;
  days: number;
  yearDays: number;
  clippedStart: string;
  clippedEnd: string;
}

function countYearDays(absences: Absence[], type: AbsenceType | AbsenceType[], year: number, settings: Parameters<typeof workingDaysBetween>[2]): number {
  const types = Array.isArray(type) ? type : [type];
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  return absences
    .filter((absence) => types.includes(absence.type) && absence.startDate <= yearEnd && absence.endDate >= yearStart)
    .reduce((sum, absence) => {
      const clipped = clampRangeToPeriod(absence.startDate, absence.endDate, yearStart, yearEnd);
      return sum + workingDaysBetween(clipped.startKey, clipped.endKey, settings);
    }, 0);
}

function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

export function AbsencesScreen() {
  const { state, deleteAbsence } = useApp();
  const { toast } = useToast();
  const now = useNow(60000);
  const todayK = todayKey(now);
  const currentYear = now.getFullYear();

  const [year, setYear] = useState(currentYear);
  const [modalOpen, setModalOpen] = useState(false);
  const [editAbsence, setEditAbsence] = useState<Absence | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Absence | null>(null);

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  const rows = useMemo<AbsenceRow[]>(() => {
    return state.absences
      .filter((absence) => absence.startDate <= yearEnd && absence.endDate >= yearStart)
      .map((absence) => {
        const clipped = clampRangeToPeriod(absence.startDate, absence.endDate, yearStart, yearEnd);
        return {
          absence,
          clippedStart: clipped.startKey,
          clippedEnd: clipped.endKey,
          yearDays: workingDaysBetween(clipped.startKey, clipped.endKey, state.settings),
          days: workingDaysBetween(absence.startDate, absence.endDate, state.settings),
        };
      })
      .sort((a, b) => (a.absence.startDate < b.absence.startDate ? -1 : 1));
  }, [state.absences, state.settings, yearStart, yearEnd]);

  const vacationUsed = countYearDays(state.absences, 'urlaub', year, state.settings);
  const vacationEntitlement = state.settings.vacationDays;
  const vacationRemaining = vacationEntitlement - vacationUsed;
  const vacationProgress =
    vacationEntitlement > 0 ? Math.min(100, Math.round((vacationUsed / vacationEntitlement) * 100)) : 0;
  const sickDays = countYearDays(state.absences, 'krank', year, state.settings);
  const holidayDays = countYearDays(state.absences, 'feiertag', year, state.settings);
  const otherDays = countYearDays(state.absences, ['unbezahlt', 'sonstiges'], year, state.settings);
  const furtherDays = holidayDays + otherDays;

  const openNew = () => {
    setEditAbsence(null);
    setModalOpen(true);
  };

  const openEdit = (absence: Absence) => {
    setEditAbsence(absence);
    setModalOpen(true);
  };

  const statusFor = (absence: Absence): { label: string; className: string } => {
    if (absence.endDate < todayK) return { label: 'Vergangen', className: 'badge badge--neutral' };
    if (absence.startDate <= todayK) return { label: 'Läuft gerade', className: 'badge badge--live' };
    return { label: 'Geplant', className: 'badge badge--sky' };
  };

  const defaultDate = year === currentYear ? todayK : `${year}-01-01`;

  return (
    <div className="page page--absences">
      <PageHeader
        eyebrow="Freie Tage"
        title={
          <>
            Zeit für <em>freie Tage.</em>
          </>
        }
        subtitle="Urlaub, Krankheit und Feiertage planen – dein Tagessoll bleibt dabei automatisch im Blick."
        actions={
          <button type="button" className="btn btn--primary" onClick={openNew}>
            <Plus size={17} aria-hidden="true" />
            Abwesenheit eintragen
          </button>
        }
      />

      <div className="year-nav" aria-label="Jahr wählen">
        <button
          type="button"
          className="icon-btn icon-btn--soft"
          onClick={() => setYear((value) => value - 1)}
          aria-label="Vorheriges Jahr"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <span className="year-nav__label">{year}</span>
        <button
          type="button"
          className="icon-btn icon-btn--soft"
          onClick={() => setYear((value) => value + 1)}
          aria-label="Nächstes Jahr"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        {year !== currentYear && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setYear(currentYear)}>
            Dieses Jahr
          </button>
        )}
      </div>

      <div className="absence-summary">
        <section className="abs-card abs-card--vacation" aria-label="Urlaubsübersicht">
          <div className="abs-card__head">
            <span className="abs-card__icon" aria-hidden="true">
              <Palmtree size={20} />
            </span>
            <span className="abs-card__label">Urlaub {year}</span>
          </div>
          <div className="abs-card__value-row">
            <strong className="abs-card__value">
              {vacationRemaining < 0
                ? `${Math.abs(vacationRemaining)} ${pluralize(Math.abs(vacationRemaining), 'Tag', 'Tage')} überzogen`
                : `${vacationRemaining} ${pluralize(vacationRemaining, 'Tag', 'Tage')} übrig`}
            </strong>
          </div>
          <div
            className={`abs-card__bar ${vacationRemaining < 0 ? 'is-over' : ''}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={vacationProgress}
            aria-label="Genutzter Urlaubsanspruch"
          >
            <span style={{ width: `${vacationProgress}%` }} />
          </div>
          <p className="abs-card__sub">
            {vacationUsed} von {vacationEntitlement} {pluralize(vacationEntitlement, 'Tag', 'Tagen')} verplant
          </p>
        </section>

        <section className="abs-card abs-card--sick" aria-label="Krankheitstage">
          <div className="abs-card__head">
            <span className="abs-card__icon" aria-hidden="true">
              <Thermometer size={20} />
            </span>
            <span className="abs-card__label">Krankheit</span>
          </div>
          <div className="abs-card__value-row">
            <strong className="abs-card__value">
              {sickDays} {pluralize(sickDays, 'Tag', 'Tage')}
            </strong>
          </div>
          <p className="abs-card__sub">
            {sickDays === 0 ? 'Keine Krankmeldungen in diesem Jahr.' : 'Als bezahlte Abwesenheit anerkannt.'}
          </p>
        </section>

        <section className="abs-card abs-card--other" aria-label="Weitere Abwesenheiten">
          <div className="abs-card__head">
            <span className="abs-card__icon" aria-hidden="true">
              <Sparkles size={20} />
            </span>
            <span className="abs-card__label">Feiertage &amp; Sonstiges</span>
          </div>
          <div className="abs-card__value-row">
            <strong className="abs-card__value">
              {furtherDays} {pluralize(furtherDays, 'Tag', 'Tage')}
            </strong>
          </div>
          <p className="abs-card__sub">
            {holidayDays} {pluralize(holidayDays, 'Feiertag', 'Feiertage')} · {otherDays}{' '}
            {pluralize(otherDays, 'sonstiger Tag', 'sonstige Tage')}
          </p>
        </section>
      </div>

      <section className="card absence-list-card">
        <header className="card-head">
          <div>
            <p className="card-kicker">Kalender</p>
            <h2 className="card-title">Deine Abwesenheiten {year}</h2>
          </div>
          <span className="absence-list-card__count">
            {rows.length} {pluralize(rows.length, 'Eintrag', 'Einträge')}
          </span>
        </header>

        {rows.length > 0 ? (
          <div className="absence-list">
            {rows.map(({ absence, days }) => {
              const Icon = ABSENCE_ICONS[absence.type];
              const status = statusFor(absence);
              return (
                <article key={absence.id} className={`absence-row absence-row--${absence.type}`}>
                  <span className="absence-row__icon" aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <div className="absence-row__main">
                    <div className="absence-row__title">
                      <strong>{ABSENCE_LABELS[absence.type]}</strong>
                      <span className={status.className}>{status.label}</span>
                    </div>
                    <p className="absence-row__dates">
                      <CalendarDays size={14} aria-hidden="true" />
                      {formatDateRange(parseDateKey(absence.startDate), parseDateKey(absence.endDate))}
                    </p>
                    {absence.note && <p className="absence-row__note">{absence.note}</p>}
                  </div>
                  <div className="absence-row__days">
                    <strong>{days}</strong>
                    <span>{pluralize(days, 'Arbeitstag', 'Arbeitstage')}</span>
                  </div>
                  <div className="absence-row__actions">
                    <button
                      type="button"
                      className="icon-btn icon-btn--ghost"
                      onClick={() => openEdit(absence)}
                      aria-label={`${ABSENCE_LABELS[absence.type]} bearbeiten`}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--ghost icon-btn--danger"
                      onClick={() => setDeleteTarget(absence)}
                      aria-label={`${ABSENCE_LABELS[absence.type]} löschen`}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarDays size={26} />}
            title={`Noch keine Abwesenheiten in ${year}`}
            description="Trage Urlaub, Krankheitstage oder Feiertage ein – sie werden bei deinem Soll automatisch berücksichtigt."
            action={
              <button type="button" className="btn btn--primary" onClick={openNew}>
                <Plus size={17} aria-hidden="true" /> Abwesenheit eintragen
              </button>
            }
          />
        )}
      </section>

      <div className="absence-footnote">
        <p>
          <strong>So wird gerechnet:</strong> Urlaub, Krankheit und Feiertage gelten als bezahlte Abwesenheit – dein
          Tagessoll bleibt bestehen und wird als erfüllt angerechnet. Unbezahlte und sonstige Abwesenheiten setzen das
          Soll für den Zeitraum aus. Gezählt werden die Arbeitstage laut deinem Wochenplan.
        </p>
      </div>

      <AbsenceModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditAbsence(null);
        }}
        absence={editAbsence}
        defaultDate={defaultDate}
        onSaved={(absence) => {
          const savedYear = Number(absence.startDate.slice(0, 4));
          if (savedYear !== year) setYear(savedYear);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Abwesenheit löschen?"
        message={
          deleteTarget ? (
            <p>
              <strong>{ABSENCE_LABELS[deleteTarget.type]}</strong> vom{' '}
              {formatDateRange(parseDateKey(deleteTarget.startDate), parseDateKey(deleteTarget.endDate))} wird
              entfernt. Das Tagessoll wird danach wieder normal berechnet.
            </p>
          ) : null
        }
        confirmLabel="Abwesenheit löschen"
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteAbsence(deleteTarget.id);
          toast('Abwesenheit gelöscht.');
        }}
      />
    </div>
  );
}
