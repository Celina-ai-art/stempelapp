import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Mail,
  Palmtree,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Trash2,
} from 'lucide-react';
import { ABSENCE_ICONS, AbsenceModal } from '../components/AbsenceModal';
import { ChefVacationInbox } from '../components/ChefVacationInbox';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { ABSENCE_LABELS } from '../lib/catalog';
import { formatDateTime, pluralize } from '../lib/format';
import {
  clampRangeToPeriod,
  formatDateRange,
  todayKey,
  workingDaysBetween,
} from '../lib/time';
import type { Absence, AbsenceType, Settings, VacationRequest } from '../types';

interface AbsenceRow {
  absence: Absence;
  days: number;
  yearDays: number;
}

interface RequestRow {
  request: VacationRequest;
  days: number;
  yearDays: number;
}

function countYearDays(
  absences: Absence[],
  type: AbsenceType | AbsenceType[],
  year: number,
  settings: Settings,
): number {
  const types = Array.isArray(type) ? type : [type];
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  return absences
    .filter(
      (absence) =>
        types.includes(absence.type) && absence.startDate <= yearEnd && absence.endDate >= yearStart,
    )
    .reduce((sum, absence) => {
      const clipped = clampRangeToPeriod(absence.startDate, absence.endDate, yearStart, yearEnd);
      return sum + workingDaysBetween(clipped.startKey, clipped.endKey, settings);
    }, 0);
}

function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

const REQUEST_STATUS_ORDER: Record<VacationRequest['status'], number> = {
  pending: 0,
  approved: 1,
  rejected: 2,
  withdrawn: 3,
};

function requestStatusBadge(status: VacationRequest['status']): { label: string; className: string } {
  switch (status) {
    case 'pending':
      return { label: 'In Bearbeitung', className: 'badge badge--pending' };
    case 'approved':
      return { label: 'Genehmigt', className: 'badge badge--mint' };
    case 'rejected':
      return { label: 'Abgelehnt', className: 'badge badge--rose' };
    case 'withdrawn':
      return { label: 'Zurückgezogen', className: 'badge badge--neutral' };
  }
}

function emailInfoFor(request: VacationRequest): { tone: 'ok' | 'warn'; text: string } | null {
  const status = request.emailStatus ?? {};
  if (request.status === 'pending') {
    const submittedSent = status.submitted === 'sent';
    const requestedSent = status.approvalRequested === 'sent';
    if (submittedSent && requestedSent) {
      return {
        tone: 'ok',
        text: `Bestätigung per E-Mail versendet · Genehmigungsanfrage an ${request.approverEmail} gesendet.`,
      };
    }
    if (submittedSent) {
      return {
        tone: 'warn',
        text: 'Bestätigung per E-Mail versendet · die Genehmigungsanfrage konnte nicht per E-Mail versendet werden.',
      };
    }
    return {
      tone: 'warn',
      text: 'E-Mail-Versand derzeit nicht eingerichtet – Bestätigung und Genehmigungsanfrage wurden nicht versendet.',
    };
  }
  if (request.status === 'approved') {
    return status.decision === 'sent'
      ? { tone: 'ok', text: `Genehmigung per E-Mail an ${request.employeeEmail} bestätigt.` }
      : {
          tone: 'warn',
          text: 'Genehmigt – die Bestätigungs-E-Mail wurde nicht versendet (E-Mail-Versand derzeit nicht eingerichtet).',
        };
  }
  if (request.status === 'rejected') {
    return status.decision === 'sent'
      ? { tone: 'ok', text: `Ablehnung per E-Mail an ${request.employeeEmail} mitgeteilt.` }
      : {
          tone: 'warn',
          text: 'Abgelehnt – die E-Mail-Benachrichtigung wurde nicht versendet (E-Mail-Versand derzeit nicht eingerichtet).',
        };
  }
  return null;
}

export function AbsencesScreen() {
  const {
    state,
    deleteAbsence,
    syncVacationRequests,
    withdrawVacationRequest,
    forgetVacationRequest,
  } = useApp();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const now = useNow(30000);
  const todayK = todayKey(now);
  const currentYear = now.getFullYear();

  const [year, setYear] = useState(currentYear);
  const [modalOpen, setModalOpen] = useState(false);
  const [editAbsence, setEditAbsence] = useState<Absence | null>(null);
  const [initialType, setInitialType] = useState<AbsenceType>('urlaub');
  const [deleteTarget, setDeleteTarget] = useState<Absence | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<VacationRequest | null>(null);
  const [forgetTarget, setForgetTarget] = useState<VacationRequest | null>(null);
  const [syncing, setSyncing] = useState(false);

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  const syncNow = async (showToast: boolean) => {
    const result = await syncVacationRequests();
    if (!showToast) return;
    if (!result.ok) toast(result.error, 'error');
    else if (result.data.changed > 0) toast('Antragsstatus wurde aktualisiert.');
    else toast('Alle Urlaubsanträge sind aktuell.', 'info');
  };

  useEffect(() => {
    void syncVacationRequests();
  }, [syncVacationRequests]);

  // Direktaufrufe aus „Mein Bereich“: /abwesenheiten?neu=urlaub bzw. ?neu=krank
  useEffect(() => {
    const neu = searchParams.get('neu');
    if (neu === 'urlaub' || neu === 'krank') {
      setEditAbsence(null);
      setInitialType(neu);
      setModalOpen(true);
      setYear(currentYear);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, currentYear]);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    await syncNow(true);
    setSyncing(false);
  };

  const rows = useMemo<AbsenceRow[]>(() => {
    return state.absences
      .filter(
        (absence) =>
          !absence.requestId && absence.startDate <= yearEnd && absence.endDate >= yearStart,
      )
      .map((absence) => {
        const clipped = clampRangeToPeriod(absence.startDate, absence.endDate, yearStart, yearEnd);
        return {
          absence,
          yearDays: workingDaysBetween(clipped.startKey, clipped.endKey, state.settings),
          days: workingDaysBetween(absence.startDate, absence.endDate, state.settings),
        };
      })
      .sort((a, b) => (a.absence.startDate < b.absence.startDate ? -1 : 1));
  }, [state.absences, state.settings, yearStart, yearEnd]);

  const requestRows = useMemo<RequestRow[]>(() => {
    return state.vacationRequests
      .filter((request) => request.startDate <= yearEnd && request.endDate >= yearStart)
      .map((request) => {
        const clipped = clampRangeToPeriod(request.startDate, request.endDate, yearStart, yearEnd);
        return {
          request,
          yearDays: workingDaysBetween(clipped.startKey, clipped.endKey, state.settings),
          days: workingDaysBetween(request.startDate, request.endDate, state.settings),
        };
      })
      .sort(
        (a, b) =>
          REQUEST_STATUS_ORDER[a.request.status] - REQUEST_STATUS_ORDER[b.request.status] ||
          (a.request.startDate < b.request.startDate ? -1 : 1),
      );
  }, [state.vacationRequests, state.settings, yearStart, yearEnd]);

  // Urlaubskonto: nur genehmigte Urlaubstage zählen; offene Anträge werden separat ausgewiesen.
  const vacationUsed = countYearDays(state.absences, 'urlaub', year, state.settings);
  const vacationPending = state.vacationRequests
    .filter(
      (request) =>
        request.status === 'pending' && request.startDate <= yearEnd && request.endDate >= yearStart,
    )
    .reduce((sum, request) => {
      const clipped = clampRangeToPeriod(request.startDate, request.endDate, yearStart, yearEnd);
      return sum + workingDaysBetween(clipped.startKey, clipped.endKey, state.settings);
    }, 0);
  const vacationEntitlement = state.settings.vacationDays;
  const vacationRemaining = vacationEntitlement - vacationUsed;
  const vacationProgress =
    vacationEntitlement > 0 ? Math.min(100, Math.round((vacationUsed / vacationEntitlement) * 100)) : 0;
  const sickDays = countYearDays(state.absences, 'krank', year, state.settings);
  const holidayDays = countYearDays(state.absences, 'feiertag', year, state.settings);
  const otherDays = countYearDays(state.absences, ['unbezahlt', 'sonstiges'], year, state.settings);
  const furtherDays = holidayDays + otherDays;

  const openRequest = () => {
    setEditAbsence(null);
    setInitialType('urlaub');
    setModalOpen(true);
  };

  const openDirectAbsence = () => {
    setEditAbsence(null);
    setInitialType('krank');
    setModalOpen(true);
  };

  const openEdit = (absence: Absence) => {
    setEditAbsence(absence);
    setInitialType(absence.type);
    setModalOpen(true);
  };

  const statusFor = (absence: Absence): { label: string; className: string } => {
    if (absence.endDate < todayK) return { label: 'Vergangen', className: 'badge badge--neutral' };
    if (absence.startDate <= todayK) return { label: 'Läuft gerade', className: 'badge badge--live' };
    return { label: 'Geplant', className: 'badge badge--sky' };
  };

  const handleWithdraw = async (request: VacationRequest) => {
    const result = await withdrawVacationRequest(request.id);
    if (!result.ok) {
      toast(result.error, 'error');
      return;
    }
    toast('Urlaubsantrag zurückgezogen.', 'info');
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
        subtitle="Urlaub einreichen, genehmigen lassen und den Überblick behalten – mit Bestätigung per E-Mail."
        actions={
          <>
            <button type="button" className="btn btn--soft" onClick={openDirectAbsence}>
              <Plus size={17} aria-hidden="true" />
              Abwesenheit
            </button>
            <button type="button" className="btn btn--primary" onClick={openRequest}>
              <Palmtree size={17} aria-hidden="true" />
              Urlaub einreichen
            </button>
          </>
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
            {vacationUsed} von {vacationEntitlement} {pluralize(vacationEntitlement, 'Tag', 'Tagen')} genehmigt
            {vacationPending > 0
              ? ` · ${vacationPending} ${pluralize(vacationPending, 'Tag', 'Tage')} in Bearbeitung`
              : ''}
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

      <ChefVacationInbox onChanged={() => void handleSync()} />

      <section className="card requests-card">
        <header className="card-head">
          <div>
            <p className="card-kicker">Urlaub</p>
            <h2 className="card-title">Anträge &amp; Genehmigungen</h2>
          </div>
          <div className="requests-card__actions">
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => void handleSync()}
              disabled={syncing || state.vacationRequests.length === 0}
              aria-label="Antragsstatus aktualisieren"
              title="Status aktualisieren"
            >
              <RefreshCw size={16} className={syncing ? 'spin' : undefined} aria-hidden="true" />
            </button>
            <span className="absence-list-card__count">
              {requestRows.length} {pluralize(requestRows.length, 'Antrag', 'Anträge')}
            </span>
          </div>
        </header>

        {requestRows.length > 0 ? (
          <div className="request-list">
            {requestRows.map(({ request, days }) => {
              const badge = requestStatusBadge(request.status);
              const emailInfo = emailInfoFor(request);
              const showApprovalFallback =
                request.status === 'pending' &&
                !request.ownerBound &&
                Boolean(request.approvalUrl) &&
                request.emailStatus?.approvalRequested !== 'sent';
              const decidedAtLabel =
                request.decidedAt && (request.status === 'approved' || request.status === 'rejected')
                  ? ` · ${request.status === 'approved' ? 'Genehmigt' : 'Abgelehnt'} am ${formatDateTime(request.decidedAt)}`
                  : '';
              return (
                <article key={request.id} className={`request-row request-row--${request.status}`}>
                  <span className="request-row__icon" aria-hidden="true">
                    <Palmtree size={20} />
                  </span>
                  <div className="request-row__main">
                    <div className="request-row__title">
                      <strong>Urlaub</strong>
                      <span className={badge.className}>{badge.label}</span>
                    </div>
                    <p className="request-row__dates">
                      <CalendarDays size={14} aria-hidden="true" />
                      {formatDateRange(parseDateKey(request.startDate), parseDateKey(request.endDate))}
                    </p>
                    {request.status === 'pending' && (
                      <p className="request-row__status">
                        <Clock size={14} aria-hidden="true" />
                        <span>
                          In Bearbeitung – wartet auf Genehmigung oder Ablehnung durch die Studioleitung.
                        </span>
                      </p>
                    )}
                    {request.note && <p className="request-row__note">{request.note}</p>}
                    <p className="request-row__meta">
                      Eingereicht am {formatDateTime(request.createdAt)}
                      {decidedAtLabel}
                    </p>
                    {request.status === 'rejected' && request.rejectionReason && (
                      <p className="request-row__rejection">Begründung: {request.rejectionReason}</p>
                    )}
                    {emailInfo && (
                      <p className={`request-row__email request-row__email--${emailInfo.tone}`}>
                        <Mail size={14} aria-hidden="true" />
                        <span>{emailInfo.text}</span>
                      </p>
                    )}
                    {showApprovalFallback && request.approvalUrl && (
                      <a href={request.approvalUrl} className="request-row__approval-link">
                        <ShieldCheck size={15} aria-hidden="true" />
                        Genehmigungslink öffnen <span>(E-Mail noch nicht versendet)</span>
                      </a>
                    )}
                    {request.status === 'pending' && request.ownerBound && (
                      <p className="request-row__owner-note">
                        <Lock size={13} aria-hidden="true" />
                        <span>
                          Nur die Studioleitung kann diesen Antrag genehmigen oder ablehnen – sie sieht ihn in ihrem
                          Bereich. Du musst nichts weiter tun.
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="request-row__aside">
                    <div className="request-row__days">
                      <strong>{days}</strong>
                      <span>{pluralize(days, 'Arbeitstag', 'Arbeitstage')}</span>
                    </div>
                    {request.status === 'pending' && request.manageToken && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => setWithdrawTarget(request)}
                      >
                        Zurückziehen
                      </button>
                    )}
                    {(request.status === 'rejected' || request.status === 'withdrawn') && (
                      <button
                        type="button"
                        className="icon-btn icon-btn--ghost icon-btn--danger"
                        onClick={() => setForgetTarget(request)}
                        aria-label="Antrag aus der Liste entfernen"
                        title="Aus der Liste entfernen"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            compact
            icon={<Palmtree size={24} />}
            title={`Noch keine Urlaubsanträge in ${year}`}
            description="Reiche deinen Urlaub ein – du bekommst eine Bestätigung per E-Mail und nach der Genehmigung eine weitere."
            action={
              <button type="button" className="btn btn--primary btn--sm" onClick={openRequest}>
                <Palmtree size={15} aria-hidden="true" /> Urlaub einreichen
              </button>
            }
          />
        )}
      </section>

      <section className="card absence-list-card">
        <header className="card-head">
          <div>
            <p className="card-kicker">Kalender</p>
            <h2 className="card-title">Krank, Feiertage &amp; Sonstiges {year}</h2>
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
            compact
            icon={<CalendarDays size={24} />}
            title="Keine weiteren Abwesenheiten"
            description="Krankheitstage, Feiertage oder unbezahlte freie Tage kannst du hier direkt eintragen."
            action={
              <button type="button" className="btn btn--soft btn--sm" onClick={openDirectAbsence}>
                <Plus size={15} aria-hidden="true" /> Abwesenheit eintragen
              </button>
            }
          />
        )}
      </section>

      <div className="absence-footnote">
        <p>
          <strong>So wird gerechnet:</strong> Urlaub wird als Antrag eingereicht und erst nach der Genehmigung als
          bezahlte Abwesenheit angerechnet – dein Tagessoll bleibt dann bestehen und gilt als erfüllt. Anträge in
          Bearbeitung werden noch nicht auf dein Urlaubskonto angerechnet. Krankheit und Feiertage werden direkt als bezahlte
          Abwesenheit gewertet; unbezahlte und sonstige Abwesenheiten setzen das Soll für den Zeitraum aus. Gezählt
          werden die Arbeitstage laut deinem Wochenplan.
        </p>
      </div>

      <AbsenceModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditAbsence(null);
        }}
        absence={editAbsence}
        initialType={initialType}
        defaultDate={defaultDate}
        onSaved={(absence) => {
          const savedYear = Number(absence.startDate.slice(0, 4));
          if (savedYear !== year) setYear(savedYear);
        }}
        onRequestSubmitted={(request) => {
          const savedYear = Number(request.startDate.slice(0, 4));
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

      <ConfirmDialog
        open={withdrawTarget !== null}
        onClose={() => setWithdrawTarget(null)}
        title="Urlaubsantrag zurückziehen?"
        message={
          withdrawTarget ? (
            <p>
              Dein Antrag für{' '}
              <strong>
                {formatDateRange(parseDateKey(withdrawTarget.startDate), parseDateKey(withdrawTarget.endDate))}
              </strong>{' '}
              wird zurückgezogen. Der Genehmigungslink verliert dann seine Gültigkeit.
            </p>
          ) : null
        }
        confirmLabel="Antrag zurückziehen"
        onConfirm={() => {
          const target = withdrawTarget;
          setWithdrawTarget(null);
          if (target) void handleWithdraw(target);
        }}
      />

      <ConfirmDialog
        open={forgetTarget !== null}
        onClose={() => setForgetTarget(null)}
        title="Antrag aus der Liste entfernen?"
        message={
          <p>
            Der {forgetTarget?.status === 'rejected' ? 'abgelehnte' : 'zurückgezogene'} Antrag wird nur aus deiner
            lokalen Liste entfernt. Es wird keine E-Mail versendet.
          </p>
        }
        confirmLabel="Aus Liste entfernen"
        onConfirm={() => {
          if (!forgetTarget) return;
          forgetVacationRequest(forgetTarget.id);
          toast('Antrag aus der Liste entfernt.', 'info');
        }}
      />
    </div>
  );
}
