import { MailSettingsCard } from '../components/MailSettingsCard';
import { BUNDESLAENDER } from '../lib/holidays';
import { apiFetch } from '../lib/api';
import { useEffect, useRef, useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Download,
  Info,
  Mail,
  Monitor,
  Moon,
  Palmtree,
  RotateCcw,
  Save,
  Scale,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { downloadBackup } from '../lib/backup';
import {
  EMPLOYMENT_RULES,
  employmentRuleBullets,
  normalizeEmploymentType,
  vacationDaysHint,
  weeklyPlanHint,
} from '../lib/employment';
import { formatNumber, initialsOf, parseDecimalInput } from '../lib/format';
import { APP_RELEASE } from '../lib/seed';
import { isValidEmail } from '../lib/validation';
import type { RoundingMinutes, Settings, ThemeMode } from '../types';

const ROUNDING_OPTIONS: Array<{ value: RoundingMinutes; label: string }> = [
  { value: 0, label: 'Keine' },
  { value: 5, label: '5 Min.' },
  { value: 10, label: '10 Min.' },
  { value: 15, label: '15 Min.' },
];

const DAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

const THEME_OPTIONS: Array<{ mode: ThemeMode; label: string; hint: string; icon: typeof Sun }> = [
  { mode: 'light', label: 'Hell', hint: 'Warm & klar', icon: Sun },
  { mode: 'dark', label: 'Dunkel', hint: 'Für späte Stunden', icon: Moon },
  { mode: 'system', label: 'System', hint: 'Wie dein Gerät', icon: Monitor },
];

interface PendingImport {
  name: string;
  raw: string;
}

export function SettingsScreen() {
  const { state, updateSettings, setTheme, clearAllData, importBackup, withdrawVacationRequest } = useApp();
  const { user } = useAuth();
  const { toast } = useToast();
  const { canInstall, installed, isIos, isAndroid, promptInstall } = useInstallPrompt();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Settings>(state.settings);
  const [hoursInput, setHoursInput] = useState<string[]>(() => state.settings.dailyHours.map((hour) => String(hour).replace('.', ',')));
  const [vacationInput, setVacationInput] = useState<string>(() => String(state.settings.vacationDays).replace('.', ','));
  const [dirty, setDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);

  const refreshMailHealth = useCallback(() => {
    apiFetch('/api/health', { headers: { Accept: 'application/json' } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        setEmailConfigured(data && typeof data.emailConfigured === 'boolean' ? data.emailConfigured : null);
      })
      .catch(() => {
        setEmailConfigured(null);
      });
  }, []);

  useEffect(() => {
    refreshMailHealth();
  }, [refreshMailHealth]);

  useEffect(() => {
    if (dirty) return;
    setForm(state.settings);
    setHoursInput(state.settings.dailyHours.map((hour) => String(hour).replace('.', ',')));
    setVacationInput(String(state.settings.vacationDays).replace('.', ','));
  }, [state.settings, dirty]);

  // Bei angemeldeten Konten ist der Wochenplan serverseitig im Team gepflegt.
  const effectiveHoursInput = user
    ? state.settings.dailyHours.map((hour) => String(hour).replace('.', ','))
    : hoursInput;
  const parsedHours = effectiveHoursInput.map((value) => parseDecimalInput(value) ?? 0);
  const weeklyHours = parsedHours.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
  const plannedDays = parsedHours.filter((value) => value > 0).length;

  const activeEmploymentType = normalizeEmploymentType(user?.employmentType ?? state.settings.employmentType);
  const employmentRule = EMPLOYMENT_RULES[activeEmploymentType];
  const planHint = weeklyPlanHint(activeEmploymentType, weeklyHours);
  const parsedVacation = parseDecimalInput(vacationInput);
  const vacationHint =
    parsedVacation !== null ? vacationDaysHint(activeEmploymentType, parsedVacation) : null;

  const markDirty = () => {
    setDirty(true);
    setFormError(null);
  };

  const handleApplyEmploymentPreset = () => {
    if (user) return;
    setHoursInput(employmentRule.presetDailyHours.map((hour) => String(hour)));
    if (employmentRule.minVacationDays !== null) {
      const currentVacation = parseDecimalInput(vacationInput) ?? 0;
      if (currentVacation < employmentRule.minVacationDays) {
        setVacationInput(String(employmentRule.minVacationDays));
      }
    }
    markDirty();
    toast('Vorgabe übernommen – bitte noch speichern.', 'info');
  };

  const updateField = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    markDirty();
  };

  const updateHours = (index: number, value: string) => {
    setHoursInput((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
    markDirty();
  };

  const handleDiscard = () => {
    setDirty(false);
    setFormError(null);
    setForm(state.settings);
    setHoursInput(state.settings.dailyHours.map((hour) => String(hour).replace('.', ',')));
    setVacationInput(String(state.settings.vacationDays).replace('.', ','));
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form.email.trim() !== '' && !isValidEmail(form.email)) {
      setFormError('Bitte gib eine gültige E-Mail-Adresse für Bestätigungen an.');
      return;
    }
    if (form.approverEmail.trim() !== '' && !isValidEmail(form.approverEmail)) {
      setFormError('Bitte gib eine gültige E-Mail-Adresse für Genehmigungen an.');
      return;
    }
    const invalidDay = parsedHours.findIndex((value) => !Number.isFinite(value) || value < 0 || value > 24);
    if (invalidDay >= 0) {
      setFormError(`${DAY_NAMES[invalidDay]}: Bitte gib zwischen 0 und 24 Stunden an.`);
      return;
    }
    if (parsedHours.every((value) => value <= 0)) {
      setFormError('Bitte plane mindestens an einem Tag Arbeitsstunden ein.');
      return;
    }
    const vacation = user ? state.settings.vacationDays : parseDecimalInput(vacationInput);
    if (vacation === null || vacation < 0 || vacation > 365) {
      setFormError('Der Urlaubsanspruch muss zwischen 0 und 365 Tagen liegen.');
      return;
    }

    const next: Settings = {
      ...form,
      name: form.name.trim(),
      role: form.role.trim(),
      dailyHours: parsedHours as Settings['dailyHours'],
      vacationDays: Math.round(vacation * 2) / 2,
      theme: state.settings.theme,
      employmentType: normalizeEmploymentType(user?.employmentType ?? state.settings.employmentType),
    };
    updateSettings(next);
    setDirty(false);
    setFormError(null);
    toast('Einstellungen gespeichert.');
  };

  const handleThemeChange = (mode: ThemeMode) => {
    setForm((current) => ({ ...current, theme: mode }));
    markDirty();
    setTheme(mode);
  };

  const handleExport = () => {
    downloadBackup(state);
    toast('Backup exportiert – bewahre die Datei gut auf.');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast('Die Datei ist zu groß für ein Stempel-Backup (max. 3 MB).', 'error');
      return;
    }
    try {
      const raw = await file.text();
      setPendingImport({ name: file.name, raw });
      setImportOpen(true);
    } catch {
      toast('Die Datei konnte nicht gelesen werden.', 'error');
    }
  };

  const handleInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') toast('Stempel wird installiert – viel Spaß mit der App!');
    else if (outcome === 'dismissed') toast('Installation abgebrochen.', 'info');
    else toast('Die Installation ist in diesem Browser gerade nicht verfügbar.', 'info');
  };

  const namePreview = form.name.trim() || 'Du';

  return (
    <div className="page page--settings">
      <PageHeader
        eyebrow="Einstellungen"
        title={
          <>
            Dein Stempel, <em>deine Regeln.</em>
          </>
        }
        subtitle="Profil, Wochenplan, Urlaub und Daten – alles so, wie es zu dir passt."
      />

      <div className="settings-layout">
        <form className="card settings-card" onSubmit={handleSave} noValidate>
          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--coral" aria-hidden="true">
                <User size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Profil</h2>
                <p className="settings-section__desc">So begrüßt dich Stempel auf der Startseite.</p>
              </div>
            </div>
            <div className="form-grid form-grid--two">
              <div className="form-field">
                <label className="form-label" htmlFor="settings-name">
                  Name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  className="input"
                  value={form.name}
                  maxLength={80}
                  placeholder="z. B. Alex Berger"
                  onChange={(event) => updateField('name', event.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="settings-role">
                  Rolle oder Tätigkeit <span className="form-optional">optional</span>
                </label>
                <input
                  id="settings-role"
                  type="text"
                  className="input"
                  value={form.role}
                  maxLength={80}
                  placeholder="z. B. Art Direction & Design"
                  onChange={(event) => updateField('role', event.target.value)}
                />
              </div>
            </div>
            <p className="settings-preview">
              <span className="avatar avatar--lime avatar--sm">{initialsOf(form.name || 'Du')}</span>
              Vorschau: „{form.name.trim() ? `Hallo, ${namePreview}.` : 'Hallo, willkommen.'}“
            </p>
          </div>

          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--teal" aria-hidden="true">
                <Scale size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Mitarbeiter-Typ &amp; Regeln</h2>
                <p className="settings-section__desc">
                  Dein Mitarbeiter-Typ wird von der Studioleitung im Team festgelegt. Daraus ergeben sich die Vorgaben
                  für Wochenplan, Pausen und Urlaub.
                </p>
              </div>
            </div>

            <div className="employment-profile">
              <div className="employment-profile__head">
                <span className="employment-profile__label">Dein Mitarbeiter-Typ</span>
                <strong className="employment-profile__value">{employmentRule.label}</strong>
              </div>
              <p className="employment-profile__summary">{employmentRule.summary}</p>
              <ul className="employment-rules">
                {employmentRuleBullets(activeEmploymentType).map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
              <div className="employment-profile__foot">
                <span className="form-hint">
                  {user
                    ? 'Festgelegt durch die Studioleitung in „Team“. Abweichungen werden nur als Hinweis angezeigt.'
                    : 'Melde dich an, damit dein Mitarbeiter-Typ aus dem Team übernommen wird.'}
                </span>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={handleApplyEmploymentPreset}
                  disabled={Boolean(user)}
                  title={user ? 'Wird von der Studioleitung im Team gepflegt' : undefined}
                >
                  <RotateCcw size={14} aria-hidden="true" /> Vorgabe übernehmen
                </button>
              </div>
            </div>
          </div>

          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--sky" aria-hidden="true">
                <Mail size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Urlaub &amp; E-Mail-Benachrichtigungen</h2>
                <p className="settings-section__desc">
                  Wohin Bestätigungen und Genehmigungsanfragen für deine Urlaubsanträge gehen sollen.
                </p>
              </div>
            </div>
            <div className="form-grid form-grid--two">
              <div className="form-field">
                <label className="form-label" htmlFor="settings-email">
                  Deine E-Mail <span className="form-optional">für Bestätigungen</span>
                </label>
                <input
                  id="settings-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="input"
                  value={form.email}
                  maxLength={254}
                  placeholder="du@beispiel.de"
                  onChange={(event) => updateField('email', event.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="settings-approver-email">
                  E-Mail Genehmigung <span className="form-optional">Führungskraft</span>
                </label>
                <input
                  id="settings-approver-email"
                  type="email"
                  inputMode="email"
                  className="input"
                  value={form.approverEmail}
                  maxLength={254}
                  placeholder="führung@beispiel.de"
                  onChange={(event) => updateField('approverEmail', event.target.value)}
                />
              </div>
            </div>
            <p className="form-hint">
              Bei einem Urlaubsantrag bekommst du eine Eingangsbestätigung an deine Adresse. Die zweite Adresse erhält
              die Genehmigungsanfrage mit Link; nach der Entscheidung bekommst du wiederum eine E-Mail.
            </p>
            {emailConfigured === false && (
              <div className="mail-status mail-status--warn">
                <Info size={16} aria-hidden="true" />
                <span>
                  Der E-Mail-Versand ist noch nicht eingerichtet. Urlaubsanträge werden gespeichert und können über
                  den Genehmigungslink in der Antragsliste manuell genehmigt werden; Bestätigungsmails werden erst
                  nach Einrichtung des Versanddienstes versendet.
                </span>
              </div>
            )}
            {emailConfigured === true && (
              <div className="mail-status mail-status--ok">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>E-Mail-Versand ist aktiv.</span>
              </div>
            )}
          </div>

          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--sage" aria-hidden="true">
                <CalendarDays size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Wochenplan</h2>
                <p className="settings-section__desc">
                  {user
                    ? 'Dein Wochenplan wird von der Studioleitung im Team gepflegt. Daraus berechnet Stempel dein Soll und deinen Saldo.'
                    : 'Wie viele Stunden möchtest du an welchen Tagen arbeiten? Daraus berechnet Stempel dein Soll und deinen Saldo.'}
                </p>
              </div>
            </div>

            <div className="weekday-grid">
              {effectiveHoursInput.map((value, index) => (
                <div key={DAY_LABELS[index]} className="weekday-field">
                  <label htmlFor={`settings-day-${index}`} title={DAY_NAMES[index]}>
                    {DAY_LABELS[index]}
                  </label>
                  <div className="weekday-field__input">
                    <input
                      id={`settings-day-${index}`}
                      type="text"
                      inputMode="decimal"
                      className="input"
                      value={value}
                      placeholder="0"
                      aria-label={`${DAY_NAMES[index]}: Stunden`}
                      disabled={Boolean(user)}
                      onChange={(event) => updateHours(index, event.target.value)}
                    />
                    <span>Std.</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="week-plan-summary">
              <div>
                <span>Wochensoll</span>
                <strong>{formatNumber(weeklyHours, Number.isInteger(weeklyHours) ? 0 : 2)} Std.</strong>
              </div>
              <div>
                <span>Arbeitstage</span>
                <strong>{plannedDays}</strong>
              </div>
              <div>
                <span>Ø pro Arbeitstag</span>
                <strong>
                  {plannedDays > 0 ? `${formatNumber(weeklyHours / plannedDays, Number.isInteger(weeklyHours / plannedDays) ? 0 : 1)} Std.` : '–'}
                </strong>
              </div>
            </div>
            {planHint && (
              <p className="rule-hint" role="note">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{planHint}</span>
              </p>
            )}
            <p className="form-hint">
              {user
                ? 'Arbeitszeit und Urlaubsanspruch werden von der Studioleitung unter Team → Bearbeiten gepflegt und gelten auf allen Geräten.'
                : 'Tipp: Mit 0 Std. markierst du einen freien Tag. Samstag und Sonntag sind standardmäßig frei.'}
            </p>
          </div>

          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--teal" aria-hidden="true">
                <Clock size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Zeiterfassung</h2>
                <p className="settings-section__desc">
                  Lege fest, ob abgeschlossene Arbeitsblöcke gerundet werden sollen.
                </p>
              </div>
            </div>
            <div className="form-field">
              <span className="form-label">Arbeitszeit runden</span>
              <div className="segmented" role="radiogroup" aria-label="Arbeitszeit runden">
                {ROUNDING_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={form.roundingMinutes === option.value}
                    className={`segmented__btn ${form.roundingMinutes === option.value ? 'is-active' : ''}`}
                    onClick={() => updateField('roundingMinutes', option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="form-hint">
                {form.roundingMinutes === 0
                  ? 'Die Arbeitszeit wird sekundengenau erfasst.'
                  : `Abgeschlossene Arbeitsblöcke werden auf ${form.roundingMinutes} Minuten gerundet. Pausen und laufende Einträge bleiben sekundengenau.`}
              </p>
            </div>
          </div>

          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--sun" aria-hidden="true">
                <Palmtree size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Urlaub</h2>
                <p className="settings-section__desc">
                  {user
                    ? 'Dein jährlicher Urlaubsanspruch in Arbeitstagen – festgelegt von der Studioleitung im Team.'
                    : 'Dein jährlicher Urlaubsanspruch in Arbeitstagen. Er gilt für jedes Kalenderjahr.'}
                </p>
              </div>
            </div>
            <div className="form-field form-field--narrow">
              <label className="form-label" htmlFor="settings-vacation">
                Urlaubsanspruch pro Jahr
              </label>
              <div className="input-affix">
                <input
                  id="settings-vacation"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={user ? String(state.settings.vacationDays).replace('.', ',') : vacationInput}
                  disabled={Boolean(user)}
                  onChange={(event) => {
                    setVacationInput(event.target.value);
                    markDirty();
                  }}
                />
                <span className="input-affix__suffix">Tage</span>
              </div>
              {user && (
                <p className="form-hint">
                  {user.role === 'chef' ? (
                    <>
                      Deinen eigenen Anspruch änderst du unter <Link to="/team">Team → Bearbeiten</Link>.
                    </>
                  ) : (
                    'Dein Urlaubsanspruch wird von der Studioleitung im Team gepflegt und gilt auf allen Geräten.'
                  )}
                </p>
              )}
            </div>
            <div className="form-field settings-federal-field">
              <label className="form-label" htmlFor="settings-federal-state">
                Bundesland für Feiertagsanrechnung
              </label>
              <select
                id="settings-federal-state"
                className="input"
                value={form.federalState ?? 'ALL'}
                onChange={(event) => updateField('federalState', event.target.value as Settings['federalState'])}
              >
                <option value="ALL">Nur bundesweite Feiertage (alle Bundesländer)</option>
                {BUNDESLAENDER.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name} ({b.code}) – inkl. Landesfeiertage
                  </option>
                ))}
              </select>
              <p className="form-hint">
                Gesetzliche Feiertage werden automatisch mit <strong>8 Stunden pro Arbeitstag</strong> angerechnet.
                Bundesweite Feiertage gelten immer; Landesfeiertage für das gewählte Bundesland.
              </p>
            </div>

            {vacationHint && (
              <p className="rule-hint" role="note">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{vacationHint}</span>
              </p>
            )}
          </div>

          <div className="settings-savebar">
            <div className="settings-savebar__state" aria-live="polite">
              {formError ? (
                <span className="settings-savebar__error">{formError}</span>
              ) : dirty ? (
                <span className="settings-savebar__dirty">
                  <span className="status-dot" aria-hidden="true" /> Ungespeicherte Änderungen
                </span>
              ) : (
                <span className="settings-savebar__saved">
                  <CheckCircle2 size={16} aria-hidden="true" /> Alles gespeichert
                </span>
              )}
            </div>
            <div className="settings-savebar__actions">
              <button type="button" className="btn btn--ghost" onClick={handleDiscard} disabled={!dirty}>
                <RotateCcw size={16} aria-hidden="true" /> Verwerfen
              </button>
              <button type="submit" className="btn btn--primary" disabled={!dirty}>
                <Save size={17} aria-hidden="true" /> Änderungen speichern
              </button>
            </div>
          </div>
        </form>

        <aside className="settings-side">
          <section className="card settings-side-card">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--lilac" aria-hidden="true">
                <Sun size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Darstellung</h2>
                <p className="settings-section__desc">Wähle das Design, das gerade zu dir passt.</p>
              </div>
            </div>
            <div className="theme-picker" role="radiogroup" aria-label="Design">
              {THEME_OPTIONS.map((option) => {
                const Icon = option.icon;
                const active = state.settings.theme === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`theme-option ${active ? 'is-active' : ''}`}
                    onClick={() => handleThemeChange(option.mode)}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>
                      <strong>{option.label}</strong>
                      <small>{option.hint}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card settings-side-card">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--sky" aria-hidden="true">
                <Database size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Daten &amp; Backup</h2>
                <p className="settings-section__desc">
                  Deine Zeiten sind mit deinem Konto synchronisiert. Ein regelmäßiges Backup ist trotzdem sinnvoll.
                </p>
              </div>
            </div>

            <div className="data-actions">
              <button type="button" className="data-action" onClick={handleExport}>
                <span className="data-action__icon" aria-hidden="true">
                  <Download size={17} />
                </span>
                <span className="data-action__text">
                  <strong>Backup exportieren</strong>
                  <small>Alle Daten als JSON-Datei sichern.</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <button type="button" className="data-action" onClick={() => fileInputRef.current?.click()}>
                <span className="data-action__icon" aria-hidden="true">
                  <Upload size={17} />
                </span>
                <span className="data-action__text">
                  <strong>Backup importieren</strong>
                  <small>Eine gesicherte JSON-Datei einlesen.</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  void handleImportFile(file);
                }}
              />
              <button
                type="button"
                className="data-action data-action--danger"
                onClick={() => setClearConfirmOpen(true)}
              >
                <span className="data-action__icon data-action__icon--danger" aria-hidden="true">
                  <Trash2 size={17} />
                </span>
                <span className="data-action__text">
                  <strong>Alle Daten löschen</strong>
                  <small>Zeiten, Projekte, Abwesenheiten &amp; Anträge entfernen.</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>

          <section className="card settings-side-card">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--mint" aria-hidden="true">
                <Smartphone size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Stempel als App</h2>
                <p className="settings-section__desc">
                  Installiere Stempel auf deinem Gerät – mit Offline-Zugriff auf deine Zeiten.
                </p>
              </div>
            </div>

            {installed ? (
              <p className="install-state">
                <CheckCircle2 size={17} aria-hidden="true" /> Stempel ist auf diesem Gerät installiert.
              </p>
            ) : canInstall ? (
              <button type="button" className="btn btn--primary btn--full" onClick={() => void handleInstall()}>
                <Download size={17} aria-hidden="true" /> App installieren
              </button>
            ) : (
              <p className="settings-note">
                <Info size={16} aria-hidden="true" />
                <span>
                  {isIos ? (
                    <>
                      Auf dem iPhone/iPad: Tippe in <strong>Safari</strong> auf das Teilen-Symbol und wähle{' '}
                      <strong>„Zum Home-Bildschirm“</strong> → <strong>„Hinzufügen“</strong>.
                    </>
                  ) : isAndroid ? (
                    <>
                      Auf Android: Öffne das <strong>Chrome-Menü (⋮)</strong> und wähle{' '}
                      <strong>„App installieren“</strong> oder <strong>„Zum Startbildschirm hinzufügen“</strong>.
                    </>
                  ) : (
                    <>
                      Öffne das Browser-Menü und wähle <strong>„App installieren“</strong>. Auf dem iPhone: in Safari
                      Teilen-Symbol → <strong>„Zum Home-Bildschirm“</strong>.
                    </>
                  )}
                </span>
              </p>
            )}
            <p className="settings-about">
              Stempel Studio {APP_RELEASE} · Zeiten lokal, Team &amp; Nachrichten sicher auf Vercel.
            </p>
          </section>
        </aside>

        <div className="settings-mail-config-wrap">
          <MailSettingsCard onSaved={refreshMailHealth} />
        </div>
      </div>

      <ConfirmDialog
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setPendingImport(null);
        }}
        title="Backup importieren?"
        message={
          pendingImport ? (
            <p>
              Die Datei <strong>{pendingImport.name}</strong> ersetzt alle aktuellen Projekte, Zeiten, Abwesenheiten,
              Urlaubsanträge und Einstellungen. Deine bisherigen Daten in diesem Browser werden überschrieben.
            </p>
          ) : null
        }
        confirmLabel="Backup importieren"
        tone="primary"
        onConfirm={() => {
          if (!pendingImport) return;
          const result = importBackup(pendingImport.raw);
          if (!result.ok) {
            toast(result.error, 'error');
            return;
          }
          setDirty(false);
          toast('Backup importiert – deine Daten sind wieder da.');
        }}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Wirklich alle Daten löschen?"
        message={
          <p>
            Alle Zeiten, Projekte, Abwesenheiten und Urlaubsanträge werden dauerhaft aus diesem Browser entfernt.
            Offene Urlaubsanträge werden zurückgezogen. Dein Profil, Wochenplan und Design bleiben erhalten. Ein
            laufender Eintrag wird ebenfalls beendet – der Saldo startet wieder bei null.
          </p>
        }
        confirmLabel="Alles löschen"
        onConfirm={() => {
          const pendingToWithdraw = state.vacationRequests.filter(
            (request) => request.status === 'pending' && request.manageToken,
          );
          if (pendingToWithdraw.length > 0) {
            void Promise.allSettled(
              pendingToWithdraw.map((request) => withdrawVacationRequest(request.id)),
            );
          }
          clearAllData();
          handleDiscard();
          toast('Alle Daten gelöscht – du startest bei null.');
        }}
      />
    </div>
  );
}
