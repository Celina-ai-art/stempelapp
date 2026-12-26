import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { initialsOf } from '../lib/format';
import { cycleTheme } from '../lib/theme';
import { Brand } from './Logo';

const themeLabels = { light: 'Hell', dark: 'Dunkel', system: 'System' } as const;

const tabs = [
  { to: '/', label: 'Heute', icon: LayoutDashboard, end: true },
  { to: '/zeiten', label: 'Zeiten', icon: Clock, end: false },
  { to: '/projekte', label: 'Projekte', icon: FolderKanban, end: false },
  { to: '/berichte', label: 'Berichte', icon: BarChart3, end: false },
];

const morePaths = ['/mehr', '/abwesenheiten', '/einstellungen'];

export function MobileTopbar() {
  const { state, setTheme } = useApp();
  const ThemeIcon = state.settings.theme === 'light' ? Sun : state.settings.theme === 'dark' ? Moon : Monitor;
  const nextTheme = cycleTheme(state.settings.theme);

  return (
    <header className="mobile-top">
      <Link to="/" className="mobile-top__brand" aria-label="Stempel – zur Startseite">
        <Brand compact />
      </Link>
      <div className="mobile-top__right">
        {state.isDemo && <span className="side-demo">Demo</span>}
        <button
          type="button"
          className="icon-btn icon-btn--soft"
          onClick={() => setTheme(nextTheme)}
          aria-label={`Design wechseln zu ${themeLabels[nextTheme]}`}
        >
          <ThemeIcon size={18} aria-hidden="true" />
        </button>
        <Link to="/einstellungen" className="avatar avatar--lime avatar--sm" aria-label="Einstellungen und Profil">
          {initialsOf(state.settings.name)}
        </Link>
      </div>
    </header>
  );
}

export function MobileNav() {
  const location = useLocation();
  const moreActive = morePaths.some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`));

  return (
    <nav className="mobile-nav" aria-label="Mobile Navigation">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `mobile-nav__item ${isActive ? 'is-active' : ''}`}
          >
            <Icon size={21} strokeWidth={2} aria-hidden="true" />
            <span>{tab.label}</span>
          </NavLink>
        );
      })}
      <Link to="/mehr" className={`mobile-nav__item ${moreActive ? 'is-active' : ''}`}>
        <Menu size={21} strokeWidth={2} aria-hidden="true" />
        <span>Mehr</span>
      </Link>
    </nav>
  );
}
