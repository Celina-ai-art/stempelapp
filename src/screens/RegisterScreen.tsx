import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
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

/**
 * Registrierung – ausschließlich für Arbeitgeber:innen (Rolle `chef`).
 * Sie ist nur beim allerersten Start möglich, solange noch kein Studio
 * besteht. Sobald ein Studio eingerichtet ist, bleibt sie geschlossen:
 * weitere Arbeitgeber- oder Mitarbeiterkonten legt die Studioleitung im Team an.
 */
export function RegisterScreen() {
  const { user, loading, setupRequired, apiAvailable, storageError, setupStudio, refreshAuth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to={user.role === 'chef' ? '/arbeitgeber' : '/mein-bereich'} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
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
    toast('Studio eingerichtet – willkommen im Arbeitgeberbereich!');
    navigate('/arbeitgeber', { replace: true });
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
              Registrierung nur für Arbeitgeber:innen: Richte dein Studio ein, lege Zugänge für dein Team an und behalte
              Urlaub und Arbeitszeiten im Blick.
            </p>
          </div>
          <div className="auth-art__footer">
            <span>
              <Lock size={14} aria-hidden="true" /> Nur für Arbeitgeber:innen
            </span>
            <span>
              <ShieldCheck size={14} aria-hidden="true" /> Geschützter Arbeitgeberbereich
            </span>
          </div>
        </aside>

        <section className="auth-card card" aria-label="Registrierung für Arbeitgeber:innen">
          <div className="auth-card__mobile-brand">
            <BrandMark size={34} />
            <span>
              stempel<span>.</span>
            </span>
          </div>

          {loading ? (
            <div className="auth-loading">
              <RefreshCw size={22} className="spin" aria-hidden="true" />
              <p>Registrierung wird geprüft …</p>
            </div>
          ) : storageError ? (
            <div className="auth-message" role="alert">
              <span className="auth-message__icon" aria-hidden="true">
                <AlertCircle size={26} />
              </span>
              <p className="eyebrow">Registrierung · nur für Arbeitgeber:innen</p>
              <h1>Datenspeicher vorübergehend nicht erreichbar.</h1>
              <p>{storageError}</p>
              <p>
                Die Registrierung pausiert, solange der Speicher nicht lesbar ist. Bereits vorhandene Studios und Konten
                werden so nie versehentlich überschrieben.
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
              <h1>Registrierung ist hier nicht verfügbar.</h1>
              <p>
                Die Registrierung läuft über die Vercel-Umgebung. Öffne die Live-App oder starte lokal
                <code> npx vercel dev</code>.
              </p>
              <Link to="/" className="btn btn--primary">
                <ArrowLeft size={17} aria-hidden="true" /> Zur Zeiterfassung
              </Link>
            </div>
          ) : !setupRequired ? (
            <div className="auth-message register-closed">
              <span className="auth-message__icon" aria-hidden="true">
                <Briefcase size={26} />
              </span>
              <p className="eyebrow">Registrierung · nur für Arbeitgeber:innen</p>
              <h1>Euer Studio ist bereits eingerichtet.</h1>
              <p>
                Die Registrierung ist nur für Arbeitgeber:innen und nur beim ersten Einrichten möglich. Weitere
                Arbeitgeber- oder Mitarbeiterkonten legt die Studioleitung im Team an.
              </p>
              <div className="auth-info">
                <UserRound size={15} aria-hidden="true" />
                <p>
                  Du bist Arbeitnehmer:in? Deinen Zugang legt deine Arbeitgeber:in an – melde dich einfach mit deinen
                  Zugangsdaten an.
                </p>
              </div>
              <Link to="/login" className="btn btn--primary btn--lg btn--full">
                <ArrowRight size={18} aria-hidden="true" /> Zur Anmeldung
              </Link>
              <p className="auth-note">
                Du möchtest nur deine Zeit erfassen? <Link to="/">Ohne Anmeldung weitermachen</Link>
              </p>
            </div>
          ) : (
            <>
              <p className="eyebrow">Registrierung · nur für Arbeitgeber:innen</p>
              <h1 className="auth-title">
                Richte dein <em>Studio ein.</em>
              </h1>
              <p className="auth-subtitle">
                Du legst das Konto der Arbeitgeber:in (Studioleitung) an. Danach kannst du im Arbeitgeberbereich
                Urlaubsanträge entscheiden und Arbeitszeiten korrigieren – Mitarbeiter:innen-Zugänge legst du im Team
                an.
              </p>
              <form className="form auth-form" onSubmit={handleSubmit} noValidate>
                <div className="form-field">
                  <label className="form-label" htmlFor="register-name">
                    Dein Name
                  </label>
                  <div className="input-wrap">
                    <UserRound size={17} className="input-wrap__icon" aria-hidden="true" />
                    <input
                      id="register-name"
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
                  <label className="form-label" htmlFor="register-email">
                    E-Mail-Adresse
                  </label>
                  <div className="input-wrap">
                    <Mail size={17} className="input-wrap__icon" aria-hidden="true" />
                    <input
                      id="register-email"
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
                  <label className="form-label" htmlFor="register-password">
                    Passwort <span className="form-optional">mindestens 8 Zeichen</span>
                  </label>
                  <div className="auth-password">
                    <input
                      id="register-password"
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
                  <label className="form-label" htmlFor="register-password-repeat">
                    Passwort wiederholen
                  </label>
                  <input
                    id="register-password-repeat"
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
                  {submitting ? 'Studio wird eingerichtet …' : 'Als Arbeitgeber:in registrieren'}
                  {!submitting && <ArrowRight size={18} aria-hidden="true" />}
                </button>
              </form>
              <div className="auth-info">
                <UserRound size={15} aria-hidden="true" />
                <p>
                  Du bist Arbeitnehmer:in? Die Registrierung ist nur für Arbeitgeber:innen – deinen Zugang legt deine
                  Arbeitgeber:in an.{' '}
                  <Link to="/login" className="auth-inline-link">
                    Zur Anmeldung
                  </Link>
                </p>
              </div>
              <p className="auth-note">
                Nur Zeit erfassen? <Link to="/">Ohne Anmeldung weitermachen</Link>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
