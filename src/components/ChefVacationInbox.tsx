import { apiFetch } from '../lib/api';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Palmtree,
  RefreshCw,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState } from './EmptyState';
import { Modal } from './Modal';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateRange } from '../lib/time';
import type { VacationRequest } from '../types';

interface PendingResponse {
  ok?: boolean;
  requests?: VacationRequest[];
  error?: string;
}

function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

interface ChefVacationInboxProps {
  /** Wird nach einer Entscheidung aufgerufen (z. B. um lokale Listen zu aktualisieren). */
  onChanged?: () => void;
}

/**
 * Offene Urlaubsanträge des Teams – ausschließlich für die Studioleitung.
 * Mitarbeiter:innen sehen ihre eigenen Anträge nur als „In Bearbeitung“ und
 * können sie weder hier noch über den Genehmigungslink selbst freigeben.
 */
export function ChefVacationInbox({ onChanged }: ChefVacationInboxProps) {
  const { user } = useAuth();
  const { decideVacationRequest } = useApp();
  const { toast } = useToast();
  const isChef = user?.role === 'chef';

  const [items, setItems] = useState<VacationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<VacationRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<VacationRequest | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(
    async (manual = false) => {
      if (!isChef) return;
      if (manual) setRefreshing(true);
      try {
        const response = await apiFetch('/api/vacations?scope=pending', {
          headers: { Accept: 'application/json' },
        });
        const data = (await response.json().catch(() => null)) as PendingResponse | null;
        if (!response.ok || !data?.ok || !Array.isArray(data.requests)) {
          setError(data?.error || 'Offene Urlaubsanträge konnten nicht geladen werden.');
        } else {
          setItems(data.requests);
          setError(null);
        }
      } catch {
        setError('Der Server ist gerade nicht erreichbar. Bitte versuche es in einem Moment erneut.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isChef],
  );

  useEffect(() => {
    if (!isChef) return;
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [isChef, load]);

  if (!isChef) return null;

  const runDecision = async (item: VacationRequest, decision: 'approved' | 'rejected', rejectionReason?: string) => {
    if (busyId) return;
    setBusyId(item.id);
    setError(null);
    const result = await decideVacationRequest(item.id, decision, rejectionReason);
    setBusyId(null);
    if (!result.ok) {
      setError(result.error);
      toast(result.error, 'error');
      return;
    }
    setItems((current) => current.filter((request) => request.id !== item.id));
    toast(
      decision === 'approved'
        ? `Urlaub von ${item.employeeName} genehmigt – die Person wird in der App informiert.`
        : `Urlaubsantrag von ${item.employeeName} abgelehnt.`,
    );
    onChanged?.();
  };

  return (
    <section className="card chef-inbox" aria-label="Offene Urlaubsanträge im Team">
      <header className="card-head">
        <div className="chef-inbox__head">
          <span className="chef-inbox__icon" aria-hidden="true">
            <Palmtree size={20} />
          </span>
          <div>
            <p className="card-kicker">Nur für die Studioleitung</p>
            <h2 className="card-title">
              Offene Urlaubsanträge{' '}
              {items.length > 0 && <span className="chef-inbox__count">{items.length}</span>}
            </h2>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn--soft"
          onClick={() => void load(true)}
          disabled={refreshing}
          aria-label="Offene Urlaubsanträge aktualisieren"
          title="Aktualisieren"
        >
          <RefreshCw size={16} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
        </button>
      </header>

      <p className="chef-inbox__hint">
        <Clock size={14} aria-hidden="true" />
        <span>
          Anträge von Mitarbeiter:innen bleiben „In Bearbeitung“, bis du hier genehmigst oder ablehnst. Niemand kann den
          eigenen Urlaub selbst freigeben – auch die Studioleitung nicht.
        </span>
      </p>

      {error && (
        <div className="form-error chef-inbox__error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="chef-inbox__state">
          <RefreshCw size={18} className="spin" aria-hidden="true" />
          <p>Offene Anträge werden geladen …</p>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<CheckCircle2 size={22} />}
          title="Keine offenen Urlaubsanträge"
          description="Sobald jemand aus dem Team Urlaub einreicht, erscheint der Antrag hier zur Entscheidung."
        />
      ) : (
        <div className="chef-inbox__list">
          {items.map((item) => {
            const busy = busyId === item.id;
            return (
              <article key={item.id} className="chef-inbox__item">
                <div className="chef-inbox__main">
                  <div className="chef-inbox__title">
                    <strong>{item.employeeName || 'Unbekannt'}</strong>
                    <span className="badge badge--pending">In Bearbeitung</span>
                    {item.ownRequest && <span className="badge badge--sky">Dein Antrag</span>}
                  </div>
                  <p className="chef-inbox__dates">
                    <CalendarDays size={14} aria-hidden="true" />
                    {formatDateRange(parseKey(item.startDate), parseKey(item.endDate))}
                    <span className="chef-inbox__days">
                      · {item.workingDays} {item.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}
                    </span>
                  </p>
                  {item.note && <p className="chef-inbox__note">„{item.note}“</p>}
                </div>
                {item.ownRequest ? (
                  <p className="chef-inbox__own-note">
                    Eigener Antrag – eine andere Studioleitung muss entscheiden. Du kannst deinen Urlaub nicht selbst
                    genehmigen.
                  </p>
                ) : (
                  <div className="chef-inbox__actions">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => {
                        setReason('');
                        setRejectTarget(item);
                      }}
                      disabled={busy}
                    >
                      <X size={15} aria-hidden="true" /> Ablehnen
                    </button>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => setApproveTarget(item)}
                      disabled={busy}
                    >
                      {busy ? (
                        <RefreshCw size={15} className="spin" aria-hidden="true" />
                      ) : (
                        <Check size={15} aria-hidden="true" />
                      )}
                      {busy ? 'Wird gespeichert …' : 'Genehmigen'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={approveTarget !== null}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => {
          if (approveTarget) void runDecision(approveTarget, 'approved');
        }}
        tone="primary"
        title="Urlaubsantrag genehmigen?"
        confirmLabel="Urlaub genehmigen"
        message={
          approveTarget ? (
            <p>
              <strong>{approveTarget.employeeName}</strong> erhält Urlaub vom{' '}
              {formatDateRange(parseKey(approveTarget.startDate), parseKey(approveTarget.endDate))} (
              {approveTarget.workingDays} {approveTarget.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}). Der Urlaub
              wird danach als bezahlte Abwesenheit angerechnet.
            </p>
          ) : null
        }
      />

      <Modal
        open={rejectTarget !== null}
        onClose={() => {
          if (busyId) return;
          setRejectTarget(null);
        }}
        title="Urlaubsantrag ablehnen"
        subtitle={
          rejectTarget
            ? `${rejectTarget.employeeName} · ${formatDateRange(parseKey(rejectTarget.startDate), parseKey(rejectTarget.endDate))}`
            : undefined
        }
        size="sm"
      >
        <div className="chef-inbox__reject">
          <div className="form-field">
            <label className="form-label" htmlFor="chef-inbox-reason">
              Begründung <span className="form-optional">optional</span>
            </label>
            <textarea
              id="chef-inbox-reason"
              className="input textarea"
              rows={3}
              maxLength={280}
              placeholder="z. B. In diesem Zeitraum ist eine Kollegin bereits im Urlaub."
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busyId !== null}
              data-autofocus
            />
          </div>
          <div className="modal__footer">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setRejectTarget(null)}
              disabled={busyId !== null}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                if (!rejectTarget) return;
                const target = rejectTarget;
                setRejectTarget(null);
                void runDecision(target, 'rejected', reason);
              }}
              disabled={busyId !== null}
            >
              {busyId ? (
                <RefreshCw size={16} className="spin" aria-hidden="true" />
              ) : (
                <X size={16} aria-hidden="true" />
              )}
              {busyId ? 'Wird gespeichert …' : 'Ablehnung bestätigen'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
