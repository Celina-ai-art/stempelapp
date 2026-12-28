import crypto from 'node:crypto';
import { getAuthSecret, getMailFrom, isEmailConfigured as isEnvResendConfigured } from './config.js';
import { ApiError } from './errors.js';
import { deleteJson, loadJson, saveJson } from './store.js';

export const MAIL_CONFIG_PATH = 'mail/config.json';
export const MAIL_PROVIDER_IDS = ['gmail', 'icloud', 'ionos', 'custom'];
export const MAIL_PROVIDER_PRESETS = {
  gmail: { host: 'smtp.gmail.com', port: 465, secure: true },
  icloud: { host: 'smtp.mail.me.com', port: 587, secure: false },
  ionos: { host: 'smtp.ionos.de', port: 465, secure: true },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_PASSWORD_LENGTH = 512;

function normalizeEmail(value, label) {
  const email = typeof value === 'string' ? value.trim() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, `Bitte gib eine gültige E-Mail-Adresse für ${label} an.`);
  }
  return email;
}

function normalizeFromName(value) {
  if (typeof value !== 'string') return 'Stempel Studio';
  const cleaned = value
    .replace(/[\r\n<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Stempel Studio';
}

function normalizeHost(value) {
  const host = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (
    !host ||
    host.length > 253 ||
    !/^[a-z0-9.-]+$/.test(host) ||
    host.startsWith('.') ||
    host.endsWith('.') ||
    host.includes('..')
  ) {
    throw new ApiError(400, 'Bitte gib einen gültigen SMTP-Server an (z. B. smtp.ionos.de).');
  }
  return host;
}

function normalizePort(value, fallback = 587) {
  if (value === undefined || value === null || value === '') return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ApiError(400, 'Der SMTP-Port muss zwischen 1 und 65535 liegen.');
  }
  return port;
}

/** Zerlegt „Name <adresse@example.com>“ oder eine reine Adresse. */
export function parseMailbox(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return { name: '', email: '' };
  const bracket = raw.match(/^(.*?)<([^<>]+)>$/);
  if (bracket) {
    const name = normalizeFromName(bracket[1].replace(/^"|"$/g, '').trim());
    const email = bracket[2].trim();
    return { name, email: EMAIL_PATTERN.test(email) ? email : '' };
  }
  return { name: '', email: EMAIL_PATTERN.test(raw) ? raw : '' };
}

function mailSecretKey() {
  const secret = getAuthSecret() || 'stempel-mail-config-local-secret';
  return crypto.createHash('sha256').update(`stempel-mail-config:${secret}`).digest();
}

/** Verschlüsselt das SMTP-/App-Passwort für die Ablage im privaten Blob-Store. */
export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', mailSecretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/** Entschlüsselt ein gespeichertes Passwort; bei ungültigem Wert leerer String. */
export function decryptSecret(value) {
  if (typeof value !== 'string' || !value.startsWith('v1.')) return '';
  const parts = value.split('.');
  if (parts.length !== 4) return '';
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      mailSecretKey(),
      Buffer.from(parts[1], 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[3], 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Prüft die Eingaben aus den Einstellungen und baut den zu speichernden
 * Datensatz. Ein leeres Passwortfeld behält das bestehende Passwort – außer
 * Anbieter oder SMTP-Benutzer haben sich geändert.
 */
export function normalizeMailConfigInput(body, existing = null, meta = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Ungültige Anfrage.');
  }
  const provider = String(body.provider ?? existing?.provider ?? '')
    .trim()
    .toLowerCase();
  if (!MAIL_PROVIDER_IDS.includes(provider)) {
    throw new ApiError(400, 'Bitte wähle Gmail, iCloud, IONOS oder einen eigenen SMTP-Server.');
  }

  const fromName = normalizeFromName(body.fromName ?? existing?.fromName);
  const fromEmail = normalizeEmail(body.fromEmail ?? existing?.fromEmail, 'die Absenderadresse');

  let smtpHost;
  let smtpPort;
  let smtpSecure;
  let smtpUser;

  if (provider === 'custom') {
    smtpHost = normalizeHost(body.smtpHost ?? existing?.smtpHost);
    smtpPort = normalizePort(body.smtpPort ?? existing?.smtpPort, 587);
    smtpSecure =
      typeof body.smtpSecure === 'boolean' ? body.smtpSecure : Boolean(existing?.smtpSecure);
    smtpUser =
      typeof body.smtpUser === 'string' ? body.smtpUser.trim() : String(existing?.smtpUser ?? '');
    if (smtpUser.length > 254) {
      throw new ApiError(400, 'Der SMTP-Benutzername darf höchstens 254 Zeichen lang sein.');
    }
  } else {
    const preset = MAIL_PROVIDER_PRESETS[provider];
    smtpHost = preset.host;
    smtpPort = preset.port;
    smtpSecure = preset.secure;
    smtpUser = fromEmail;
  }

  const passwordInput = typeof body.smtpPassword === 'string' ? body.smtpPassword : '';
  if (passwordInput.length > MAX_PASSWORD_LENGTH) {
    throw new ApiError(400, 'Das Passwort ist zu lang.');
  }

  const existingPassword = existing?.smtpPasswordEnc ?? null;
  const identityChanged = Boolean(
    existing &&
      (existing.provider !== provider || String(existing.smtpUser ?? '') !== smtpUser),
  );
  const requiresAuth = provider !== 'custom' || smtpUser.length > 0;

  let smtpPasswordEnc = null;
  if (!requiresAuth) {
    if (passwordInput) {
      throw new ApiError(400, 'Bitte gib den SMTP-Benutzernamen zum Passwort an.');
    }
    smtpPasswordEnc = null;
  } else if (passwordInput) {
    smtpPasswordEnc = encryptSecret(passwordInput);
  } else if (existingPassword && !identityChanged) {
    smtpPasswordEnc = existingPassword;
  } else {
    const label =
      provider === 'gmail' || provider === 'icloud' ? 'dein App-Passwort' : provider === 'ionos' ? 'dein IONOS-Mailpasswort' : 'das SMTP-Passwort';
    const suffix = identityChanged ? ' für den geänderten Zugang' : '';
    throw new ApiError(400, `Bitte gib ${label}${suffix} an.`);
  }

  return {
    provider,
    fromName,
    fromEmail,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPasswordEnc,
    enabled: body.enabled === false ? false : true,
    updatedAt: new Date().toISOString(),
    updatedBy: typeof meta.id === 'string' ? meta.id : null,
    updatedByName: typeof meta.name === 'string' ? meta.name : null,
  };
}

/** Entfernt Passwort und interne Felder für die Auslieferung an den Browser. */
export function sanitizeMailConfig(record) {
  if (!record || typeof record !== 'object') return null;
  return {
    provider: record.provider,
    fromName: record.fromName || 'Stempel Studio',
    fromEmail: record.fromEmail || '',
    smtpHost: record.smtpHost || '',
    smtpPort: Number(record.smtpPort) || 587,
    smtpSecure: Boolean(record.smtpSecure),
    smtpUser: record.smtpUser || '',
    hasPassword: Boolean(record.smtpPasswordEnc),
    enabled: record.enabled !== false,
    updatedAt: record.updatedAt || null,
    updatedByName: record.updatedByName || null,
  };
}

function envSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;
  const parsedFrom = parseMailbox(process.env.SMTP_FROM?.trim() || process.env.MAIL_FROM?.trim());
  const user = process.env.SMTP_USER?.trim() || '';
  const email = parsedFrom.email || (EMAIL_PATTERN.test(user) ? user : '');
  if (!email) return null;
  let port = 587;
  try {
    port = normalizePort(process.env.SMTP_PORT, 587);
  } catch {
    return null;
  }
  const secure =
    ['1', 'true', 'yes', 'on'].includes(String(process.env.SMTP_SECURE ?? '').trim().toLowerCase()) ||
    port === 465;
  return {
    source: 'env-smtp',
    provider: 'custom',
    smtpHost: host,
    smtpPort: port,
    smtpSecure: secure,
    smtpUser: user,
    smtpPassword: process.env.SMTP_PASSWORD || '',
    fromName: parsedFrom.name || 'Stempel Studio',
    fromEmail: email,
    replyTo: email,
    enabled: true,
  };
}

export async function loadStoredMailConfig() {
  try {
    const record = await loadJson(MAIL_CONFIG_PATH);
    if (!record || typeof record !== 'object' || !MAIL_PROVIDER_IDS.includes(record.provider)) {
      return null;
    }
    return record;
  } catch {
    return null;
  }
}

/** Liefert die aktive Versandkonfiguration: eigene Einstellungen vor Server-Umgebungsvariablen. */
export async function getEffectiveMailConfig() {
  const stored = await loadStoredMailConfig();
  if (stored && stored.enabled !== false) {
    const fromEmail = String(stored.fromEmail || '');
    return {
      source: 'config',
      provider: stored.provider,
      smtpHost: stored.smtpHost,
      smtpPort: Number(stored.smtpPort) || 587,
      smtpSecure: Boolean(stored.smtpSecure),
      smtpUser: stored.smtpUser || '',
      smtpPassword: decryptSecret(stored.smtpPasswordEnc),
      fromName: stored.fromName || 'Stempel Studio',
      fromEmail,
      replyTo: fromEmail,
      enabled: true,
    };
  }

  if (isEnvResendConfigured()) {
    const parsed = parseMailbox(getMailFrom());
    return {
      source: 'env-resend',
      provider: 'resend',
      fromName: parsed.name || 'Stempel Studio',
      fromEmail: parsed.email || 'onboarding@resend.dev',
      replyTo: parsed.email || '',
      enabled: true,
    };
  }

  return envSmtpConfig();
}

export async function getMailStatus() {
  const stored = await loadStoredMailConfig();
  const effective = await getEffectiveMailConfig();
  return {
    config: stored ? sanitizeMailConfig(stored) : null,
    effective: effective
      ? {
          configured: true,
          source: effective.source,
          provider: effective.provider,
          fromName: effective.fromName,
          fromEmail: effective.fromEmail,
        }
      : {
          configured: false,
          source: null,
          provider: null,
          fromName: null,
          fromEmail: null,
        },
    env: {
      resend: isEnvResendConfigured(),
      smtp: Boolean(process.env.SMTP_HOST?.trim()),
    },
  };
}

export async function saveMailConfig(body, chef) {
  const existing = await loadStoredMailConfig();
  const record = normalizeMailConfigInput(body, existing, { id: chef?.id, name: chef?.name });
  await saveJson(MAIL_CONFIG_PATH, record);
  return record;
}

export async function resetMailConfig() {
  await deleteJson(MAIL_CONFIG_PATH);
}
