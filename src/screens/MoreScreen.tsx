import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  Lightbulb,
  LogIn,
  MessageCircle,
  Monitor,
  Moon,
  Settings2,
  Share,
  Smartphone,
  Sun,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { downloadBackup } from '../lib/backup';
import { employmentTypeLabel, normalizeEmploymentType } from '../lib/employment';
import { initialsOf } from '../lib/format';
import { canManageStudio, isRestrictedEmployee } from '../lib/permissions';
import { APP_RELEASE } from '../lib/seed';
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
  const { canInstall, installed, isIos, isAndroid, promptInstall } = useInstallPrompt();
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const nextTheme = cycleTheme(state.settings.theme);
  const ThemeIcon = state.settings.theme === 'light' ? Sun : state.settings.theme === 'dark' ? Moon : Monitor;
  const restricted = isRestrictedEmployee(user);
  const studioAccess = canManageStudio(user);
  const profileRole = user
    ? user.role === 'chef'
      ? 'Studioleitung'
      : `Mitarbeiter:in · ${employmentTypeLabel(normalizeEmploymentType(user.employmentType))}`
    : '';

  const handleExport = () => {
    downloadBackup(state);
    toast('Backup exportiert – bewahre die Datei gut auf.');
  };

  const handleInstall = async () => {
    if (installed) {
      toast('Stempel ist auf diesem Gerät bereits installiert.', 'info');
      return;
    }
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') toast('Stempel wird installiert – viel Spaß mit der App!');
      else if (outcome === 'dismissed') toast('Installation abgebrochen.', 'info');
      return;
    }
    setInstallHelpOpen(true);
  };

  const installHint = installed
    ? 'Stempel läuft bereits als App auf diesem Gerät'
    : isIos
      ? 'iPhone: Teilen-Symbol → „Zum Home-Bildschirm“'
      : isAndroid
        ? 'Android: Chrome-Menü → „App installieren“'
        : 'Auf iPhone, iPad und Android-Geräten installierbar';

  const installModalTitle = isIos
    ? 'Auf dem iPhone installieren'
    : isAndroid
      ? 'Auf Android installieren'
      : 'Stempel als App installieren';

  return (
    <div className="page page--more">
      <PageHeader
        eyebrow="Mehr"
        title={
          <>
            Alles an <em>einem Ort.</em>
          </>
        }
        subtitle={
          restricted
            ? 'Dein Bereich, private Nachrichten, freie Tage, Berichte und Ideen & Feedback – schnell erreichbar.'
            : 'Dein Bereich, private Nachrichten, Team, freie Tage, Ideen & Feedback und Einstellungen – schnell erreichbar.'
        }
      />

      {user ? (
        <Link to="/mein-bereich" className="card more-profile">
          <span className="avatar avatar--lg" style={{ backgroundColor: user.color, color: '#fff' }} aria-hidden="true">
            {initialsOf(user.name)}
          </span>
          <span className="more-profile__text">
            <strong>{user.name}</strong>
            <small>{profileRole} · Angemeldet</small>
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
            <small>Anmelden für Mein Bereich, Ideen &amp; Feedback und private Nachrichten</small>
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
        <Link to="/feedback" className="card more-tile more-tile--lilac">
          <span className="more-tile__icon" aria-hidden="true">
            <Lightbulb size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Ideen &amp; Feedback</strong>
            <small>
              {user?.role === 'chef'
                ? 'Ideen und Erfahrungen aus dem Team lesen und beantworten'
                : 'Erfahrung teilen und Ideen an die Studioleitung schicken'}
            </small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        {user?.role === 'chef' && (
          <Link to="/arbeitgeber" className="card more-tile more-tile--coral">
            <span className="more-tile__icon" aria-hidden="true">
              <Briefcase size={21} />
            </span>
            <span className="more-tile__text">
              <strong>Arbeitgeber</strong>
              <small>Urlaubsanträge entscheiden, Zeiten korrigieren &amp; Protokoll einsehen</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}
        {user?.role === 'chef' && (
          <Link to="/team" className="card more-tile more-tile--sky">
            <span className="more-tile__icon" aria-hidden="true">
              <UsersRound size={21} />
            </span>
            <span className="more-tile__text">
              <strong>Team</strong>
              <small>Zugänge, Rollen, Mitarbeiter-Typen &amp; Passwörter verwalten</small>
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
        <Link to="/kalender" className="card more-tile more-tile--sage">
          <span className="more-tile__icon" aria-hidden="true">
            <CalendarRange size={21} />
          </span>
          <span className="more-tile__text">
            <strong>Kalender</strong>
            <small>Urlaub, Krankheit &amp; Zeiten Tag für Tag</small>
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
        {studioAccess && (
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
        )}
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
        <button
          type="button"
          className={`card more-tile more-tile--mint more-tile--wide ${installed ? 'is-installed' : ''}`}
          onClick={() => void handleInstall()}
        >
          <span className="more-tile__icon" aria-hidden="true">
            {installed ? <CheckCircle2 size={21} /> : <Smartphone size={21} />}
          </span>
          <span className="more-tile__text">
            <strong>{installed ? 'Stempel ist als App installiert' : 'App installieren – iOS & Android'}</strong>
            <small>{installHint}</small>
          </span>
          {installed ? <CheckCircle2 size={18} aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
        </button>
        {studioAccess && (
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
        )}
      </div>

      <p className="more-foot">
        Stempel Studio {APP_RELEASE} · {user ? 'Deine Zeiten sind mit deinem Konto synchronisiert.' : 'Deine Zeiten bleiben lokal in diesem Browser.'}{' '}
        {studioAccess ? (
          <>
            Import und weitere Datenoptionen findest du in den <Link to="/einstellungen">Einstellungen</Link>.
          </>
        ) : (
          'Projekte, Einstellungen und Team verwaltet die Studioleitung.'
        )}
      </p>

      <Modal
        open={installHelpOpen}
        onClose={() => setInstallHelpOpen(false)}
        title={installModalTitle}
        subtitle="Stempel läuft nach der Installation im Vollbild wie eine native App – mit eigenem Icon auf dem Home-Bildschirm und Offline-Zugriff auf deine Zeiten."
        icon={<Smartphone size={20} />}
        size="sm"
      >
        <div className="install-guide">
          {isIos ? (
            <ol className="install-steps">
              <li>
                <span className="install-steps__num">1</span>
                <span>
                  Öffne Stempel in <strong>Safari</strong> auf dem iPhone oder iPad.
                </span>
              </li>
              <li>
                <span className="install-steps__num">2</span>
                <span>
                  Tippe unten auf das <Share size={15} aria-hidden="true" /> <strong>Teilen-Symbol</strong>.
                </span>
              </li>
              <li>
                <span className="install-steps__num">3</span>
                <span>
                  Wähle <strong>„Zum Home-Bildschirm“</strong> und bestätige mit <strong>„Hinzufügen“</strong>.
                </span>
              </li>
            </ol>
          ) : isAndroid ? (
            <ol className="install-steps">
              <li>
                <span className="install-steps__num">1</span>
                <span>
                  Öffne Stempel in <strong>Chrome</strong> auf deinem Android-Gerät.
                </span>
              </li>
              <li>
                <span className="install-steps__num">2</span>
                <span>
                  Tippe oben rechts auf das <strong>Dreipunkt-Menü</strong>.
                </span>
              </li>
              <li>
                <span className="install-steps__num">3</span>
                <span>
                  Wähle <strong>„App installieren“</strong> oder <strong>„Zum Startbildschirm hinzufügen“</strong>.
                </span>
              </li>
            </ol>
          ) : (
            <>
              <p className="install-guide__lead">
                <strong>iPhone / iPad (Safari):</strong> Teilen-Symbol → „Zum Home-Bildschirm“ → „Hinzufügen“.
              </p>
              <p className="install-guide__lead">
                <strong>Android (Chrome):</strong> Dreipunkt-Menü → „App installieren“ oder „Zum Startbildschirm
                hinzufügen“.
              </p>
              <p className="install-guide__lead">
                <strong>Desktop (Chrome / Edge):</strong> Symbol in der Adressleiste oder Browser-Menü → „App
                installieren“.
              </p>
            </>
          )}
          <p className="install-guide__note">
            Die App ist eine PWA – sie wird direkt aus dem Browser installiert und muss nicht über App Store oder Play
            Store geladen werden.
          </p>
        </div>
        <div className="modal__footer">
          <button type="button" className="btn btn--primary" onClick={() => setInstallHelpOpen(false)}>
            Verstanden
          </button>
        </div>
      </Modal>
    </div>
  );
}
