import { APP_NAME, APP_RELEASE, getMailFrom, isEmailConfigured } from './config.js';

const COLOR = {
  bg: '#f3efe6',
  surface: '#fffdf9',
  ink: '#17251e',
  inkSoft: '#53635a',
  line: '#e7e1d6',
  pine: '#16271f',
  accent: '#ff6a3d',
  accentInk: '#b9411a',
  mintBg: '#ddf3e5',
  mintInk: '#1d6949',
  butterBg: '#ffebb6',
  butterInk: '#7b5914',
  roseBg: '#fadfe4',
  roseInk: '#8e3047',
};

const STATUS_LABELS = {
  pending: 'Eingereicht – wartet auf Genehmigung',
  approved: 'Genehmigt',
  rejected: 'Abgelehnt',
  withdrawn: 'Zurückgezogen',
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function dateParts(dateKey) {
  const [year, month, day] = String(dateKey).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long', timeZone: 'UTC' }).format(date);
  const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' }).format(date);
  return { day: String(day).padStart(2, '0'), month: monthName, year: String(year), weekday };
}

/** 28.–30. Dezember 2026 / 28. Dezember 2026 / 30. Dezember 2026 – 2. Januar 2027 */
export function formatDateRangeDe(startDate, endDate) {
  const a = dateParts(startDate);
  const b = dateParts(endDate);
  if (startDate === endDate) return `${a.day}. ${a.month} ${a.year}`;
  if (a.year === b.year && a.month === b.month) {
    return `${a.day}.–${b.day}. ${b.month} ${b.year}`;
  }
  if (a.year === b.year) {
    return `${a.day}. ${a.month} – ${b.day}. ${b.month} ${b.year}`;
  }
  return `${a.day}. ${a.month} ${a.year} – ${b.day}. ${b.month} ${b.year}`;
}

function detailsRows(request) {
  const rows = [
    ['Zeitraum', formatDateRangeDe(request.startDate, request.endDate)],
    ['Arbeitstage', `${request.workingDays} ${request.workingDays === 1 ? 'Arbeitstag' : 'Arbeitstage'}`],
    ['Status', STATUS_LABELS[request.status] ?? request.status],
  ];
  if (request.note) rows.push(['Notiz', request.note]);
  if (request.status === 'rejected' && request.rejectionReason) {
    rows.push(['Begründung', request.rejectionReason]);
  }
  return rows;
}

function renderRows(rows) {
  return rows
    .map(
      ([label, value]) => `
              <tr>
                <td style="padding:9px 0;border-bottom:1px solid ${COLOR.line};font-size:12px;line-height:1.5;color:${COLOR.inkSoft};width:112px;vertical-align:top;">${escapeHtml(label)}</td>
                <td style="padding:9px 0;border-bottom:1px solid ${COLOR.line};font-size:13px;line-height:1.55;color:${COLOR.ink};font-weight:600;vertical-align:top;">${escapeHtml(value)}</td>
              </tr>`,
    )
    .join('');
}

function renderTextRows(rows) {
  return rows.map(([label, value]) => `${label}: ${value}`).join('\n');
}

function layout({ preview, eyebrow, title, intro, rows, cta, ctaLabel, note }) {
  const rowsHtml = renderRows(rows || []);
  const ctaHtml = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;">
              <tr>
                <td style="border-radius:14px;background:${COLOR.accent};">
                  <a href="${escapeHtml(cta)}" style="display:inline-block;padding:14px 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#1d140f;text-decoration:none;border-radius:14px;">${escapeHtml(ctaLabel || 'Zur Stempel-App')}</a>
                </td>
              </tr>
            </table>`
    : '';
  return `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${COLOR.bg};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preview)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.bg};padding:28px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
            <tr>
              <td style="padding:0 6px 16px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-family:Georgia,'Times New Roman',serif;font-size:27px;font-weight:700;letter-spacing:-0.03em;color:${COLOR.ink};">stempel<span style="color:${COLOR.accent};">.</span></td>
                    <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${COLOR.inkSoft};">Urlaubsantrag</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="background:${COLOR.surface};border:1px solid ${COLOR.line};border-radius:24px;padding:30px 30px 26px;font-family:Arial,Helvetica,sans-serif;">
                <p style="margin:0 0 8px;font-size:10px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${COLOR.accentInk};">${escapeHtml(eyebrow)}</p>
                <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:29px;font-weight:600;line-height:1.15;letter-spacing:-0.025em;color:${COLOR.ink};">${escapeHtml(title)}</h1>
                <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:${COLOR.inkSoft};">${intro}</p>
                ${rows && rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 6px;">${rowsHtml}</table>` : ''}
                ${ctaHtml}
                ${note ? `<p style="margin:20px 0 0;padding-top:16px;border-top:1px solid ${COLOR.line};font-size:12px;line-height:1.6;color:${COLOR.inkSoft};">${note}</p>` : ''}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:10.5px;line-height:1.6;color:${COLOR.inkSoft};text-align:center;">
                ${APP_NAME} · Zeiterfassung, die sich leicht anfühlt.<br />
                Diese E-Mail wurde automatisch im Zusammenhang mit einem Urlaubsantrag versendet.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function textMail({ title, intro, rows, cta, ctaLabel, note }) {
  const lines = [title, '', stripHtml(intro), ''];
  if (rows && rows.length) lines.push(renderTextRows(rows), '');
  if (cta) lines.push(`${ctaLabel || 'Zur Stempel-App'}: ${cta}`, '');
  if (note) lines.push(stripHtml(note), '');
  lines.push(`${APP_NAME} · Automatische Benachrichtigung zum Urlaubsantrag`);
  return lines.join('\n');
}

function stripHtml(value) {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'Hallo';
}

export function buildSubmissionEmail(request, baseUrl) {
  const range = formatDateRangeDe(request.startDate, request.endDate);
  const rows = detailsRows(request);
  const intro = `Hallo ${escapeHtml(firstName(request.employeeName))},<br /><br />dein Urlaubsantrag ist bei uns eingegangen. Wir haben <strong>${escapeHtml(request.approverEmail)}</strong> gebeten, den Antrag zu prüfen.`;
  const note = 'Sobald über deinen Antrag entschieden wurde, erhältst du eine weitere E-Mail. Den aktuellen Status kannst du jederzeit in deiner Stempel-App unter „Abwesenheiten“ sehen.';
  const subject = `Urlaubsantrag eingereicht: ${range}`;
  return {
    to: request.employeeEmail,
    subject,
    html: layout({
      preview: `Dein Urlaubsantrag für ${range} ist eingegangen.`,
      eyebrow: 'Eingangsbestätigung',
      title: 'Dein Urlaubsantrag ist eingegangen',
      intro,
      rows,
      cta: baseUrl,
      ctaLabel: 'Zur Stempel-App',
      note,
    }),
    text: textMail({ title: 'Dein Urlaubsantrag ist eingegangen', intro, rows, cta: baseUrl, ctaLabel: 'Zur Stempel-App', note }),
  };
}

export function buildApprovalRequestEmail(request, approvalUrl, baseUrl) {
  const range = formatDateRangeDe(request.startDate, request.endDate);
  const rows = detailsRows(request);
  rows.splice(2, 0, ['Mitarbeiter/in', request.employeeName]);
  const intro = `${escapeHtml(request.employeeName)} hat Urlaub für den Zeitraum <strong>${escapeHtml(range)}</strong> eingereicht. Bitte prüfe den Antrag und entscheide über die Genehmigung.`;
  const note = request.ownerId
    ? `Über die Schaltfläche öffnest du die Antragsseite (Anmeldung als Studioleitung erforderlich). Dort kannst du den Urlaub genehmigen oder ablehnen; alternativ direkt in der Stempel-App unter „Abwesenheiten“. Der Link ist 30 Tage gültig. Nach deiner Entscheidung erhält ${escapeHtml(firstName(request.employeeName))} automatisch eine Bestätigung per E-Mail und eine Benachrichtigung in der App.`
    : `Über die Schaltfläche öffnest du die Antragsseite. Dort kannst du den Urlaub genehmigen oder ablehnen. Der Link ist 30 Tage gültig. Nach deiner Entscheidung erhält ${escapeHtml(firstName(request.employeeName))} automatisch eine Bestätigung per E-Mail.`;
  const subject = `Urlaubsantrag von ${request.employeeName} prüfen (${range})`;
  return {
    to: request.approverEmail,
    subject,
    html: layout({
      preview: `${request.employeeName} bittet um Genehmigung für ${range}.`,
      eyebrow: 'Genehmigung erforderlich',
      title: 'Urlaubsantrag zur Genehmigung',
      intro,
      rows,
      cta: approvalUrl,
      ctaLabel: 'Urlaub genehmigen',
      note,
    }),
    text: textMail({ title: 'Urlaubsantrag zur Genehmigung', intro, rows, cta: approvalUrl, ctaLabel: 'Urlaub genehmigen', note }),
  };
}

export function buildDecisionEmail(request, decision, baseUrl) {
  const range = formatDateRangeDe(request.startDate, request.endDate);
  const approved = decision === 'approved';
  const rows = detailsRows(request);
  const intro = approved
    ? `Gute Nachrichten, ${escapeHtml(firstName(request.employeeName))}!<br /><br />dein Urlaubsantrag für <strong>${escapeHtml(range)}</strong> wurde <strong>genehmigt</strong>.`
    : `Hallo ${escapeHtml(firstName(request.employeeName))},<br /><br />dein Urlaubsantrag für <strong>${escapeHtml(range)}</strong> wurde leider <strong>abgelehnt</strong>.`;
  const note = approved
    ? 'Der Zeitraum ist jetzt als genehmigter Urlaub hinterlegt und wird in deiner Zeiterfassung als bezahlte Abwesenheit angerechnet.'
    : 'Du kannst in deiner Stempel-App einen neuen Urlaubsantrag für einen anderen Zeitraum einreichen.';
  const subject = approved ? `Urlaubsantrag genehmigt: ${range}` : `Urlaubsantrag abgelehnt: ${range}`;
  return {
    to: request.employeeEmail,
    subject,
    html: layout({
      preview: approved ? `Dein Urlaubsantrag für ${range} wurde genehmigt.` : `Dein Urlaubsantrag für ${range} wurde abgelehnt.`,
      eyebrow: approved ? 'Genehmigt' : 'Abgelehnt',
      title: approved ? 'Dein Urlaubsantrag wurde genehmigt' : 'Dein Urlaubsantrag wurde abgelehnt',
      intro,
      rows,
      cta: baseUrl,
      ctaLabel: 'Zur Stempel-App',
      note,
    }),
    text: textMail({
      title: approved ? 'Dein Urlaubsantrag wurde genehmigt' : 'Dein Urlaubsantrag wurde abgelehnt',
      intro,
      rows,
      cta: baseUrl,
      ctaLabel: 'Zur Stempel-App',
      note,
    }),
  };
}

/**
 * Versendet eine E-Mail über Resend. Fehlt der API-Schlüssel, wird der Versand
 * sauber als „not_configured“ gemeldet, statt einen Fehler zu werfen.
 * @returns {Promise<{status: 'sent' | 'failed' | 'not_configured', id?: string, error?: string}>}
 */
export async function sendEmail(message) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { status: 'not_configured' };
  if (!message?.to || !message?.subject) return { status: 'failed', error: 'Unvollständige E-Mail.' };

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: getMailFrom(),
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const detail = payload && typeof payload === 'object' && typeof payload.message === 'string' ? payload.message : `HTTP ${response.status}`;
      return { status: 'failed', error: detail };
    }
    return { status: 'sent', id: payload && typeof payload === 'object' && typeof payload.id === 'string' ? payload.id : undefined };
  } catch (error) {
    return { status: 'failed', error: error instanceof Error ? error.message : 'Unbekannter Versandfehler.' };
  }
}

export { APP_RELEASE, isEmailConfigured };
