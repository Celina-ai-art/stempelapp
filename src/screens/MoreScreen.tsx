import { Link } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Database,
  LogIn,
  MessageCircle,
  Monitor,
  Moon,
  Settings2,
  Sun,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadBackup } from '../lib/backup';
import { initialsOf } from '../lib/format';
import { cycleTheme } from '../lib/theme';
import type { ThemeMode } from '../types';

const THEME_LABELS: Record<ThemeMode, string> = {
  light: 'Hell',
  dark: 'Dunkel',
  system: 'System',
};

export function MoreScreen() {
  const { state, setTheme } = useApp();
  const { user, unreadMessages } = useAuth();
  const { toast } = useToast();
  const nextTheme = cycleTheme(state.settings.theme);
  const ThemeIcon = state.settings.theme === 'light' ? Sun : state.settings.theme === 'dark' ? Moon : Monitor;

  const handleExport = () => {
    downloadBackup(state);
    toast('Backup exportiert – bewahre die Datei gut auf.');
  };

  return (
    <div className="page page--more">
      <PageHeader
        eyebrow="Mehr"
        title={
          <>
            Alles an <em>einem Ort.</em>
          </>
        }
        subtitle="Dein Bereich, private Nachrichten, Team, freie Tage und Einstellungen – schnell erreichbar."
      />

      {user ? (
        <Link to="/mein-bereich" className="card more-profile">
          <span className="avatar avatar--lg" style={{ backgroundColor: user.color, color: '#fff' }} aria-hidden="true">
            {initialsOf(user.name)}
          </span>
          <span className="more-profile__text">
            <strong>{user.name}</strong>
            <small>{user.role === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in'} · Angemeldet</small>
          </span>
          <ChevronRight size={19} aria-hidden="true" />
        </Link>
      ) : (
        <Link to="/login" className="card more-profile">
          <span className="avatar avatar--lime avatar--lg" aria-hidden="true">
            <LogIn size={22} />
          </span>
          <span className="more-profile__text">
            <strong>Team-Login</strong>
            <small>Anmelden für Mein Bereich, Team &amp; private Nachrichten</small>
          </span>
          <ChevronRight size={19} aria-hidden="true" />
        </Link>
      )}

      <div className="more-grid">
        <Link to={user ? '/mein-bereich' : '/login'} className="card more-tile more-tile--sky">
          <span className="more-tile__icon" aria-hidden="true">
            <UserRound size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Mein Bereich</strong>
            <small>Deine persönliche Seite mit Zeiten, Urlaub &amp; Postfach</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/nachrichten" className="card more-tile more-tile--coral">
          <span className="more-tile__icon" aria-hidden="true">
            <MessageCircle size={21} />
          </span>
          {unreadMessages > 0 && <span className="more-tile__badge">{unreadMessages > 99 ? '99+' : unreadMessages}</span>}
          <span className="more-tile__text">
            <strong>Nachrichten</strong>
            <small>Privat schreiben mit Kolleg:innen &amp; Chef:in</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        {user?.role === 'chef' && (
          <Link to="/team" className="card more-tile more-tile--lilac">
            <span className="more-tile__icon" aria-hidden="true">
              <UsersRound size={21} />
            </span>
            <span className="more-tile__text">
              <strong>Team</strong>
              <small>Zugänge, Rollen &amp; Passwörter verwalten</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}
        <Link to="/abwesenheiten" className="card more-tile more-tile--butter">
          <span className="more-tile__icon" aria-hidden="true">
            <CalendarDays size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Abwesenheiten</strong>
            <small>Urlaub, Krankheit &amp; freie Tage</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/berichte" className="card more-tile more-tile--sage">
          <span className="more-tile__icon" aria-hidden="true">
            <BarChart3 size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Berichte</strong>
            <small>Auswertung &amp; Stundenzettel</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/einstellungen" className="card more-tile more-tile--sky">
          <span className="more-tile__icon" aria-hidden="true">
            <Settings2 size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Einstellungen</strong>
            <small>Profil, Wochenplan &amp; Design</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        <button type="button" className="card more-tile more-tile--lilac" onClick={() => setTheme(nextTheme)}>
          <span className="more-tile__icon" aria-hidden="true">
            <ThemeIcon size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Design: {THEME_LABELS[state.settings.theme]}</strong>
            <small>Wechseln zu {THEME_LABELS[nextTheme]}</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <button type="button" className="card more-tile more-tile--butter more-tile--wide" onClick={handleExport}>
          <span className="more-tile__icon" aria-hidden="true">
            <Database size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Backup exportieren</strong>
            <small>Alle Zeiten, Projekte und Einstellungen als JSON sichern</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>

      <p className="more-foot">
        Stempel Studio 1.3 · Deine Zeiten bleiben lokal in diesem Browser. Import und weitere Datenoptionen findest du
        in den <Link to="/einstellungen">Einstellungen</Link>.
      </p>
    </div>
  );
}
