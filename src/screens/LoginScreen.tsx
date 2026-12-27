import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { BrandMark } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/mein-bereich';
  return value;
}

/**
 * Gemeinsame Anmeldung für Arbeitnehmer:innen und Arbeitgeber:innen.
 * Die Registrierung eines Studios ist ausschließlich Arbeitgeber:innen
 * vorbehalten und liegt auf einer eigenen Maske (/registrieren) – hier wird
 * sie nur beim allerersten Start verlinkt, solange noch kein Studio besteht.
 */
export function LoginScreen() {
  const { user, loading, setupRequired, apiAvailable, storageError, login, refreshAuth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to={next} replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    const result = await login(email, password);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(`Willkommen zurück, ${result.data.name.split(/\s+/)[0]}!`);
    navigate(next, { replace: true });
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-art">
          <div className="auth-art__brand">
            <BrandMark size={42} />
            <span className="auth-art__word">
              stempel<span>.</span>
            </span>
          </div>
          <div className="auth-art__copy">
            <p className="auth-art__eyebrow">Stempel Studio</p>
            <h1>
              Dein Studio.
              <br />
              <em>Deine Zeit.</em>
              <br />
              Eure Nachrichten.
            </h1>
            <p className="auth-art__text">
              Zeiterfassung, Urlaubsanträge und private Nachrichten – gemacht für Designagenturen, die Nähe und
              Klarheit lieben.
            </p>
          </div>
          <div className="auth-art__footer">
            <span>
              <Lock size={14} aria-hidden="true" /> Private Nachrichten
            </span>
            <span>
              <ShieldCheck size={14} aria-hidden="true" /> Nur für euer Team
            </span>
          </div>
        </aside>

        <section className="auth-card card" aria-label="Anmeldung">
          <div className="auth-card__mobile-brand">
            <BrandMark size={34} />
            <span>
              stempel<span>.</span>
            </span>
          </div>

          {loading ? (
            <div className="auth-loading">
              <RefreshCw size={22} className="spin" aria-hidden="true" />
              <p>Anmeldung wird geprüft …</p>
            </div>
          ) : storageError ? (
            <div className="auth-message" role="alert">
              <span className="auth-message__icon" aria-hidden="true">
                <AlertCircle size={26} />
              </span>
              <p className="eyebrow">Verbindung zum Datenspeicher</p>
              <h1>Datenspeicher vorübergehend nicht erreichbar.</h1>
              <p>{storageError}</p>
              <p>
                Bestehende Konten und Urlaubsanträge bleiben dabei erhalten. Sobald der Speicher wieder erreichbar ist,
                kannst du dich wie gewohnt anmelden.
              </p>
              <button type="button" className="btn btn--primary btn--lg btn--full" onClick={() => void refreshAuth()}>
                <RefreshCw size={17} aria-hidden="true" /> Verbindung erneut prüfen
              </button>
              <p className="auth-note">
                Du möchtest lokal deine Zeit erfassen? <Link to="/">Ohne Anmeldung weitermachen</Link>
              </p>
            </div>
          ) : !apiAvailable ? (
            <div className="auth-message">
              <span className="auth-message__icon" aria-hidden="true">
                <AlertCircle size={26} />
              </span>
              <h1>Team-Funktionen sind hier nicht verfügbar.</h1>
              <p>
                Anmeldung, Team und Nachrichten laufen über die Vercel-Umgebung. Öffne die Live-App oder starte lokal
                <code> npx vercel dev</code>. Die Zeiterfassung selbst funktioniert weiterhin ohne Anmeldung.
              </p>
              <Link to="/" className="btn btn--primary">
                <ArrowLeft size={17} aria-hidden="true" /> Zur Zeiterfassung
              </Link>
            </div>
          ) : setupRequired ? (
            <>
              <p className="eyebrow">Erster Start</p>
              <h1 className="auth-title">
                Richte dein <em>Studio ein.</em>
              </h1>
              <p className="auth-subtitle">
                Die Registrierung ist nur für <strong>Arbeitgeber:innen</strong> bestimmt. Als Arbeitgeber:in
                (Studioleitung) legst du das Studio an – Mitarbeiter:innen erhalten ihren Zugang danach von dir im
                Team.
              </p>
              <Link to="/registrieren" className="btn btn--primary btn--lg btn--full auth-cta">
                <Briefcase size={18} aria-hidden="true" />
                Registrierung für Arbeitgeber:innen
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <div className="auth-info">
                <UserRound size={15} aria-hidden="true" />
                <p>
                  Du bist Arbeitnehmer:in? Sobald dein Studio eingerichtet ist, kannst du dich hier mit deinem Zugang
                  anmelden. Dein Konto legt deine Arbeitgeber:in an.
                </p>
              </div>
              <p className="auth-note">
                Du möchtest nur schnell deine Zeit erfassen? <Link to="/">Ohne Anmeldung weitermachen</Link>
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow">Willkommen zurück</p>
              <h1 className="auth-title">
                Schön, dass du <em>da bist.</em>
              </h1>
              <p className="auth-subtitle">
                Anmeldung für <strong>Arbeitnehmer:innen und Arbeitgeber:innen</strong> – mit deinem Zugang siehst du
                deinen persönlichen Bereich, dein Postfach und je nach Rolle den Arbeitgeberbereich.
              </p>
              <form className="form auth-form" onSubmit={handleSubmit} noValidate>
                <div className="form-field">
                  <label className="form-label" htmlFor="login-email">
                    E-Mail-Adresse
                  </label>
                  <div className="input-wrap">
                    <Mail size={17} className="input-wrap__icon" aria-hidden="true" />
                    <input
                      id="login-email"
                      type="email"
                      inputMode="email"
                      className="input input--with-icon"
                      placeholder="du@studio.de"
                      autoComplete="email"
                      value={email}
                      maxLength={254}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setError(null);
                      }}
                      data-autofocus
                      required
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="login-password">
                    Passwort
                  </label>
                  <div className="auth-password">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      placeholder="Dein Passwort"
                      autoComplete="current-password"
                      value={password}
                      maxLength={200}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setError(null);
                      }}
                      required
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--ghost auth-password__toggle"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                    >
                      {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="form-error" role="alert">
                    <AlertCircle size={17} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="btn btn--primary btn--lg btn--full" disabled={submitting}>
                  {submitting ? 'Anmeldung läuft …' : 'Anmelden'}
                  {!submitting && <ArrowRight size={18} aria-hidden="true" />}
                </button>
              </form>
              <div className="auth-info">
                <Lock size={15} aria-hidden="true" />
                <p>
                  Dein Zugang wird von deiner Arbeitgeber:in (Studioleitung) angelegt. Passwort vergessen? Dann kann sie
                  dir ein neues Startpasswort geben.
                </p>
              </div>
              <p className="auth-note">
                Du möchtest nur deine Zeit erfassen? <Link to="/">Ohne Anmeldung weitermachen</Link>
              </p>
              <p className="auth-note auth-note--muted">
                Arbeitgeber:in ohne Konto? <Link to="/registrieren">Zur Registrierung für Arbeitgeber:innen</Link>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
