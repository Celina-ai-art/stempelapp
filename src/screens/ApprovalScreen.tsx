import { apiFetch } from '../lib/api';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  Palmtree,
  RefreshCw,
  Send,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { BrandMark } from '../components/Logo';
import { formatDateTime } from '../lib/format';
import { formatDateRange } from '../lib/time';
import type { VacationRequest } from '../types';

function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function statusLabel(status: VacationRequest['status']): string {
  if (status === 'approved') return 'Genehmigt';
  if (status === 'rejected') return 'Abgelehnt';
  if (status === 'withdrawn') return 'Zurückgezogen';
  return 'In Bearbeitung';
}

export function ApprovalScreen() {
  const [searchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get('token') ?? '');
  const [request, setRequest] = useState<VacationRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'approved' | 'rejected' | null>(null);
  const [showReject, setShowReject] = useState(false);
  const [reason, setReason] = useState('');
  const [justDecided, setJustDecided] = useState<'approved' | 'rejected' | null>(null);
  // Kontogebundene Anträge darf nur die Studioleitung entscheiden (Server prüft mit).
  const [canDecide, setCanDecide] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      setError('Der Genehmigungslink enthält kein gültiges Token.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch(`/api/vacation-decision?token=${encodeURIComponent(token)}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.request) {
        setRequest(null);
        setError(data?.error || 'Der Urlaubsantrag konnte nicht geladen werden.');
        return;
      }
      setRequest(data.request);
      setCanDecide(data.canDecide !== false);
    } catch {
      setRequest(null);
      setError('Der Server ist gerade nicht erreichbar. Bitte versuche es in einem Moment erneut.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (decision: 'approved' | 'rejected') => {
    if (submitting) return;
    setSubmitting(decision);
    setError(null);
    try {
      const response = await apiFetch('/api/vacation-decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          token,
          decision,
          reason: decision === 'rejected' ? reason : undefined,
        }),
      });
      const data = await response.json().catch(() => null);
      if (data?.request) setRequest(data.request);
      if (!response.ok) {
        setError(data?.error || 'Die Entscheidung konnte nicht gespeichert werden.');
        return;
      }
      setJustDecided(decision);
    } catch {
      setError('Der Server ist gerade nicht erreichbar. Bitte versuche es erneut.');
    } finally {
      setSubmitting(null);
    }
  };

  const finalStatus = justDecided ?? (request && request.status !== 'pending' ? request.status : null);
  const employeeName = request?.employeeName?.trim() || 'Der Mitarbeiter';
  const decisionEmailStatus = request?.emailStatus?.decision;

  return (
    <div className="approval-page">
      <div className="approval-page__glow" aria-hidden="true" />
      <header className="approval-top">
        <Link to="/" className="approval-brand" aria-label="Stempel – Startseite">
          <BrandMark size={38} />
          <span className="approval-brand__word">
            stempel<span>.</span>
          </span>
        </Link>
        <span className="approval-top__tag">Urlaubsantrag</span>
      </header>

      <main className="approval-card card">
        {loading ? (
          <div className="approval-loading">
            <RefreshCw size={24} className="spin" aria-hidden="true" />
            <p>Urlaubsantrag wird geladen …</p>
          </div>
        ) : !request ? (
          <div className="approval-result">
            <span className="approval-result__icon approval-result__icon--rose" aria-hidden="true">
              <AlertCircle size={30} />
            </span>
            <p className="eyebrow">Link nicht verfügbar</p>
            <h1 className="approval-title">Das hat nicht funktioniert.</h1>
            <p className="approval-text">{error || 'Der Genehmigungslink ist ungültig oder abgelaufen.'}</p>
            <Link to="/" className="btn btn--soft">
              <ArrowLeft size={17} aria-hidden="true" /> Zur Stempel-App
            </Link>
          </div>
        ) : finalStatus ? (
          <div className="approval-result">
            <span
              className={`approval-result__icon ${
                finalStatus === 'approved'
                  ? 'approval-result__icon--mint'
                  : finalStatus === 'rejected'
                    ? 'approval-result__icon--rose'
                    : 'approval-result__icon--neutral'
              }`}
              aria-hidden="true"
            >
              {finalStatus === 'approved' ? (
                <CheckCircle2 size={32} />
              ) : finalStatus === 'rejected' ? (
                <XCircle size={32} />
              ) : (
                <Clock size={30} />
              )}
            </span>
            <p className="eyebrow">{statusLabel(finalStatus)}</p>
            <h1 className="approval-title">
              {finalStatus === 'approved'
                ? 'Urlaub genehmigt.'
                : finalStatus === 'rejected'
                  ? 'Urlaub abgelehnt.'
                  : 'Antrag zurückgezogen.'}
            </h1>
            <p className="approval-text">
              {finalStatus === 'approved'
                ? `Der Urlaubsantrag von ${employeeName} für ${formatDateRange(parseKey(request.startDate), parseKey(request.endDate))} ist genehmigt und wird in der Zeiterfassung berücksichtigt.`
                : finalStatus === 'rejected'
                  ? `Der Urlaubsantrag von ${employeeName} für ${formatDateRange(parseKey(request.startDate), parseKey(request.endDate))} wurde abgelehnt.`
                  : 'Dieser Urlaubsantrag wurde bereits zurückgezogen und kann nicht mehr genehmigt oder abgelehnt werden.'}
            </p>

            {finalStatus !== 'withdrawn' && (
              <div
                className={`approval-mail ${
                  decisionEmailStatus === 'sent' ? 'approval-mail--ok' : 'approval-mail--warn'
                }`}
              >
                <Mail size={17} aria-hidden="true" />
                <span>
                  {decisionEmailStatus === 'sent'
                    ? `Die Bestätigung wurde per E-Mail an ${request.employeeEmail} versendet.`
                    : decisionEmailStatus === 'failed'
                      ? 'Die Entscheidung wurde gespeichert, aber die Bestätigungs-E-Mail konnte nicht versendet werden.'
                      : `Die Entscheidung wurde gespeichert. Der E-Mail-Versand ist noch nicht eingerichtet – ${request.employeeEmail} wird in der App informiert.`}
                </span>
              </div>
            )}

            <Link to="/" className="btn btn--soft">
              <ArrowLeft size={17} aria-hidden="true" /> Zur Stempel-App
            </Link>
          </div>
        ) : (
          <>
            <div className="approval-head">
              <span className="approval-head__icon" aria-hidden="true">
                <Palmtree size={22} />
              </span>
              <div>
                <p className="eyebrow">Genehmigung erforderlich</p>
                <h1 className="approval-title">Urlaubsantrag prüfen</h1>
                <p className="approval-subtitle">
                  {request.employeeName} bittet um Genehmigung für{' '}
                  {formatDateRange(parseKey(request.startDate), parseKey(request.endDate))}.
                </p>
              </div>
            </div>

            <div className="approval-details">
              <div className="approval-detail">
                <span className="approval-detail__icon" aria-hidden="true">
                  <User size={17} />
                </span>
                <div>
                  <span>Mitarbeiter/in</span>
                  <strong>{request.employeeName}</strong>
                </div>
              </div>
              <div className="approval-detail">
                <span className="approval-detail__icon" aria-hidden="true">
                  <CalendarDays size={17} />
                </span>
                <div>
                  <span>Zeitraum</span>
                  <strong>
                    {formatDateRange(parseKey(request.startDate), parseKey(request.endDate))}
                  </strong>
                </div>
              </div>
              <div className="approval-detail">
                <span className="approval-detail__icon" aria-hidden="true">
                  <Clock size={17} />
                </span>
                <div>
                  <span>Arbeitstage</span>
                  <strong>
                    {request.workingDays} {request.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}
                  </strong>
                </div>
              </div>
              <div className="approval-detail">
                <span className="approval-detail__icon" aria-hidden="true">
                  <Send size={17} />
                </span>
                <div>
                  <span>Eingereicht am</span>
                  <strong>{formatDateTime(request.createdAt)}</strong>
                </div>
              </div>
            </div>

            {request.note && (
              <div className="approval-note">
                <span>Notiz von {request.employeeName}</span>
                <p>{request.note}</p>
              </div>
            )}

            {canDecide ? (
              <div className="approval-info">
                <Mail size={17} aria-hidden="true" />
                <p>
                  Nach deiner Entscheidung erhält <strong>{request.employeeEmail}</strong> automatisch eine Bestätigung
                  per E-Mail. Der Antrag wird anschließend in der Zeiterfassung berücksichtigt.
                </p>
              </div>
            ) : (
              <div className="approval-restricted" role="status">
                <span className="approval-restricted__icon" aria-hidden="true">
                  <Lock size={18} />
                </span>
                <div>
                  <strong>Nur die Studioleitung kann entscheiden</strong>
                  <p>
                    Dieser Antrag bleibt in Bearbeitung, bis die Studioleitung ihn genehmigt oder ablehnt. Sie sieht ihn
                    in ihrem Bereich unter „Offene Urlaubsanträge“ – Mitarbeiter:innen können ihren eigenen Urlaub nicht
                    freigeben.
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="form-error" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {!canDecide ? null : !showReject ? (
              <div className="approval-actions">
                <button
                  type="button"
                  className="btn btn--soft btn--lg"
                  onClick={() => setShowReject(true)}
                  disabled={submitting !== null}
                >
                  <X size={18} aria-hidden="true" /> Ablehnen
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--lg"
                  onClick={() => void decide('approved')}
                  disabled={submitting !== null}
                >
                  {submitting === 'approved' ? (
                    <RefreshCw size={18} className="spin" aria-hidden="true" />
                  ) : (
                    <Check size={18} aria-hidden="true" />
                  )}
                  {submitting === 'approved' ? 'Wird genehmigt …' : 'Urlaub genehmigen'}
                </button>
              </div>
            ) : (
              <div className="approval-reject">
                <div className="form-field">
                  <label className="form-label" htmlFor="approval-reason">
                    Begründung für die Ablehnung <span className="form-optional">optional</span>
                  </label>
                  <textarea
                    id="approval-reason"
                    className="input textarea"
                    rows={3}
                    maxLength={280}
                    placeholder="z. B. In diesem Zeitraum ist eine Kollegin bereits im Urlaub."
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    disabled={submitting !== null}
                  />
                </div>
                {error && (
                  <div className="form-error" role="alert">
                    <AlertCircle size={17} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}
                <div className="approval-actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--lg"
                    onClick={() => setShowReject(false)}
                    disabled={submitting !== null}
                  >
                    Zurück
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--lg"
                    onClick={() => void decide('rejected')}
                    disabled={submitting !== null}
                  >
                    {submitting === 'rejected' ? (
                      <RefreshCw size={18} className="spin" aria-hidden="true" />
                    ) : (
                      <XCircle size={18} aria-hidden="true" />
                    )}
                    {submitting === 'rejected' ? 'Wird abgelehnt …' : 'Ablehnung bestätigen'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <p className="approval-foot">
        Stempel · Zeiterfassung · Diese Seite ist nur über den persönlichen Link aus der Genehmigungs-E-Mail erreichbar.
      </p>
    </div>
  );
}
