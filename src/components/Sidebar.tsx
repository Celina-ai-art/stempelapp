import { Link, NavLink } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  Clock,
  FolderKanban,
  LayoutDashboard,
  Lightbulb,
  LogIn,
  MessageCircle,
  Monitor,
  Moon,
  Settings2,
  Sun,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useNow } from '../hooks/useNow';
import { formatTimer, initialsOf } from '../lib/format';
import { getProjectColor } from '../lib/palette';
import { canManageStudio } from '../lib/permissions';
import { cycleTheme } from '../lib/theme';
import { getActiveEntry, getDayStats, rawEntrySeconds, todayKey } from '../lib/time';
import { Brand } from './Logo';
import { NotificationBell } from './NotificationCenter';

const primaryItems = [
  { to: '/', label: 'Heute', icon: LayoutDashboard, end: true },
  { to: '/zeiten', label: 'Zeiten', icon: Clock, end: false },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays, end: false },
  { to: '/projekte', label: 'Projekte', icon: FolderKanban, end: false },
  { to: '/berichte', label: 'Berichte', icon: BarChart3, end: false },
];

const secondaryItems = [
  { to: '/abwesenheiten', label: 'Abwesenheiten', icon: CalendarDays, end: false },
  { to: '/einstellungen', label: 'Einstellungen', icon: Settings2, end: false },
];

const themeLabels = {
  light: 'Hell',
  dark: 'Dunkel',
  system: 'System',
} as const;

export function Sidebar() {
  const { state, setTheme } = useApp();
  const { user, unreadMessages } = useAuth();
  const active = getActiveEntry(state.entries);
  const now = useNow(active ? 250 : 1000);
  const nowMs = now.getTime();
  const activeProject = active?.projectId
    ? state.projects.find((project) => project.id === active.projectId)
    : null;
  const today = getDayStats(todayKey(now), state, nowMs);
  const ThemeIcon = state.settings.theme === 'light' ? Sun : state.settings.theme === 'dark' ? Moon : Monitor;
  const nextTheme = cycleTheme(state.settings.theme);
  // Mitarbeiter:innen sehen nur ihre eigenen Bereiche: Stempeluhr, Zeiten,
  // Abwesenheiten, Berichte, Nachrichten, Mein Bereich und Ideen & Feedback.
  const studioAccess = canManageStudio(user);
  const visiblePrimary = primaryItems.filter((item) => studioAccess || item.to !== '/projekte');
  const visibleSecondary = secondaryItems.filter((item) => studioAccess || item.to !== '/einstellungen');

  return (
    <aside className="sidebar">
      <div className="sidebar__glow" aria-hidden="true" />
      <div className="sidebar__brand-row">
        <Link to="/" className="sidebar__brand" aria-label="Stempel – zur Startseite">
          <Brand />
        </Link>
      </div>
      <p className="sidebar__tagline">Studio-Zeiterfassung für Designagenturen.</p>

      <nav className="sidebar__nav" aria-label="Hauptnavigation">
        <p className="sidebar__nav-label">Arbeiten</p>
        {visiblePrimary.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
            >
              <Icon size={19} strokeWidth={2} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <p className="sidebar__nav-label sidebar__nav-label--spaced">Studio</p>
        <NavLink
          to="/mein-bereich"
          className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
        >
          <UserRound size={19} strokeWidth={2} aria-hidden="true" />
          <span>Mein Bereich</span>
        </NavLink>
        <NavLink
          to="/nachrichten"
          className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
        >
          <MessageCircle size={19} strokeWidth={2} aria-hidden="true" />
          <span>Nachrichten</span>
          {user && unreadMessages > 0 && (
            <span className="nav-badge" aria-label={`${unreadMessages} ungelesene Nachrichten`}>
              {unreadMessages > 99 ? '99+' : unreadMessages}
            </span>
          )}
        </NavLink>
        <NavLink
          to="/feedback"
          className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
        >
          <Lightbulb size={19} strokeWidth={2} aria-hidden="true" />
          <span>Ideen &amp; Feedback</span>
        </NavLink>
        {user?.role === 'chef' && (
          <NavLink to="/team" className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
            <UsersRound size={19} strokeWidth={2} aria-hidden="true" />
            <span>Team</span>
          </NavLink>
        )}

        <p className="sidebar__nav-label sidebar__nav-label--spaced">Organisieren</p>
        {user?.role === 'chef' && (
          <NavLink to="/arbeitgeber" className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
            <Briefcase size={19} strokeWidth={2} aria-hidden="true" />
            <span>Arbeitgeber</span>
          </NavLink>
        )}
        {visibleSecondary.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
            >
              <Icon size={19} strokeWidth={2} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar__spacer" />

      <Link to="/" className={`side-live ${active ? 'is-running' : ''}`} aria-label="Aktueller Status – zur Übersicht">
        <div className="side-live__top">
          <span
            className={`status-dot ${active ? (active.type === 'work' ? 'status-dot--live' : 'status-dot--pause') : ''}`}
            aria-hidden="true"
          />
          <span className="side-live__label">
            {active ? (active.type === 'work' ? 'Arbeit läuft' : 'Pause läuft') : 'Bereit zum Einstempeln'}
          </span>
        </div>
        {active ? (
          <>
            <div className="side-live__timer">{formatTimer(rawEntrySeconds(active, nowMs))}</div>
            <div className="side-live__meta">
              {active.type === 'work' ? (
                <>
                  <span
                    className="side-live__dot"
                    style={{ backgroundColor: activeProject ? getProjectColor(activeProject.color).hex : '#87968c' }}
                    aria-hidden="true"
                  />
                  {activeProject?.name ?? 'Ohne Projekt'}
                </>
              ) : (
                'Kurz durchatmen – danach geht es weiter.'
              )}
            </div>
          </>
        ) : (
          <>
            <div className="side-live__timer side-live__timer--idle">{formatTimer(today.workSeconds)}</div>
            <div className="side-live__meta">heute bereits gearbeitet</div>
          </>
        )}
      </Link>

      <div className="sidebar__user">
        <Link to={user ? '/mein-bereich' : '/login'} className="sidebar__profile">
          {user ? (
            <>
              <span className="avatar sidebar__avatar" style={{ backgroundColor: user.color }} aria-hidden="true">
                {initialsOf(user.name)}
              </span>
              <span className="sidebar__profile-text">
                <strong>{user.name}</strong>
                <small>{user.role === 'chef' ? 'Studioleitung' : 'Mitarbeiter:in'}</small>
              </span>
            </>
          ) : (
            <>
              <span className="avatar avatar--lime" aria-hidden="true">
                {initialsOf(state.settings.name || 'S')}
              </span>
              <span className="sidebar__profile-text">
                <strong>{state.settings.name || 'Team-Login'}</strong>
                <small>{state.settings.name ? 'Profil & Einstellungen' : 'Anmelden für Team & Nachrichten'}</small>
              </span>
              <LogIn size={16} className="sidebar__login-icon" aria-hidden="true" />
            </>
          )}
        </Link>
        <NotificationBell variant="sidebar" />
        <button
          type="button"
          className="sidebar__theme"
          onClick={() => setTheme(nextTheme)}
          title={`Design: ${themeLabels[state.settings.theme]} – klicken für ${themeLabels[nextTheme]}`}
          aria-label={`Design wechseln zu ${themeLabels[nextTheme]}`}
        >
          <ThemeIcon size={17} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
