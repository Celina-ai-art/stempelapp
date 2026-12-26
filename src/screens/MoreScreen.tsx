import { Link } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  ChevronRight,
  Database,
  Monitor,
  Moon,
  Settings2,
  Sun,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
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
        subtitle="Profil, freie Tage, Einstellungen und Backup – schnell erreichbar."
      />

      <Link to="/einstellungen" className="card more-profile">
        <span className="avatar avatar--lime avatar--lg">{initialsOf(state.settings.name)}</span>
        <span className="more-profile__text">
          <strong>{state.settings.name}</strong>
          <small>{state.settings.role || 'Persönliche Zeiterfassung'}</small>
        </span>
        <ChevronRight size={19} aria-hidden="true" />
      </Link>

      <div className="more-grid">
        <Link to="/abwesenheiten" className="card more-tile more-tile--coral">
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
        Stempel 1.0 · Deine Daten bleiben lokal in diesem Browser. Import und weitere Datenoptionen findest du in den{' '}
        <Link to="/einstellungen">Einstellungen</Link>.
      </p>
    </div>
  );
}
