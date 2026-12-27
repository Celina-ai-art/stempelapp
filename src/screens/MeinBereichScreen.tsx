import { apiFetch } from '../lib/api';
import { useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format, startOfWeek } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CalendarDays,
  ClipboardList,
  Coffee,
  KeyRound,
  LogOut,
  MessageCircle,
  Palmtree,
  Send,
  StickyNote,
  Thermometer,
  Timer,
  TrendingUp,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { ChefVacationInbox } from '../components/ChefVacationInbox';
import { EmptyState } from '../components/EmptyState';
import { BrandMark } from '../components/Logo';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import {
  formatDateMedium,
  formatDuration,
  formatSignedDuration,
  initialsOf,
  pluralize,
} from '../lib/format';
import {
  EMPLOYMENT_RULES,
  actualWorkSecondsForWeek,
  employmentRuleBullets,
  normalizeEmploymentType,
  vacationDaysHint,
  weekRuleHints,
  weeklyHoursOf,
  weeklyPlanHint,
} from '../lib/employment';
import {
  buildActivityLog,
  getPersonalStats,
  getVacationSummary,
  type ActivityEvent,
  type ActivityKind,
} from '../lib/personal';
import { canManageStudio } from '../lib/permissions';
import { formatDateRange, getDayStats, getRangeStats, toDateKey, todayKey } from '../lib/time';
import type { MessagesOverview, UserRole } from '../types';

function roleLabel(role: UserRole): string {
  return role === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in';
}

function chatTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (toDateKey(date) === toDateKey(now)) return format(date, 'HH:mm');
  return format(date, 'd. MMM', { locale: de });
}

function activityIcon(kind: ActivityKind) {
  switch (kind) {
    case 'work':
      return <Timer size={15} aria-hidden="true" />;
    case 'break':
      return <Coffee size={15} aria-hidden="true" />;
    case 'project':
      return <Briefcase size={15} aria-hidden="true" />;
    case 'absence':
      return <CalendarDays size={15} aria-hidden="true" />;
    case 'vacation':
      return <Palmtree size={15} aria-hidden="true" />;
    case 'message':
      return <MessageCircle size={15} aria-hidden="true" />;
  }
}

export function MeinBereichScreen() {
  const { state, syncVacationRequests } = useApp();
  const { user, unreadMessages, changePassword, logout, refreshAuth, refreshUnread, notifyMessagesChanged } =
    useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const now = useNow(30000);
  const nowMs = now.getTime();

  const [overview, setOverview] = useState<MessagesOverview | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [notePeerId, setNotePeerId] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteSending, setNoteSending] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const response = await apiFetch('/api/messages', { headers: { Accept: 'application/json' } });
      if (response.status === 401) {
        await refreshAuth();
        return;
      }
      if (!response.ok) return;
      const data = await response.json();
      if (data?.ok) {
        setOverview({ conversations: data.conversations ?? [], directory: data.directory ?? [] });
      }
    } catch {
      // Übersicht ist optional; die Seite bleibt nutzbar.
    }
  }, [refreshAuth]);

  useEffect(() => {
    void loadOverview();
    void syncVacationRequests();
    const onChanged = () => void loadOverview();
    window.addEventListener('stempel:messages-updated', onChanged);
    const timer = window.setInterval(() => void loadOverview(), 20000);
    return () => {
      window.removeEventListener('stempel:messages-updated', onChanged);
      window.clearInterval(timer);
    };
  }, [loadOverview, syncVacationRequests]);

  useEffect(() => {
    if (!user) return;
    const selectable = (overview?.directory ?? []).filter(
      (person) => person.id !== user.id && person.active !== false,
    );
    if (notePeerId && selectable.some((person) => person.id === notePeerId)) return;
    const preferred = selectable.find((person) => person.role === 'chef') ?? selectable[0];
    if (preferred) setNotePeerId(preferred.id);
    else if (notePeerId) setNotePeerId('');
  }, [overview, user, notePeerId]);

  if (!user) return null;

  const today = new Date(nowMs);
  const todayK = todayKey(today);
  const weekStartKey = toDateKey(startOfWeek(today, { weekStartsOn: 1 }));
  const todayStats = getDayStats(todayK, state, nowMs);
  const weekStats = getRangeStats(weekStartKey, todayK, state, nowMs);
  const pendingRequests = state.vacationRequests
    .filter((request) => request.status === 'pending')
    .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
  const pendingDays = pendingRequests.reduce((sum, request) => sum + request.workingDays, 0);

  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const recentChats = (overview?.conversations ?? []).filter((item) => item.lastMessage).slice(0, 4);
  const directory = overview?.directory ?? [];
  const colleagues = directory.filter((person) => person.id !== user.id);
  const isChef = user.role === 'chef';
  const studioAccess = canManageStudio(user);
  const employmentType = normalizeEmploymentType(user.employmentType);
  const employmentRule = EMPLOYMENT_RULES[employmentType];
  const employmentHints = [
    weeklyPlanHint(employmentType, weeklyHoursOf(state.settings.dailyHours)),
    vacationDaysHint(employmentType, state.settings.vacationDays),
    ...weekRuleHints(employmentType, actualWorkSecondsForWeek(state, weekStartKey, nowMs)).map((hint) => hint.text),
  ].filter((hint): hint is string => Boolean(hint));
  const year = today.getFullYear();
  const vacation = getVacationSummary(state, year);
  const stats = getPersonalStats(state, year, nowMs);
  const localEvents = useMemo(() => buildActivityLog(state), [state]);
  const messageEvents: ActivityEvent[] = (overview?.conversations ?? [])
    .filter((item) => item.lastMessage?.from === user.id)
    .map((item) => ({
      id: `message-${item.peer.id}-${item.lastMessage!.id}`,
      at: item.lastMessage!.createdAt,
      kind: 'message',
      title: `Nachricht an ${item.peer.name}`,
      detail: item.lastMessage!.text,
    }));
  const activity = [...localEvents, ...messageEvents].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const recentActivity = activity.slice(0, 4);
  const sentChats = (overview?.conversations ?? [])
    .filter((item) => item.lastMessage?.from === user.id)
    .slice(0, 3);

  const handleNoteSubmit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (noteSending) return;
    const target = colleagues.find((person) => person.id === notePeerId);
    const text = noteText.trim();
    if (!target || target.active === false) {
      setNoteError('Bitte wähle eine aktive Person aus.');
      return;
    }
    if (!text) {
      setNoteError('Schreibe zuerst eine kurze Nachricht.');
      return;
    }
    if (text.length > 2000) {
      setNoteError('Eine Nachricht darf höchstens 2.000 Zeichen lang sein.');
      return;
    }
    setNoteSending(true);
    setNoteError(null);
    try {
      const response = await apiFetch('/api/messages', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: target.id, text }),
      });
      let data: { ok?: boolean; error?: string } | null = null;
      try {
        data = (await response.json()) as { ok?: boolean; error?: string };
      } catch {
        data = null;
      }
      if (response.status === 401) {
        await refreshAuth();
        return;
      }
      if (!response.ok || !data?.ok) {
        setNoteError(data?.error || 'Die Kurznotiz konnte nicht gesendet werden.');
        return;
      }
      setNoteText('');
      toast(`Kurznotiz an ${target.name} gesendet.`);
      await loadOverview();
      await refreshUnread();
      notifyMessagesChanged();
    } catch {
      setNoteError('Der Server ist gerade nicht erreichbar. Bitte prüfe deine Verbindung.');
    } finally {
      setNoteSending(false);
    }
  };

  const handleNoteKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleNoteSubmit();
    }
  };

  const openPasswordModal = () => {
    setCurrentPassword('');
    setNewPassword('');
    setRepeatPassword('');
    setPasswordError(null);
    setPasswordOpen(true);
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingPassword) return;
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('Das neue Passwort muss mindestens 8 Zeichen lang sein.');
      return;
    }
    if (newPassword !== repeatPassword) {
      setPasswordError('Die beiden neuen Passwörter stimmen nicht überein.');
      return;
    }
    setSavingPassword(true);
    const result = await changePassword(currentPassword, newPassword);
    setSavingPassword(false);
    if (!result.ok) {
      setPasswordError(result.error);
      return;
    }
    setPasswordOpen(false);
    toast('Passwort geändert – deine anderen Geräte wurden abgemeldet.');
  };

  const handleLogout = async () => {
    await logout();
    toast('Du bist abgemeldet.', 'info');
    navigate('/login', { replace: true });
  };

  const handleRefresh = async () => {
    await loadOverview();
    notifyMessagesChanged();
    toast('Übersicht aktualisiert.', 'info');
  };

  return (
    <div className="page page--me">
      <PageHeader
        eyebrow="Mein Bereich"
        title={
          <>
            Hallo, <em>{firstName}.</em>
          </>
        }
        subtitle={
          isChef
            ? 'Deine Studioleitung: eigene Zeiten, Team und private Nachrichten auf einen Blick.'
            : 'Deine persönliche Seite: eigene Zeiten, Urlaub und private Nachrichten mit dem Team.'
        }
        actions={
          <>
            <button type="button" className="btn btn--soft" onClick={openPasswordModal}>
              <KeyRound size={16} aria-hidden="true" /> Passwort ändern
            </button>
            <Link to="/nachrichten" className="btn btn--primary">
              <MessageCircle size={17} aria-hidden="true" /> Nachricht schreiben
            </Link>
          </>
        }
      />

      <div className="me-grid">
        <section className="me-profile" aria-label="Dein Profil">
          <div className="me-profile__head">
            <span className="me-profile__badge">{roleLabel(user.role)}</span>
            <BrandMark size={30} />
          </div>
          <span className="me-profile__avatar" style={{ backgroundColor: user.color }} aria-hidden="true">
            {initialsOf(user.name)}
          </span>
          <h2 className="me-profile__name">{user.name}</h2>
          <p className="me-profile__role">{isChef ? 'Studioleitung & Chef:in' : 'Mitarbeiter:in'}</p>
          <div className="me-profile__meta">
            <div>
              <span>E-Mail</span>
              <strong>{user.email}</strong>
            </div>
            <div>
              <span>Mitarbeiter-Typ</span>
              <strong>{employmentRule.label}</strong>
            </div>
            <div>
              <span>Dabei seit</span>
              <strong>{formatDateMedium(new Date(user.createdAt))}</strong>
            </div>
          </div>
          <div className="me-profile__actions">
            <button type="button" className="btn btn--on-dark btn--sm" onClick={() => void handleLogout()}>
              <LogOut size={15} aria-hidden="true" /> Abmelden
            </button>
          </div>
        </section>

        <div className="me-tiles">
          <Link to="/" className="me-tile me-tile--blue">
            <span className="me-tile__head">
              <span className="me-tile__icon" aria-hidden="true">
                <Timer size={18} />
              </span>
              <span>Heute</span>
            </span>
            <strong className="me-tile__value">{formatDuration(todayStats.workSeconds)}</strong>
            <span className="me-tile__sub">
              {state.trackingStartDate
                ? `Soll ${formatDuration(todayStats.targetSeconds)} · ${formatSignedDuration(todayStats.saldoSeconds)}`
                : 'Noch keine Zeiten erfasst'}
            </span>
          </Link>

          <Link to="/berichte" className="me-tile me-tile--lime">
            <span className="me-tile__head">
              <span className="me-tile__icon" aria-hidden="true">
                <TrendingUp size={18} />
              </span>
              <span>Diese Woche</span>
            </span>
            <strong className="me-tile__value">{formatDuration(weekStats.workSeconds)}</strong>
            <span className="me-tile__sub">Saldo {formatSignedDuration(weekStats.saldoSeconds)}</span>
          </Link>

          <Link to="/abwesenheiten" className="me-tile me-tile--lilac">
            <span className="me-tile__head">
              <span className="me-tile__icon" aria-hidden="true">
                <CalendarDays size={18} />
              </span>
              <span>In Bearbeitung</span>
            </span>
            <strong className="me-tile__value">{pendingRequests.length}</strong>
            <span className="me-tile__sub">
              {pendingRequests.length > 0
                ? `${pendingDays} ${pendingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'} beantragt · wartet auf Genehmigung`
                : 'Keine Urlaubsanträge in Bearbeitung'}
            </span>
          </Link>

          <Link to="/nachrichten" className="me-tile me-tile--coral">
            <span className="me-tile__head">
              <span className="me-tile__icon" aria-hidden="true">
                <MessageCircle size={18} />
              </span>
              <span>Nachrichten</span>
            </span>
            <strong className="me-tile__value">{unreadMessages}</strong>
            <span className="me-tile__sub">
              {unreadMessages > 0 ? 'ungelesene Nachrichten' : 'Keine neuen Nachrichten'}
            </span>
          </Link>
        </div>
      </div>

      <div className="me-row">
        <section className="card me-card me-vacation" aria-label="Persönliche Urlaubsübersicht">
          <header className="me-vacation__head">
            <div>
              <p className="card-kicker">Mein Urlaub {year}</p>
              <h2 className="card-title">Persönliche Urlaubsübersicht</h2>
              <p className="me-vacation__sub">
                Nur für dich sichtbar – dieselbe Berechnung wie im Abwesenheitsbereich.
              </p>
            </div>
            <span className="me-vacation__icon" aria-hidden="true">
              <Palmtree size={20} />
            </span>
          </header>

          <div className="me-vacation__grid">
            <div className="me-vacation__cell">
              <span>Gesamt</span>
              <strong>
                {vacation.entitlement} {pluralize(vacation.entitlement, 'Tag', 'Tage')}
              </strong>
            </div>
            <div className="me-vacation__cell">
              <span>Genommen</span>
              <strong>
                {vacation.used} {pluralize(vacation.used, 'Tag', 'Tage')}
              </strong>
            </div>
            <div className="me-vacation__cell">
              <span>Geplant</span>
              <strong>
                {vacation.planned} {pluralize(vacation.planned, 'Tag', 'Tage')}
              </strong>
            </div>
            <div className="me-vacation__cell me-vacation__cell--open">
              <span>Noch offen</span>
              <strong>
                {vacation.open} {pluralize(vacation.open, 'Tag', 'Tage')}
              </strong>
            </div>
          </div>

          <div
            className="me-vacation__progress"
            role="progressbar"
            aria-label="Genutzter und geplanter Urlaub"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={vacation.progress}
          >
            <span style={{ width: `${vacation.progress}%` }} />
          </div>
          <p className="me-vacation__hint">
            {vacation.planned > 0
              ? `${vacation.planned} ${pluralize(vacation.planned, 'Tag', 'Tage')} aus offenen Anträgen sind in Bearbeitung – genehmigt und angerechnet werden sie erst nach der Freigabe.`
              : vacation.entitlement > 0
                ? 'Genehmigter Urlaub wird direkt angerechnet; Anträge in Bearbeitung erscheinen als „Geplant“.'
                : 'Lege deinen Jahresurlaub in den Einstellungen fest, um dein Urlaubskonto zu sehen.'}
          </p>

          {pendingRequests.length > 0 && (
            <ul className="me-vacation__pending" aria-label="Urlaubsanträge in Bearbeitung">
              {pendingRequests.map((request) => (
                <li key={request.id} className="me-vacation__pending-item">
                  <span className="badge badge--pending">In Bearbeitung</span>
                  <span>
                    {formatDateRange(
                      new Date(`${request.startDate}T00:00:00`),
                      new Date(`${request.endDate}T00:00:00`),
                    )}
                    {' · '}
                    {request.workingDays} {pluralize(request.workingDays, 'Arbeitstag', 'Arbeitstage')}
                    {request.note ? ` · ${request.note}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="me-actions">
            <Link to="/abwesenheiten?neu=urlaub" className="me-action">
              <span className="me-action__icon me-action__icon--vacation" aria-hidden="true">
                <Palmtree size={18} />
              </span>
              <span className="me-action__text">
                <small>Urlaub</small>
                <strong>Urlaub anfragen</strong>
                <span>Zeitraum auswählen und zur Genehmigung senden.</span>
              </span>
              <span className="me-action__cta">
                Anfragen <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>
            <Link to="/abwesenheiten?neu=krank" className="me-action">
              <span className="me-action__icon me-action__icon--sick" aria-hidden="true">
                <Thermometer size={18} />
              </span>
              <span className="me-action__text">
                <small>Krankheit</small>
                <strong>Krank melden</strong>
                <span>Abwesenheit direkt als Krankmeldung erfassen.</span>
              </span>
              <span className="me-action__cta">
                Melden <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>
          </div>
        </section>

        <section className="card me-card me-note" aria-label="Kurz notiert">
          <header className="card-head">
            <div>
              <p className="card-kicker">Kurz notiert</p>
              <h2 className="card-title">Schnell an Kolleg:innen</h2>
            </div>
            <Link to="/nachrichten" className="text-link">
              Postfach <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </header>

          <form className="me-note__form" onSubmit={(event) => void handleNoteSubmit(event)} noValidate>
            <div className="form-field">
              <label className="form-label" htmlFor="me-note-peer">
                An
              </label>
              <select
                id="me-note-peer"
                className="input select"
                value={notePeerId}
                onChange={(event) => {
                  setNotePeerId(event.target.value);
                  setNoteError(null);
                }}
                disabled={noteSending || colleagues.length === 0}
              >
                {colleagues.length === 0 && <option value="">Keine Kolleg:innen verfügbar</option>}
                {colleagues.map((person) => (
                  <option key={person.id} value={person.id} disabled={person.active === false}>
                    {person.name}
                    {person.role === 'chef' ? ' · Studioleitung' : ''}
                    {person.active === false ? ' (deaktiviert)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="me-note-text">
                <StickyNote size={13} aria-hidden="true" /> Nachricht
              </label>
              <textarea
                id="me-note-text"
                className="input textarea"
                rows={3}
                maxLength={2000}
                placeholder={
                  colleagues.length === 0
                    ? 'Sobald Kolleg:innen angelegt sind, kannst du hier schreiben.'
                    : 'Kurz Hallo sagen, nachfragen oder eine Idee teilen …'
                }
                value={noteText}
                onChange={(event) => {
                  setNoteText(event.target.value);
                  setNoteError(null);
                }}
                onKeyDown={handleNoteKeyDown}
                disabled={noteSending || colleagues.length === 0}
              />
            </div>
            {noteError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{noteError}</span>
              </div>
            )}
            <div className="me-note__foot">
              <span className="me-note__hint">Privat · nur du und die Empfänger:in · Enter sendet</span>
              <button
                type="submit"
                className="btn btn--primary btn--sm"
                disabled={noteSending || noteText.trim().length === 0 || !notePeerId}
              >
                <Send size={15} aria-hidden="true" /> {noteSending ? 'Wird gesendet …' : 'Senden'}
              </button>
            </div>
          </form>

          {sentChats.length > 0 && (
            <div className="me-note__sent">
              <span className="me-note__label">Zuletzt gesendet</span>
              {sentChats.map((item) => (
                <Link key={item.peer.id} to={`/nachrichten?mit=${item.peer.id}`} className="me-sent">
                  <span className="me-sent__body">
                    <strong>An {item.peer.name}</strong>
                    <small>{item.lastMessage?.text}</small>
                  </span>
                  <em>{item.lastMessage ? chatTime(item.lastMessage.createdAt) : ''}</em>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <ChefVacationInbox onChanged={() => void syncVacationRequests()} />

      <section className="card me-card me-employment" aria-label="Mitarbeiter-Typ und Regeln">
        <header className="card-head">
          <div>
            <p className="card-kicker">Dein Mitarbeiter-Typ</p>
            <h2 className="card-title">{employmentRule.label}</h2>
          </div>
          <span className={`badge ${employmentType === 'student' ? 'badge--pending' : 'badge--mint'}`}>
            {employmentRule.shortLabel}
          </span>
        </header>
        <p className="me-employment__summary">{employmentRule.summary}</p>
        <ul className="employment-rules">
          {employmentRuleBullets(employmentType).map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        {employmentHints.length > 0 && (
          <div className="me-employment__hints">
            {employmentHints.map((hint) => (
              <p key={hint} className="rule-hint" role="note">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{hint}</span>
              </p>
            ))}
          </div>
        )}
        <p className="me-employment__foot">
          {studioAccess
            ? 'Deinen Mitarbeiter-Typ legt die Studioleitung in „Team“ fest. Wochenplan und Urlaubstage stellst du in den Einstellungen ein; Abweichungen erscheinen nur als Hinweis – die App blockiert nie.'
            : 'Deinen Mitarbeiter-Typ legt die Studioleitung in „Team“ fest. Wochenplan und Urlaubstage werden als Vorgabe automatisch übernommen; Abweichungen erscheinen nur als Hinweis – die App blockiert nie.'}
        </p>
      </section>

      <div className="me-row">
        <section className="card me-card" aria-label="Meine Statistik">
          <header className="card-head">
            <div>
              <p className="card-kicker">Mein Jahr {year}</p>
              <h2 className="card-title">Meine Statistik</h2>
            </div>
            <Link to="/berichte" className="text-link">
              Berichte <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </header>
          <div className="me-stats">
            <div className="me-stat">
              <span>Arbeitsstunden</span>
              <strong>{formatDuration(stats.workSeconds)}</strong>
              <small>bis heute</small>
            </div>
            <div className="me-stat">
              <span>Sollzeit</span>
              <strong>{formatDuration(stats.targetSeconds)}</strong>
              <small>laut Wochenplan</small>
            </div>
            <div className="me-stat">
              <span>Saldo</span>
              <strong
                className={
                  stats.saldoSeconds > 0 ? 'is-pos' : stats.saldoSeconds < 0 ? 'is-neg' : ''
                }
              >
                {formatSignedDuration(stats.saldoSeconds)}
              </strong>
              <small>Arbeitszeit + Abwesenheit − Soll</small>
            </div>
            <div className="me-stat">
              <span>Top-Projekt</span>
              <strong className="me-stat__name">{stats.topProject ? stats.topProject.name : '–'}</strong>
              <small>{stats.topProject ? formatDuration(stats.topProject.seconds) : 'Noch keine Zeiten'}</small>
            </div>
            <div className="me-stat">
              <span>Urlaub genommen</span>
              <strong>
                {stats.vacationDays} {pluralize(stats.vacationDays, 'Tag', 'Tage')}
              </strong>
              <small>{year}</small>
            </div>
            <div className="me-stat">
              <span>Krank</span>
              <strong>
                {stats.sickDays} {pluralize(stats.sickDays, 'Tag', 'Tage')}
              </strong>
              <small>{year}</small>
            </div>
          </div>
        </section>

        <section className="card me-card" aria-label="Protokoll">
          <header className="card-head">
            <div>
              <p className="card-kicker">Meine Aktionen</p>
              <h2 className="card-title">Protokoll</h2>
            </div>
            <button
              type="button"
              className="text-link me-log-open"
              onClick={() => setLogOpen(true)}
              disabled={activity.length === 0}
            >
              Alle ansehen <ArrowRight size={15} aria-hidden="true" />
            </button>
          </header>
          {recentActivity.length > 0 ? (
            <ul className="me-log">
              {recentActivity.map((event) => (
                <li key={event.id} className="me-log__item">
                  <span className={`me-log__icon me-log__icon--${event.kind}`} aria-hidden="true">
                    {activityIcon(event.kind)}
                  </span>
                  <span className="me-log__body">
                    <strong>{event.title}</strong>
                    <small>{event.detail}</small>
                  </span>
                  <time className="me-log__time" dateTime={event.at}>
                    {format(new Date(event.at), 'dd.MM., HH:mm', { locale: de })}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              compact
              icon={<ClipboardList size={22} />}
              title="Noch keine Aktionen"
              description="Sobald du Zeiten, Projekte, Abwesenheiten oder Nachrichten erfasst, erscheinen sie hier."
            />
          )}
        </section>
      </div>

      <div className="me-row">
        <section className="card me-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Postfach</p>
              <h2 className="card-title">Letzte Nachrichten</h2>
            </div>
            <Link to="/nachrichten" className="text-link">
              Alle Nachrichten <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </header>

          {recentChats.length > 0 ? (
            <div className="me-chat-list">
              {recentChats.map((item) => (
                <Link key={item.peer.id} to={`/nachrichten?mit=${item.peer.id}`} className="me-chat">
                  <span
                    className="avatar"
                    style={{ backgroundColor: item.peer.color, color: '#fff' }}
                    aria-hidden="true"
                  >
                    {initialsOf(item.peer.name)}
                  </span>
                  <span className="me-chat__body">
                    <span className="me-chat__top">
                      <strong>{item.peer.name}</strong>
                      {item.unreadCount > 0 && <span className="me-chat__unread">{item.unreadCount}</span>}
                    </span>
                    <span className="me-chat__preview">
                      {item.lastMessage?.from === user.id ? 'Du: ' : ''}
                      {item.lastMessage?.text}
                    </span>
                  </span>
                  <span className="me-chat__time">
                    {item.lastMessage ? chatTime(item.lastMessage.createdAt) : ''}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<MessageCircle size={22} />}
              title="Noch keine Nachrichten"
              description="Schreibe deiner Studioleitung oder deinen Kolleg:innen eine private Nachricht."
              action={
                <Link to="/nachrichten" className="btn btn--primary btn--sm">
                  <Send size={15} aria-hidden="true" /> Postfach öffnen
                </Link>
              }
            />
          )}
        </section>

        <section className="card me-card">
          <header className="card-head">
            <div>
              <p className="card-kicker">Team</p>
              <h2 className="card-title">Deine Kolleg:innen</h2>
            </div>
            {isChef ? (
              <Link to="/team" className="text-link">
                Team verwalten <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ) : (
              <button type="button" className="icon-btn icon-btn--soft" onClick={() => void handleRefresh()} aria-label="Team aktualisieren">
                <UsersRound size={16} aria-hidden="true" />
              </button>
            )}
          </header>

          {colleagues.length > 0 ? (
            <div className="me-people">
              {colleagues.slice(0, 6).map((person) => (
                <div key={person.id} className="me-person">
                  <span className="avatar" style={{ backgroundColor: person.color, color: '#fff' }} aria-hidden="true">
                    {initialsOf(person.name)}
                  </span>
                  <span className="me-person__text">
                    <strong>{person.name}</strong>
                    <small>{person.role === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in'}</small>
                  </span>
                  <Link
                    to={`/nachrichten?mit=${person.id}`}
                    className="icon-btn icon-btn--soft"
                    aria-label={`Private Nachricht an ${person.name}`}
                    title={`Nachricht an ${person.name}`}
                  >
                    <MessageCircle size={16} aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<UsersRound size={22} />}
              title="Noch keine Kolleg:innen"
              description={
                isChef
                  ? 'Lege im Team-Bereich Mitarbeiter:innen an, damit ihr privat Nachrichten schreiben könnt.'
                  : 'Sobald weitere Personen angelegt sind, erscheinen sie hier.'
              }
              action={
                isChef ? (
                  <Link to="/team?neu=1" className="btn btn--primary btn--sm">
                    <UserPlus size={15} aria-hidden="true" /> Mitarbeiter:in anlegen
                  </Link>
                ) : undefined
              }
            />
          )}
        </section>
      </div>

      <p className="me-footnote">
        <span className="status-dot" aria-hidden="true" /> Deine Zeiterfassung wird geräteübergreifend mit deinem Konto synchronisiert. Konto,
        Team und Nachrichten werden auf Vercel gespeichert und verschlüsselt übertragen; auf Chats haben nur die
        jeweils Beteiligten Zugriff.
      </p>

      <Modal
        open={passwordOpen}
        onClose={() => {
          if (!savingPassword) setPasswordOpen(false);
        }}
        title="Passwort ändern"
        subtitle="Wähle ein neues Passwort mit mindestens 8 Zeichen. Andere Geräte werden dabei abgemeldet."
        icon={<KeyRound size={20} />}
        size="sm"
      >
        <form className="form" onSubmit={handlePasswordSubmit} noValidate>
          <div className="form-field">
            <label className="form-label" htmlFor="pw-current">
              Aktuelles Passwort
            </label>
            <input
              id="pw-current"
              type="password"
              className="input"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                setPasswordError(null);
              }}
              data-autofocus
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="pw-new">
              Neues Passwort
            </label>
            <input
              id="pw-new"
              type="password"
              className="input"
              autoComplete="new-password"
              placeholder="Mindestens 8 Zeichen"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                setPasswordError(null);
              }}
              required
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="pw-repeat">
              Neues Passwort wiederholen
            </label>
            <input
              id="pw-repeat"
              type="password"
              className="input"
              autoComplete="new-password"
              value={repeatPassword}
              onChange={(event) => {
                setRepeatPassword(event.target.value);
                setPasswordError(null);
              }}
              required
            />
          </div>
          {passwordError && (
            <div className="form-error" role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{passwordError}</span>
            </div>
          )}
          <div className="modal__footer">
            <button type="button" className="btn btn--ghost" onClick={() => setPasswordOpen(false)} disabled={savingPassword}>
              Abbrechen
            </button>
            <button type="submit" className="btn btn--primary" disabled={savingPassword}>
              {savingPassword ? 'Wird gespeichert …' : 'Passwort speichern'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="Protokoll"
        subtitle="Deine Aktionen mit Datum und Uhrzeit – neueste zuerst."
        icon={<ClipboardList size={20} />}
        size="md"
      >
        {activity.length > 0 ? (
          <ul className="me-log me-log--full">
            {activity.slice(0, 80).map((event) => (
              <li key={event.id} className="me-log__item">
                <span className={`me-log__icon me-log__icon--${event.kind}`} aria-hidden="true">
                  {activityIcon(event.kind)}
                </span>
                <span className="me-log__body">
                  <strong>{event.title}</strong>
                  <small>{event.detail}</small>
                </span>
                <time className="me-log__time" dateTime={event.at}>
                  {format(new Date(event.at), 'dd.MM.yyyy, HH:mm', { locale: de })}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            compact
            icon={<ClipboardList size={22} />}
            title="Noch keine Aktionen"
            description="Sobald du Zeiten, Projekte, Abwesenheiten oder Nachrichten erfasst, erscheinen sie hier."
          />
        )}
        {activity.length > 80 && (
          <p className="me-log__more">Die neuesten 80 Aktionen werden angezeigt.</p>
        )}
        <div className="modal__footer">
          <button type="button" className="btn btn--primary" onClick={() => setLogOpen(false)}>
            Schließen
          </button>
        </div>
      </Modal>
    </div>
  );
}
