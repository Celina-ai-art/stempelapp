import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Download,
  Info,
  Monitor,
  Moon,
  Palmtree,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { downloadBackup } from '../lib/backup';
import { formatNumber, initialsOf, parseDecimalInput } from '../lib/format';
import { cloneDefaultSettings } from '../lib/seed';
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
  const { state, updateSettings, setTheme, clearAllData, loadDemo, importBackup } = useApp();
  const { toast } = useToast();
  const { canInstall, installed, promptInstall } = useInstallPrompt();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Settings>(state.settings);
  const [hoursInput, setHoursInput] = useState<string[]>(() => state.settings.dailyHours.map((hour) => String(hour).replace('.', ',')));
  const [vacationInput, setVacationInput] = useState<string>(() => String(state.settings.vacationDays).replace('.', ','));
  const [dirty, setDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  useEffect(() => {
    if (dirty) return;
    setForm(state.settings);
    setHoursInput(state.settings.dailyHours.map((hour) => String(hour).replace('.', ',')));
    setVacationInput(String(state.settings.vacationDays).replace('.', ','));
  }, [state.settings, dirty]);

  const parsedHours = hoursInput.map((value) => parseDecimalInput(value) ?? 0);
  const weeklyHours = parsedHours.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
  const plannedDays = parsedHours.filter((value) => value > 0).length;

  const markDirty = () => {
    setDirty(true);
    setFormError(null);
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
    if (form.name.trim().length === 0) {
      setFormError('Bitte gib einen Namen an, damit dich Stempel begrüßen kann.');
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
    const vacation = parseDecimalInput(vacationInput);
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

  const syncDraftToDefaults = () => {
    const defaults = { ...cloneDefaultSettings(), theme: state.settings.theme };
    setDirty(false);
    setFormError(null);
    setForm(defaults);
    setHoursInput(defaults.dailyHours.map(String));
    setVacationInput(String(defaults.vacationDays));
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
                  placeholder="z. B. Freelance Design"
                  onChange={(event) => updateField('role', event.target.value)}
                />
              </div>
            </div>
            <p className="settings-preview">
              <span className="avatar avatar--lime avatar--sm">{initialsOf(form.name || 'Du')}</span>
              Vorschau: „{form.name.trim() ? `Hallo, ${namePreview}.` : 'Hallo, schön dass du da bist.'}“
            </p>
          </div>

          <div className="settings-section">
            <div className="settings-section__head">
              <span className="settings-section__icon settings-section__icon--sage" aria-hidden="true">
                <CalendarDays size={19} />
              </span>
              <div>
                <h2 className="settings-section__title">Wochenplan</h2>
                <p className="settings-section__desc">
                  Wie viele Stunden möchtest du an welchen Tagen arbeiten? Daraus berechnet Stempel dein Soll und
                  deinen Saldo.
                </p>
              </div>
            </div>

            <div className="weekday-grid">
              {hoursInput.map((value, index) => (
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
            <p className="form-hint">
              Tipp: Mit 0 Std. markierst du einen freien Tag. Samstag und Sonntag sind standardmäßig frei.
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
                  Dein jährlicher Urlaubsanspruch in Arbeitstagen. Er gilt für jedes Kalenderjahr.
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
                  value={vacationInput}
                  onChange={(event) => {
                    setVacationInput(event.target.value);
                    markDirty();
                  }}
                />
                <span className="input-affix__suffix">Tage</span>
              </div>
            </div>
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
                  Deine Zeiten liegen nur in diesem Browser. Sichere sie regelmäßig.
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
              <button type="button" className="data-action" onClick={() => setDemoConfirmOpen(true)}>
                <span className="data-action__icon data-action__icon--accent" aria-hidden="true">
                  <Sparkles size={17} />
                </span>
                <span className="data-action__text">
                  <strong>Beispieldaten laden</strong>
                  <small>Stempel mit realistischen Daten erkunden.</small>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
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
                  <small>Zeiten, Projekte und Abwesenheiten entfernen.</small>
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
                  Öffne das Browser-Menü und wähle <strong>„App installieren“</strong>. Auf dem iPhone: Teilen-Symbol
                  → <strong>„Zum Home-Bildschirm“</strong>.
                </span>
              </p>
            )}
            <p className="settings-about">
              Stempel 1.0 · Lokale Zeiterfassung · Keine Cloud, kein Konto.
            </p>
          </section>
        </aside>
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
              Die Datei <strong>{pendingImport.name}</strong> ersetzt alle aktuellen Projekte, Zeiten, Abwesenheiten
              und Einstellungen. Deine bisherigen Daten in diesem Browser werden überschrieben.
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
        open={demoConfirmOpen}
        onClose={() => setDemoConfirmOpen(false)}
        title="Beispieldaten laden?"
        message={
          <p>
            Alle aktuellen Projekte, Zeiten und Abwesenheiten werden durch die Beispieldaten ersetzt. Dein Design
            bleibt erhalten.
          </p>
        }
        confirmLabel="Beispieldaten laden"
        tone="primary"
        onConfirm={() => {
          loadDemo();
          syncDraftToDefaults();
          toast('Beispieldaten geladen – viel Spaß beim Entdecken.');
        }}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Wirklich alle Daten löschen?"
        message={
          <p>
            Alle Zeiten, Projekte und Abwesenheiten werden dauerhaft aus diesem Browser entfernt. Dein Profil und
            dein Wochenplan bleiben erhalten. Ein laufender Eintrag wird ebenfalls beendet.
          </p>
        }
        confirmLabel="Alles löschen"
        onConfirm={() => {
          clearAllData();
          handleDiscard();
          toast('Alle Daten gelöscht – du startest mit einem leeren Projekt.');
        }}
      />
    </div>
  );
}
