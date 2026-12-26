import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

/**
 * Ende-zu-Ende-Prüfung für Team-Login, Mitarbeiterbereich und privaten Messenger.
 * Erwartet einen frischen Blob-Store (setupRequired = true) auf der Ziel-URL.
 * Danach den Store wieder leeren, damit keine Testkonten zurückbleiben.
 */
const base = process.env.BASE_URL || 'https://stempelapp-two.vercel.app';
const outDir = path.resolve('screenshots');
await mkdir(outDir, { recursive: true });

const authInfo = await (await fetch(`${base}/api/auth`)).json();
if (!authInfo.setupRequired) {
  console.error('Der Store enthält bereits Konten. Für diesen Test muss setupRequired=true sein (Store leeren).');
  process.exit(1);
}

const executablePath =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true });
const results = [];
const errors = [];
let chefContext;
let mayaContext;
let chefPage;
let mayaPage;
let mayaPassword = '';
let leoPassword = '';

async function newPage(context) {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    // Fehlgeschlagene Login-Versuche (401) werden im Test absichtlich provoziert.
    if (message.type() === 'error' && !message.text().includes('status of 401')) {
      errors.push(`console: ${message.text()}`);
    }
  });
  return page;
}

async function flow(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(`✗ ${name}\n  ${String(error?.stack || error).split('\n').slice(0, 6).join('\n  ')}`);
    const shotPage = mayaPage ?? chefPage;
    if (shotPage) {
      await shotPage.screenshot({ path: path.join(outDir, `fehler-team-${name.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: true }).catch(() => {});
    }
  }
}

const toast = async (page, text) => {
  await page.locator('.toast', { hasText: text }).first().waitFor({ state: 'visible', timeout: 6000 });
};

await flow('1 · Erster Start: Studioleitung über die Login-Seite einrichten', async () => {
  chefContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE' });
  chefPage = await newPage(chefContext);
  await chefPage.goto(`${base}/mein-bereich`, { waitUntil: 'networkidle' });
  assert.match(chefPage.url(), /\/login\?next=%2Fmein-bereich/);
  await chefPage.getByRole('heading', { name: /Richte dein Studio ein/ }).waitFor();
  await chefPage.screenshot({ path: path.join(outDir, 'team-login-setup.png') });
  await chefPage.locator('#setup-name').fill('Kim Muster');
  await chefPage.locator('#setup-email').fill('chef@studio.test');
  await chefPage.locator('#setup-password').fill('ChefPasswort123');
  await chefPage.locator('#setup-password-repeat').fill('ChefPasswort123');
  await chefPage.getByRole('button', { name: 'Studio einrichten' }).click();
  await toast(chefPage, 'Studio eingerichtet');
  await chefPage.waitForURL(`${base}/mein-bereich`);
  await chefPage.getByRole('heading', { name: /Hallo, Kim/ }).waitFor();
  assert.match(await chefPage.locator('.me-profile').innerText(), /Studioleitung/);
  assert.match(await chefPage.locator('.me-profile').innerText(), /chef@studio.test/);
  assert.match(await chefPage.locator('.sidebar').innerText(), /Team/);
  await chefPage.locator('.nav-item', { hasText: 'Team' }).click();
  await chefPage.waitForURL(`${base}/team`);
  await chefPage.getByRole('heading', { name: /Dein Team/ }).waitFor();
});

await flow('2 · Teamverwaltung: Mitarbeiter:innen anlegen, Passwörter generieren, Zugangsdaten anzeigen', async () => {
  await chefPage.getByRole('button', { name: 'Mitarbeiter:in anlegen' }).first().click();
  const modal = chefPage.locator('.modal');
  await modal.waitFor();
  assert.match(await modal.locator('.modal__title').innerText(), /Neue:r Mitarbeiter:in/);
  await modal.getByLabel('Name', { exact: true }).fill('Maya Schneider');
  await modal.getByLabel('E-Mail-Adresse', { exact: true }).fill('maya@studio.test');
  await modal.getByRole('button', { name: /Generieren/ }).click();
  mayaPassword = await modal.locator('input[id$="-password"]').inputValue();
  assert.ok(mayaPassword.length >= 8);
  await modal.getByRole('button', { name: 'Konto anlegen' }).click();
  await toast(chefPage, 'Konto für Maya Schneider angelegt');
  const creds = chefPage.locator('.modal', { hasText: 'Zugangsdaten' });
  await creds.waitFor();
  assert.match(await creds.innerText(), /maya@studio\.test/);
  assert.match(await creds.innerText(), new RegExp(mayaPassword));
  await chefPage.screenshot({ path: path.join(outDir, 'team-credentials.png') });
  await creds.getByRole('button', { name: 'Fertig' }).click();
  await creds.waitFor({ state: 'detached' });
  await chefPage.locator('.team-row', { hasText: 'Maya Schneider' }).waitFor();

  await chefPage.getByRole('button', { name: 'Mitarbeiter:in anlegen' }).first().click();
  await modal.waitFor();
  await modal.getByLabel('Name', { exact: true }).fill('Leo Brandt');
  await modal.getByLabel('E-Mail-Adresse', { exact: true }).fill('leo@studio.test');
  await modal.getByRole('button', { name: /Generieren/ }).click();
  leoPassword = await modal.locator('input[id$="-password"]').inputValue();
  await modal.getByRole('button', { name: 'Konto anlegen' }).click();
  await toast(chefPage, 'Konto für Leo Brandt angelegt');
  const creds2 = chefPage.locator('.modal', { hasText: 'Zugangsdaten' });
  await creds2.waitFor();
  await creds2.getByRole('button', { name: 'Fertig' }).click();
  await creds2.waitFor({ state: 'detached' });
  await chefPage.locator('.team-row', { hasText: 'Leo Brandt' }).waitFor();
  assert.equal(await chefPage.locator('.team-row').count(), 3);
  await chefPage.evaluate(() => document.fonts.ready);
  await chefPage.waitForTimeout(400);
  await chefPage.screenshot({ path: path.join(outDir, 'preview-team.png'), fullPage: true });
});

await flow('3 · Mitarbeiterbereich: Maya meldet sich an und sieht ihre eigene Seite', async () => {
  mayaContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE' });
  mayaPage = await newPage(mayaContext);
  await mayaPage.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await mayaPage.screenshot({ path: path.join(outDir, 'team-login.png') });
  await mayaPage.locator('#login-email').fill('maya@studio.test');
  await mayaPage.locator('#login-password').fill(mayaPassword);
  await mayaPage.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await toast(mayaPage, 'Willkommen zurück, Maya');
  await mayaPage.waitForURL(`${base}/mein-bereich`);
  await mayaPage.getByRole('heading', { name: /Hallo, Maya/ }).waitFor();
  const profile = await mayaPage.locator('.me-profile').innerText();
  assert.match(profile, /Mitarbeiter:in/);
  assert.match(profile, /maya@studio\.test/);
  assert.equal(await mayaPage.locator('.nav-item', { hasText: /^Team$/ }).count(), 0, 'Mitarbeiter sehen keinen Team-Link');
  await mayaPage.locator('.me-person', { hasText: 'Kim Muster' }).waitFor();
  await mayaPage.locator('.me-person', { hasText: 'Leo Brandt' }).waitFor();
  assert.match(await mayaPage.locator('.me-footnote').innerText(), /lokal in diesem Browser/);
  // Direkter Aufruf der Team-Seite bleibt gesperrt
  await mayaPage.goto(`${base}/team`, { waitUntil: 'networkidle' });
  await mayaPage.getByRole('heading', { name: 'Nur für die Studioleitung' }).waitFor();
  await mayaPage.goto(`${base}/mein-bereich`, { waitUntil: 'networkidle' });
});

await flow('4 · Privater Messenger: Maya schreibt an Chef und Kollegen', async () => {
  await mayaPage.getByRole('link', { name: /Nachricht schreiben/ }).first().click();
  await mayaPage.waitForURL(/\/nachrichten/);
  await mayaPage.locator('.chat-layout').waitFor();
  const side = mayaPage.locator('.chat-side');
  await side.locator('.chat-item', { hasText: 'Kim Muster' }).waitFor();
  await side.locator('.chat-item', { hasText: 'Leo Brandt' }).waitFor();
  assert.match(await mayaPage.locator('.chat-placeholder').innerText(), /Wähle eine Person aus/);

  // Chat mit Kim
  await side.locator('.chat-item', { hasText: 'Kim Muster' }).click();
  await mayaPage.locator('.chat-head', { hasText: 'Kim Muster' }).waitFor();
  await mayaPage.getByText('Noch keine Nachrichten', { exact: true }).waitFor();
  await mayaPage.getByLabel('Nachricht schreiben').fill('Hallo Kim, ich habe eine Frage zum Website-Projekt.');
  await mayaPage.getByLabel('Nachricht schreiben').press('Enter');
  const firstBubble = mayaPage.locator('.msg-row.is-own .msg-bubble').first();
  await firstBubble.waitFor();
  assert.match(await firstBubble.innerText(), /Hallo Kim, ich habe eine Frage zum Website-Projekt\./);
  assert.match(await firstBubble.innerText(), /Gesendet/);

  // Chat mit Leo
  await side.locator('.chat-item', { hasText: 'Leo Brandt' }).click();
  await mayaPage.locator('.chat-head', { hasText: 'Leo Brandt' }).waitFor();
  await mayaPage.getByLabel('Nachricht schreiben').fill('Hi Leo, hast du die Bildauswahl für den Newsletter gesehen?');
  await mayaPage.getByRole('button', { name: 'Nachricht senden' }).click();
  await mayaPage.locator('.msg-row.is-own .msg-bubble').first().waitFor();
  assert.match(await mayaPage.locator('.msg-row.is-own .msg-bubble').first().innerText(), /Bildauswahl/);

  // Zurück zu Kim – Verlauf bleibt erhalten
  await side.locator('.chat-item', { hasText: 'Kim Muster' }).click();
  await mayaPage.locator('.chat-head', { hasText: 'Kim Muster' }).waitFor();
  await mayaPage.locator('.msg-row.is-own .msg-bubble').first().waitFor();
  assert.match(await mayaPage.locator('.msg-row.is-own .msg-bubble').first().innerText(), /Website-Projekt/);
});

await flow('5 · Chef liest Mayas Nachricht, antwortet – und sieht keine fremden Chats', async () => {
  await chefPage.locator('.nav-item', { hasText: 'Nachrichten' }).click();
  await chefPage.waitForURL(/\/nachrichten/);
  const side = chefPage.locator('.chat-side');
  await side.locator('.chat-item', { hasText: 'Maya Schneider' }).waitFor();
  assert.match(await side.locator('.chat-item', { hasText: 'Maya Schneider' }).innerText(), /1/);
  // Leo ist als Kontakt sichtbar, aber ohne Chatverlauf
  const leoItem = side.locator('.chat-item', { hasText: 'Leo Brandt' });
  await leoItem.waitFor();
  assert.match(await leoItem.innerText(), /Noch keine Nachrichten/);
  assert.equal(await side.locator('.chat-item').count(), 2);
  // Kein Hinweis auf Maya→Leo
  assert.doesNotMatch(await side.innerText(), /Bildauswahl/);

  await side.locator('.chat-item', { hasText: 'Maya Schneider' }).click();
  await chefPage.locator('.chat-head', { hasText: 'Maya Schneider' }).waitFor();
  await chefPage.locator('.msg-row.is-peer .msg-bubble').first().waitFor();
  assert.match(await chefPage.locator('.msg-row.is-peer .msg-bubble').first().innerText(), /Website-Projekt/);
  // Leo-Chat des Chefs bleibt leer
  await side.locator('.chat-item', { hasText: 'Leo Brandt' }).click();
  await chefPage.getByText('Noch keine Nachrichten', { exact: true }).waitFor();
  assert.doesNotMatch(await chefPage.locator('.chat-messages').innerText(), /Bildauswahl/);

  await side.locator('.chat-item', { hasText: 'Maya Schneider' }).click();
  await chefPage.locator('.chat-head', { hasText: 'Maya Schneider' }).waitFor();
  await chefPage.getByLabel('Nachricht schreiben').fill('Hi Maya, ja – ich schaue es mir heute Nachmittag an.');
  await chefPage.getByRole('button', { name: 'Nachricht senden' }).click();
  await chefPage.locator('.msg-row.is-own .msg-bubble', { hasText: 'heute Nachmittag' }).waitFor();
  await chefPage.evaluate(() => document.fonts.ready);
  await chefPage.waitForTimeout(600);
  await chefPage.screenshot({ path: path.join(outDir, 'preview-messages.png'), fullPage: true });
});

await flow('6 · Lesebestätigung, Ungelesen-Zähler und Antwort kommen bei Maya an', async () => {
  // Maya hat den Chat mit Kim noch offen; Polling holt die Antwort und markiert sie als gelesen.
  await mayaPage.waitForFunction(
    () => Array.from(document.querySelectorAll('.msg-row.is-peer .msg-bubble')).some((el) => el.textContent?.includes('heute Nachmittag')),
    null,
    { timeout: 12000 },
  );
  await mayaPage.waitForFunction(
    () => Array.from(document.querySelectorAll('.msg-row.is-own .msg-bubble')).some((el) => el.textContent?.includes('Gelesen')),
    null,
    { timeout: 12000 },
  );
  const ownBubbles = await mayaPage.locator('.msg-row.is-own .msg-bubble').allInnerTexts();
  assert.ok(ownBubbles.some((text) => text.includes('Website-Projekt') && text.includes('Gelesen')));
  await mayaPage.evaluate(() => document.fonts.ready);
  await mayaPage.waitForTimeout(400);
  await mayaPage.screenshot({ path: path.join(outDir, 'preview-messages-maya.png'), fullPage: true });

  // Mein Bereich: keine ungelesenen Nachrichten, letzter Chat sichtbar
  await mayaPage.locator('.nav-item', { hasText: 'Mein Bereich' }).click();
  await mayaPage.waitForURL(`${base}/mein-bereich`);
  await mayaPage.getByRole('heading', { name: /Hallo, Maya/ }).waitFor();
  const chatRow = mayaPage.locator('.me-chat', { hasText: 'Kim Muster' });
  await chatRow.waitFor();
  assert.match(await chatRow.innerText(), /heute Nachmittag/);
  await mayaPage.waitForTimeout(400);
  await mayaPage.screenshot({ path: path.join(outDir, 'preview-mein-bereich.png'), fullPage: true });
});

await flow('7 · Passwort ändern, abmelden, mit neuem Passwort anmelden', async () => {
  await mayaPage.getByRole('button', { name: 'Passwort ändern' }).click();
  const modal = mayaPage.locator('.modal');
  await modal.waitFor();
  await modal.locator('#pw-current').fill(mayaPassword);
  await modal.locator('#pw-new').fill('MayaNeu12345');
  await modal.locator('#pw-repeat').fill('MayaNeu12345');
  await modal.getByRole('button', { name: 'Passwort speichern' }).click();
  await toast(mayaPage, 'Passwort geändert');
  await modal.waitFor({ state: 'detached' });
  mayaPassword = 'MayaNeu12345';

  await mayaPage.locator('.me-profile').getByRole('button', { name: 'Abmelden' }).click();
  await mayaPage.waitForURL(/\/login/);
  await mayaPage.locator('#login-email').fill('maya@studio.test');
  await mayaPage.locator('#login-password').fill('FalschesPasswort1');
  await mayaPage.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await mayaPage.locator('.form-error').waitFor();
  assert.match(await mayaPage.locator('.form-error').innerText(), /falsch/i);
  await mayaPage.locator('#login-password').fill('MayaNeu12345');
  await mayaPage.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await mayaPage.waitForURL(`${base}/mein-bereich`);
  await mayaPage.getByRole('heading', { name: /Hallo, Maya/ }).waitFor();
});

await flow('8 · Konto deaktivieren: Leo kann sich nicht mehr anmelden', async () => {
  await chefPage.locator('.nav-item', { hasText: 'Team' }).click();
  await chefPage.waitForURL(`${base}/team`);
  const leoRow = chefPage.locator('.team-row', { hasText: 'Leo Brandt' });
  await leoRow.getByRole('button', { name: 'Leo Brandt bearbeiten' }).click();
  const modal = chefPage.locator('.modal');
  await modal.waitFor();
  await modal.getByRole('radio', { name: 'Deaktiviert' }).click();
  await modal.getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast(chefPage, 'Konto aktualisiert');
  await modal.waitFor({ state: 'detached' });
  assert.match(await leoRow.innerText(), /Deaktiviert/i);

  const leoContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
  const leoPage = await leoContext.newPage();
  await leoPage.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await leoPage.locator('#login-email').fill('leo@studio.test');
  await leoPage.locator('#login-password').fill(leoPassword);
  await leoPage.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await leoPage.locator('.form-error').waitFor();
  assert.match(await leoPage.locator('.form-error').innerText(), /deaktiviert/i);
  await leoContext.close();
});

await browser.close();

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} Team-Flows erfolgreich.`);
if (errors.length) console.log(`\nKonsolenfehler:\n${errors.join('\n')}`);
if (failed.length) process.exitCode = 1;
