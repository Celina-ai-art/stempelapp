import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { useAuth } from '../context/AuthContext';

type ProviderId = 'gmail' | 'icloud' | 'ionos' | 'custom';

interface MailConfigView {
  provider: ProviderId;
  fromName: string;
  fromEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  hasPassword: boolean;
  enabled: boolean;
}

interface MailStatusResponse {
  ok?: boolean;
  error?: string;
  config?: MailConfigView | null;
  effective?: {
    configured?: boolean;
    provider?: string | null;
    fromEmail?: string | null;
  };
  delivery?: { status: 'sent' | 'failed' | 'not_configured'; error?: string };
  to?: string;
}

const PROVIDERS: { id: ProviderId; label: string; hint: string }[] = [
  {
    id: 'ionos',
    label: 'IONOS',
    hint: 'Für Postfächer bei IONOS. Trage deine komplette IONOS-E-Mail-Adresse und das zugehörige Postfach-Passwort ein (Server smtp.ionos.de, Port 465 SSL ist fest hinterlegt).',
  },
  {
    id: 'gmail',
    label: 'Gmail / Google Workspace',
    hint: 'Gmail verlangt ein App-Passwort (nicht dein normales Google-Passwort): Google-Konto → Sicherheit → Bestätigung in 2 Schritten → App-Passwörter → 16-stelliges Passwort hier eintragen.',
  },
  {
    id: 'icloud',
    label: 'iCloud Mail',
    hint: 'Apple verlangt ein App-spezifisches Passwort: appleid.apple.com → Anmelden und Sicherheit → App-spezifische Passwörter → neu erstellen und hier eintragen.',
  },
  {
    id: 'custom',
    label: 'Eigener SMTP-Server',
    hint: 'Für eigene Domain-Postfächer bei anderen Anbietern: SMTP-Server und Port des Anbieters eintragen (meist Port 465 SSL oder Port 587 STARTTLS).',
  },
];

async function apiCall(path: string, init?: RequestInit): Promise<{ status: number; data: MailStatusResponse | null }> {
  try {
    const response = await apiFetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
    let data: MailStatusResponse | null = null;
    try {
      data = (await response.json()) as MailStatusResponse;
    } catch {
      data = null;
    }
    return { status: response.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

export function MailSettingsCard({ onSaved }: { onSaved?: () => void }) {
  const { user } = useAuth();
  const isChef = user?.role === 'chef';

  const [provider, setProvider] = useState<ProviderId>('ionos');
  const [fromName, setFromName] = useState('Stempel Studio');
  const [fromEmail, setFromEmail] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [password, setPassword] = useState('');
  const [hasPassword, setHasPassword] = useState(false);
  const [enabled, setEnabled] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    if (!isChef) {
      setLoading(false);
      return;
    }
    const { status, data } = await apiCall('/api/mail-settings', { method: 'GET' });
    if (status === 200 && data?.ok) {
      const cfg = data.config;
      if (cfg) {
        setProvider(cfg.provider);
        setFromName(cfg.fromName || 'Stempel Studio');
        setFromEmail(cfg.fromEmail || '');
        setSmtpHost(cfg.smtpHost || '');
        setSmtpPort(String(cfg.smtpPort || 587));
        setSmtpSecure(Boolean(cfg.smtpSecure));
        setSmtpUser(cfg.smtpUser || '');
        setHasPassword(Boolean(cfg.hasPassword));
        setEnabled(cfg.enabled !== false);
        setTestTo((prev) => prev || cfg.fromEmail || '');
      } else if (data.effective?.fromEmail) {
        setTestTo(data.effective.fromEmail);
      }
    } else {
      setFeedback({ tone: 'error', text: data?.error || 'Die E-Mail-Einstellungen konnten nicht geladen werden.' });
    }
    setLoading(false);
  }, [isChef]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isChef) {
    return (
      <section className="card settings-section" aria-label="E-Mail-Versand einrichten">
        <div className="settings-section__head">
          <span className="settings-section__icon settings-section__icon--sky" aria-hidden="true">
            <Mail size={19} />
          </span>
          <div>
            <h2 className="settings-section__title">E-Mail-Versand für Benachrichtigungen</h2>
            <p className="settings-section__desc">
              Melde dich mit deinem Arbeitgeber-Konto an, um den E-Mail-Versand für Urlaubsentscheidungen und neue
              Nachrichten einzurichten.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const activePreset = PROVIDERS.find((item) => item.id === provider) ?? PROVIDERS[0];

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    const { status, data } = await apiCall('/api/mail-settings', {
      method: 'PUT',
      body: JSON.stringify({
        provider,
        fromName,
        fromEmail,
        smtpHost: provider === 'custom' ? smtpHost : undefined,
        smtpPort: provider === 'custom' ? Number(smtpPort) : undefined,
        smtpSecure: provider === 'custom' ? smtpSecure : undefined,
        smtpUser: provider === 'custom' ? smtpUser : undefined,
        smtpPassword: password,
        enabled,
      }),
    });
    setSaving(false);
    if (status === 200 && data?.ok) {
      setPassword('');
      setHasPassword(Boolean(data.config?.hasPassword));
      setTestTo((prev) => prev || fromEmail);
      setFeedback({ tone: 'ok', text: 'E-Mail-Einstellungen gespeichert. Du kannst jetzt eine Test-Mail senden.' });
      onSaved?.();
      return;
    }
    setFeedback({ tone: 'error', text: data?.error || 'Die Einstellungen konnten nicht gespeichert werden.' });
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    setFeedback(null);
    const { status, data } = await apiCall('/api/mail-settings', {
      method: 'POST',
      body: JSON.stringify({ action: 'test', to: testTo.trim() || fromEmail }),
    });
    setTesting(false);
    if (status === 200 && data?.delivery?.status === 'sent') {
      setFeedback({
        tone: 'ok',
        text: `Test-E-Mail wurde an ${data.to || testTo || fromEmail} verschickt. Bitte prüfe dein Postfach (auch den Spam-Ordner).`,
      });
      return;
    }
    setFeedback({
      tone: 'error',
      text: data?.delivery?.error || data?.error || 'Die Test-E-Mail konnte nicht versendet werden.',
    });
  };

  const handleReset = async () => {
    setFeedback(null);
    const { status, data } = await apiCall('/api/mail-settings', { method: 'DELETE' });
    if (status === 200 && data?.ok) {
      setPassword('');
      setHasPassword(false);
      setEnabled(true);
      setFeedback({ tone: 'ok', text: 'Die gespeicherten Mail-Zugangsdaten wurden entfernt.' });
      void load();
      onSaved?.();
    } else {
      setFeedback({ tone: 'error', text: data?.error || 'Zurücksetzen fehlgeschlagen.' });
    }
  };

  return (
    <section className="card settings-section mail-settings-card" aria-label="E-Mail-Versand Zugangsdaten">
      <div className="settings-section__head">
        <span className="settings-section__icon settings-section__icon--sky" aria-hidden="true">
          <Mail size={19} />
        </span>
        <div>
          <h2 className="settings-section__title">E-Mail-Versand mit eigenem Postfach</h2>
          <p className="settings-section__desc">
            Damit E-Mails wirklich ankommen – an Arbeitnehmer:innen und Arbeitgeber:innen: Richte hier deinen eigenen
            Mailanbieter ein. Das Passwort wird <strong>verschlüsselt</strong> gespeichert.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="team-state">
          <RefreshCw size={16} className="spin" aria-hidden="true" /> Einstellungen werden geladen …
        </p>
      ) : (
        <form className="form mail-config-form" onSubmit={handleSave} noValidate>
          <div className="mail-status mail-status--info">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              Sobald eingerichtet und aktiviert, gehen automatisch per Mail raus: <strong>Urlaub genehmigt/abgelehnt</strong>{' '}
              an den Antragsteller und <strong>neue Nachrichten</strong> als Hinweis-Mail an Empfänger:innen – sowohl bei
              Mitarbeiter:innen als auch bei der Arbeitgeber:in.
            </span>
          </div>

          <div className="form-field">
            <span className="form-label">Anbieter</span>
            <div className="mail-provider-tabs" role="group" aria-label="E-Mail-Anbieter">
              {PROVIDERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`btn btn--sm ${provider === item.id ? 'btn--primary' : 'btn--soft'}`}
                  onClick={() => {
                    setProvider(item.id);
                    if (item.id === 'custom' && !smtpHost) {
                      setSmtpSecure(true);
                      setSmtpPort('465');
                    }
                    setFeedback(null);
                  }}
                  aria-pressed={provider === item.id}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="form-hint">{activePreset.hint}</p>
          </div>

          <div className="mail-config-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="mail-from-name">
                Absendername
              </label>
              <input
                id="mail-from-name"
                type="text"
                className="input"
                value={fromName}
                maxLength={80}
                onChange={(event) => setFromName(event.target.value)}
                placeholder="z. B. Stempel Studio"
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="mail-from-email">
                Absender-E-Mail-Adresse
              </label>
              <input
                id="mail-from-email"
                type="email"
                className="input"
                value={fromEmail}
                maxLength={254}
                onChange={(event) => {
                  setFromEmail(event.target.value);
                  if (!testTo) setTestTo(event.target.value);
                }}
                placeholder="z. B. name@deine-domain.de"
                required
              />
            </div>
          </div>

          {provider === 'custom' && (
            <div className="mail-custom-smtp">
              <div className="form-field">
                <label className="form-label" htmlFor="mail-smtp-host">
                  SMTP-Server
                </label>
                <input
                  id="mail-smtp-host"
                  type="text"
                  className="input"
                  value={smtpHost}
                  onChange={(event) => setSmtpHost(event.target.value)}
                  placeholder="smtp.dein-anbieter.de"
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="mail-smtp-port">
                  Port
                </label>
                <input
                  id="mail-smtp-port"
                  type="number"
                  min={1}
                  max={65535}
                  className="input"
                  value={smtpPort}
                  onChange={(event) => setSmtpPort(event.target.value)}
                  required
                />
              </div>
              <label className="team-delete-check mail-secure-check">
                <input
                  type="checkbox"
                  checked={smtpSecure}
                  onChange={(event) => {
                    const secure = event.target.checked;
                    setSmtpSecure(secure);
                    setSmtpPort(secure ? '465' : '587');
                  }}
                />
                <span>SSL/TLS (Port 465; aus = STARTTLS auf Port 587)</span>
              </label>
              <div className="form-field mail-smtp-user">
                <label className="form-label" htmlFor="mail-smtp-user">
                  SMTP-Benutzername <span className="form-optional">Standard: Absenderadresse</span>
                </label>
                <input
                  id="mail-smtp-user"
                  type="text"
                  className="input"
                  value={smtpUser}
                  onChange={(event) => setSmtpUser(event.target.value)}
                  placeholder="meistens deine E-Mail-Adresse"
                  autoComplete="off"
                />
              </div>
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="mail-password">
              {provider === 'gmail' || provider === 'icloud' ? 'App-Passwort' : 'Postfach-Passwort'}{' '}
              <span className="form-optional">
                {hasPassword ? 'gespeichert – leer lassen zum Beibehalten' : 'erforderlich'}
              </span>
            </label>
            <input
              id="mail-password"
              type="password"
              className="input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={hasPassword ? '•••••••••••• (bereits hinterlegt)' : 'Passwort eingeben'}
              autoComplete="new-password"
              required={!hasPassword}
            />
          </div>

          <label className="team-delete-check">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            <span>E-Mail-Versand aktivieren</span>
          </label>

          {feedback && (
            <div className={`mail-status ${feedback.tone === 'ok' ? 'mail-status--ok' : 'mail-status--warn mail-status--danger'}`} role={feedback.tone === 'ok' ? 'status' : 'alert'}>
              {feedback.tone === 'ok' ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="modal__footer mail-config-actions">
            {(hasPassword || fromEmail) && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setResetConfirmOpen(true)} disabled={saving}>
                <Trash2 size={14} aria-hidden="true" /> Zugangsdaten entfernen
              </button>
            )}
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Wird gespeichert …' : 'Mail-Zugang speichern'}
            </button>
          </div>
        </form>
      )}

      <div className="mail-test-box">
        <div className="form-field">
          <label className="form-label" htmlFor="mail-test-to">
            Empfänger für Test-E-Mail
          </label>
          <div className="mail-test-row">
            <input
              id="mail-test-to"
              type="email"
              className="input"
              value={testTo}
              onChange={(event) => setTestTo(event.target.value)}
              placeholder={fromEmail || 'deine@adresse.de'}
            />
            <button type="button" className="btn btn--soft" onClick={() => void handleTest()} disabled={testing || saving}>
              {testing ? <RefreshCw size={15} className="spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
              {testing ? 'Sende Test …' : 'Test senden'}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => void handleReset()}
        title="E-Mail-Versand zurücksetzen?"
        confirmLabel="Zugangsdaten entfernen"
        message={<p>Die gespeicherten SMTP-Zugangsdaten werden entfernt. Ohne Server-Umgebungsvariablen gehen dann keine Mails mehr raus.</p>}
      />
    </section>
  );
}
