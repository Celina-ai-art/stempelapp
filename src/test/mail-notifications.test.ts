import { beforeEach, describe, expect, it, vi } from 'vitest';

const mailMocks = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_message: unknown): Promise<{ status: string; id?: string }> => ({ status: 'sent', id: 'msg-1' })),
}));

vi.mock('../../api/_lib/email.js', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    sendEmail: mailMocks.sendEmail,
  };
});

const store = vi.hoisted(() => new Map<string, unknown>());

vi.mock('../../api/_lib/store.js', () => {
  const isValidRequestId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(id);
  return {
    isValidRequestId,
    saveJson: async (pathname: string, data: unknown) => {
      store.set(pathname, structuredClone(data));
    },
    loadJson: async (pathname: string) => (store.has(pathname) ? structuredClone(store.get(pathname)) : null),
    deleteJson: async (pathname: string) => {
      store.delete(pathname);
    },
    listJson: async (prefix: string) =>
      Array.from(store.entries())
        .filter(([key]) => key.startsWith(prefix))
        .map(([pathname, data]) => ({ pathname, data: structuredClone(data) })),
  };
});

vi.mock('../../api/_lib/users.js', async () => {
  // @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
  const { ApiError } = await import('../../api/_lib/errors.js');
  const chef = { id: 'chef-00000001', name: 'Leitung Anna', email: 'chef@studio.test', role: 'chef', active: true };
  const emp = { id: 'emp-00000001', name: 'Mitarbeiter Max', email: 'max@studio.test', role: 'mitarbeiter', active: true };
  const users = [chef, emp];
  return {
    requireSessionUser: async (req: { headers?: { 'x-test-role'?: string } }) => {
      const role = req?.headers?.['x-test-role'];
      if (!role) throw new ApiError(401, 'Bitte anmelden.');
      return role === 'chef' ? chef : emp;
    },
    requireChef: async (req: { headers?: { 'x-test-role'?: string } }) => {
      const role = req?.headers?.['x-test-role'];
      if (role !== 'chef') throw new ApiError(403, 'Nur die Leitung.');
      return chef;
    },
    getUser: async (id: string) => users.find((u) => u.id === id) ?? null,
    listUsers: async () => users,
  };
});

// @ts-expect-error – Servermodule (JavaScript) ohne Typdeklarationen
import { encryptSecret, decryptSecret, normalizeMailConfigInput, sanitizeMailConfig } from '../../api/_lib/mail-config.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import { buildNewMessageEmail } from '../../api/_lib/email.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import mailSettingsHandler from '../../api/mail-settings.js';
// @ts-expect-error – Servermodul (JavaScript) ohne Typdeklarationen
import messagesHandler from '../../api/messages.js';

function mockResponse() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    setHeader() {},
    end(chunk?: string) {
      if (chunk) res.body += chunk;
    },
  };
  return res;
}

async function call(handler: unknown, method: string, body?: unknown, role?: string) {
  const res = mockResponse();
  await (handler as (req: unknown, res: unknown) => Promise<void>)(
    { method, body, query: {}, headers: role ? { 'x-test-role': role } : {} },
    res,
  );
  return { status: res.statusCode, data: JSON.parse(res.body || '{}') };
}

describe('Eigener E-Mail-Versand & Benachrichtigungen', () => {
  beforeEach(() => {
    store.clear();
    mailMocks.sendEmail.mockClear();
    mailMocks.sendEmail.mockImplementation(async () => ({ status: 'sent', id: 'msg-1' }));
  });

  it('verschlüsselt das Postfach-Passwort und gibt es nie an den Browser zurück', async () => {
    const encrypted = encryptSecret('MeinGeheimesPasswort123');
    expect(encrypted).not.toContain('MeinGeheimesPasswort123');
    expect(decryptSecret(encrypted)).toBe('MeinGeheimesPasswort123');

    const cfg = normalizeMailConfigInput(
      { provider: 'ionos', fromName: 'Mein Studio', fromEmail: 'studio@meine-domain.de', smtpPassword: 'IonosPasswort!' },
      null,
      { id: 'chef-1', name: 'Anna' },
    );
    expect(cfg.smtpHost).toBe('smtp.ionos.de');
    expect(cfg.smtpPort).toBe(465);
    expect(cfg.smtpSecure).toBe(true);
    expect(cfg.smtpUser).toBe('studio@meine-domain.de');

    const clean = sanitizeMailConfig(cfg);
    expect(clean.hasPassword).toBe(true);
    expect(JSON.stringify(clean)).not.toContain('smtpPassword');
    expect(JSON.stringify(clean)).not.toContain('Passwort!');

    // Leeres Passwort beim nächsten Speichern behält das alte Passwort.
    const again = normalizeMailConfigInput({ provider: 'ionos', fromEmail: 'studio@meine-domain.de', smtpPassword: '' }, cfg);
    expect(decryptSecret(again.smtpPasswordEnc)).toBe('IonosPasswort!');
  });

  it('speichert Einstellungen über die API nur für die Leitung', async () => {
    const denied = await call(mailSettingsHandler, 'PUT', { provider: 'ionos', fromEmail: 'a@b.de' }, 'mitarbeiter');
    expect(denied.status).toBe(403);

    const ok = await call(mailSettingsHandler, 'PUT', {
      provider: 'gmail',
      fromEmail: 'studio@gmail.com',
      fromName: 'Studio',
      smtpPassword: 'abcd efgh ijkl mnop',
    }, 'chef');
    expect(ok.status).toBe(200);
    expect(ok.data.config.provider).toBe('gmail');
    expect(ok.data.config.hasPassword).toBe(true);
  });

  it('baut eine sichere E-Mail-Benachrichtigung für neue Nachrichten', () => {
    const mail = buildNewMessageEmail('Max <b>Test</b>', 'Hallo! Treffen wir uns <script>alert(1)</script> morgen?', 'https://stempelstudio.vercel.app/nachrichten?mit=u1');
    expect(mail.subject).toContain('Max');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('https://stempelstudio.vercel.app/nachrichten?mit=u1');
    expect(mail.text).toContain('Max');
  });

  it('verschickt Mail-Benachrichtigung beim Chat sowohl an Arbeitnehmer:in als auch an Arbeitgeber:in', async () => {
    // Mitarbeiter schreibt Chef → Mail geht an chef@studio.test
    const toChef = await call(messagesHandler, 'POST', { to: 'chef-00000001', text: 'Hallo Chef, hier ist Max!' }, 'mitarbeiter');
    expect(toChef.status).toBe(201);
    expect(toChef.data.emailNotification).toBe('sent');
    expect(mailMocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mailMocks.sendEmail.mock.calls[0][0]).toMatchObject({ to: 'chef@studio.test' });

    // Chef schreibt Mitarbeiter → Mail geht an max@studio.test
    const toEmp = await call(messagesHandler, 'POST', { to: 'emp-00000001', text: 'Hallo Max, danke für die Info!' }, 'chef');
    expect(toEmp.status).toBe(201);
    expect(mailMocks.sendEmail).toHaveBeenCalledTimes(2);
    expect(mailMocks.sendEmail.mock.calls[1][0]).toMatchObject({ to: 'max@studio.test' });
  });

  it('stellt Chat-Nachrichten auch zu, wenn der E-Mail-Versand fehlschlägt oder nicht konfiguriert ist', async () => {
    mailMocks.sendEmail.mockImplementationOnce(async () => {
      throw new Error('SMTP down');
    });
    const r1 = await call(messagesHandler, 'POST', { to: 'chef-00000001', text: 'Trotz Ausfall kommt die Nachricht an.' }, 'mitarbeiter');
    expect(r1.status).toBe(201);
    expect(r1.data.emailNotification).toBe('failed');

    mailMocks.sendEmail.mockResolvedValueOnce({ status: 'not_configured' });
    const r2 = await call(messagesHandler, 'POST', { to: 'chef-00000001', text: 'Ohne Mailconfig.' }, 'mitarbeiter');
    expect(r2.status).toBe(201);
    expect(r2.data.emailNotification).toBe('not_configured');
  });
});
