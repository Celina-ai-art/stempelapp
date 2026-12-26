import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format, startOfWeek } from 'date-fns';
import { de } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  KeyRound,
  LogOut,
  MessageCircle,
  Send,
  Timer,
  TrendingUp,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { BrandMark } from '../components/Logo';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { formatDateMedium, formatDuration, formatSignedDuration, initialsOf } from '../lib/format';
import { getDayStats, getRangeStats, toDateKey, todayKey } from '../lib/time';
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

export function MeinBereichScreen() {
  const { state, syncVacationRequests } = useApp();
  const { user, unreadMessages, changePassword, logout, refreshAuth, notifyMessagesChanged } = useAuth();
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

  const loadOverview = useCallback(async () => {
    try {
      const response = await fetch('/api/messages', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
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

  if (!user) return null;

  const today = new Date(nowMs);
  const todayK = todayKey(today);
  const weekStartKey = toDateKey(startOfWeek(today, { weekStartsOn: 1 }));
  const todayStats = getDayStats(todayK, state, nowMs);
  const weekStats = getRangeStats(weekStartKey, todayK, state, nowMs);
  const pendingRequests = state.vacationRequests.filter((request) => request.status === 'pending');
  const pendingDays = pendingRequests.reduce((sum, request) => sum + request.workingDays, 0);

  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const recentChats = (overview?.conversations ?? []).filter((item) => item.lastMessage).slice(0, 4);
  const colleagues = overview?.directory ?? [];
  const isChef = user.role === 'chef';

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
              <span>Offene Anträge</span>
            </span>
            <strong className="me-tile__value">{pendingRequests.length}</strong>
            <span className="me-tile__sub">
              {pendingRequests.length > 0
                ? `${pendingDays} ${pendingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'} beantragt`
                : 'Keine offenen Urlaubsanträge'}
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
        <span className="status-dot" aria-hidden="true" /> Deine Zeiterfassung bleibt lokal in diesem Browser. Konto,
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
    </div>
  );
}
