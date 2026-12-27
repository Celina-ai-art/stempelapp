import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  Clock,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { initialsOf } from '../lib/format';
import { isRestrictedEmployee } from '../lib/permissions';
import { cycleTheme } from '../lib/theme';
import { Brand } from './Logo';
import { NotificationBell } from './NotificationCenter';

const themeLabels = { light: 'Hell', dark: 'Dunkel', system: 'System' } as const;

const tabs = [
  { to: '/', label: 'Heute', icon: LayoutDashboard, end: true },
  { to: '/zeiten', label: 'Zeiten', icon: Clock, end: false },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays, end: false },
  { to: '/nachrichten', label: 'Chats', icon: MessageCircle, end: false },
  { to: '/projekte', label: 'Projekte', icon: FolderKanban, end: false },
];

const morePaths = ['/mehr', '/abwesenheiten', '/einstellungen', '/team', '/arbeitgeber', '/mein-bereich', '/feedback'];

export function MobileTopbar() {
  const { state, setTheme } = useApp();
  const { user } = useAuth();
  const ThemeIcon = state.settings.theme === 'light' ? Sun : state.settings.theme === 'dark' ? Moon : Monitor;
  const nextTheme = cycleTheme(state.settings.theme);

  return (
    <header className="mobile-top">
      <Link to="/" className="mobile-top__brand" aria-label="Stempel – zur Startseite">
        <Brand compact />
      </Link>
      <div className="mobile-top__right">
        <NotificationBell />
        <button
          type="button"
          className="icon-btn icon-btn--soft"
          onClick={() => setTheme(nextTheme)}
          aria-label={`Design wechseln zu ${themeLabels[nextTheme]}`}
        >
          <ThemeIcon size={18} aria-hidden="true" />
        </button>
        {user ? (
          <Link
            to="/mein-bereich"
            className="avatar avatar--sm mobile-top__avatar"
            style={{ backgroundColor: user.color }}
            aria-label="Mein Bereich"
          >
            {initialsOf(user.name)}
          </Link>
        ) : (
          <Link to="/login" className="icon-btn icon-btn--soft mobile-top__login" aria-label="Team-Login">
            <LogIn size={18} aria-hidden="true" />
          </Link>
        )}
      </div>
    </header>
  );
}

export function MobileNav() {
  const location = useLocation();
  const { user, unreadMessages } = useAuth();
  const moreActive = morePaths.some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`));
  // Mitarbeiter:innen haben keinen Projektbereich – statt „Projekte“ führt der
  // vierte Tab direkt zu ihren Berichten.
  const visibleTabs = isRestrictedEmployee(user)
    ? tabs.map((tab) =>
        tab.to === '/projekte' ? { to: '/berichte', label: 'Berichte', icon: BarChart3, end: false } : tab,
      )
    : tabs;

  return (
    <nav className="mobile-nav" aria-label="Mobile Navigation">
      {visibleTabs.map((tab) => {
        const Icon = tab.icon;
        const isChats = tab.to === '/nachrichten';
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `mobile-nav__item ${isActive ? 'is-active' : ''}`}
          >
            <span className="mobile-nav__icon">
              <Icon size={21} strokeWidth={2} aria-hidden="true" />
              {isChats && user && unreadMessages > 0 && (
                <span className="mobile-nav__badge" aria-label={`${unreadMessages} ungelesene Nachrichten`}>
                  {unreadMessages > 9 ? '9+' : unreadMessages}
                </span>
              )}
            </span>
            <span>{tab.label}</span>
          </NavLink>
        );
      })}
      <Link to="/mehr" className={`mobile-nav__item ${moreActive ? 'is-active' : ''}`}>
        <span className="mobile-nav__icon">
          <Menu size={21} strokeWidth={2} aria-hidden="true" />
        </span>
        <span>Mehr</span>
      </Link>
    </nav>
  );
}
