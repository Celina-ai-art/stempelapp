import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, RefreshCw, ShieldCheck, User } from 'lucide-react';
import { BrandMark } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/mein-bereich';
  return value;
}

export function LoginScreen() {
  const { user, loading, setupRequired, apiAvailable, login, setupStudio } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to={next} replace />;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (setupRequired) {
      if (name.trim().length < 2) {
        setError('Bitte gib deinen Namen an (mindestens 2 Zeichen).');
        return;
      }
      if (password.length < 8) {
        setError('Das Passwort muss mindestens 8 Zeichen lang sein.');
        return;
      }
      if (password !== repeatPassword) {
        setError('Die beiden Passwörter stimmen nicht überein.');
        return;
      }
      setSubmitting(true);
      const result = await setupStudio(name, email, password);
      setSubmitting(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast('Studio eingerichtet – willkommen!');
      navigate(next, { replace: true });
      return;
    }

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
                Du legst zuerst die Studioleitung an. Danach kannst du im Team-Bereich Mitarbeiter:innen einladen und
                private Nachrichten schreiben.
              </p>
              <form className="form auth-form" onSubmit={handleSubmit} noValidate>
                <div className="form-field">
                  <label className="form-label" htmlFor="setup-name">
                    Dein Name
                  </label>
                  <div className="input-wrap">
                    <User size={17} className="input-wrap__icon" aria-hidden="true" />
                    <input
                      id="setup-name"
                      type="text"
                      className="input input--with-icon"
                      placeholder="z. B. Kim Muster"
                      autoComplete="name"
                      value={name}
                      maxLength={80}
                      onChange={(event) => {
                        setName(event.target.value);
                        setError(null);
                      }}
                      data-autofocus
                      required
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="setup-email">
                    E-Mail-Adresse
                  </label>
                  <div className="input-wrap">
                    <Mail size={17} className="input-wrap__icon" aria-hidden="true" />
                    <input
                      id="setup-email"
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
                      required
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="setup-password">
                    Passwort <span className="form-optional">mindestens 8 Zeichen</span>
                  </label>
                  <div className="auth-password">
                    <input
                      id="setup-password"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      placeholder="Sicheres Passwort wählen"
                      autoComplete="new-password"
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
                <div className="form-field">
                  <label className="form-label" htmlFor="setup-password-repeat">
                    Passwort wiederholen
                  </label>
                  <input
                    id="setup-password-repeat"
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    placeholder="Passwort erneut eingeben"
                    autoComplete="new-password"
                    value={repeatPassword}
                    maxLength={200}
                    onChange={(event) => {
                      setRepeatPassword(event.target.value);
                      setError(null);
                    }}
                    required
                  />
                </div>

                {error && (
                  <div className="form-error" role="alert">
                    <AlertCircle size={17} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="btn btn--primary btn--lg btn--full" disabled={submitting}>
                  {submitting ? 'Studio wird eingerichtet …' : 'Studio einrichten'}
                  {!submitting && <ArrowRight size={18} aria-hidden="true" />}
                </button>
              </form>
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
                Melde dich an, um deinen persönlichen Bereich, dein Postfach und das Team zu sehen.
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
                  Dein Zugang wird von deiner Studioleitung angelegt. Passwort vergessen? Dann kann sie dir ein neues
                  Startpasswort geben.
                </p>
              </div>
              <p className="auth-note">
                Du möchtest nur deine Zeit erfassen? <Link to="/">Ohne Anmeldung weitermachen</Link>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
