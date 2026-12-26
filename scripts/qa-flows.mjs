import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const base = process.env.BASE_URL || 'http://localhost:8790';
const outDir = path.resolve('screenshots');
const tmpDir = path.join(os.tmpdir(), 'stempel-qa');
await mkdir(outDir, { recursive: true });
await mkdir(tmpDir, { recursive: true });

const executablePath =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  locale: 'de-DE',
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

const readState = () => page.evaluate(() => JSON.parse(localStorage.getItem('stempelapp.state.v1')));
const wait = (ms) => page.waitForTimeout(ms);
const toast = async (text) => {
  await page.locator('.toast', { hasText: text }).first().waitFor({ state: 'visible', timeout: 4000 });
};
const modal = () => page.locator('.modal');
const clickModalButton = async (name) => {
  await modal().getByRole('button', { name, exact: true }).click();
};
const confirmDialog = async (label) => {
  const dialog = page.locator('.modal').filter({ has: page.locator('.confirm') });
  await dialog.getByRole('button', { name: label, exact: true }).click();
};
const waitSaved = async (check) => {
  await page.waitForFunction(check, null, { timeout: 4000 });
};

const now = new Date();
const toKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const yesterday = toKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

const results = [];
async function flow(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log(`✗ ${name}\n  ${String(error?.stack || error).split('\n').slice(0, 6).join('\n  ')}`);
    await page.screenshot({ path: path.join(outDir, `fehler-${name.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: true }).catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
await flow('1 · Stempeluhr: Einstempeln, Pause, Weiterarbeiten, Ausstempeln', async () => {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.locator('.demo-banner').waitFor();
  const startButton = page.getByRole('button', { name: 'Arbeit starten' });
  assert.equal(await startButton.isVisible(), true);
  await startButton.click();
  await toast('Demodaten entfernt');
  await page.locator('.demo-banner').waitFor({ state: 'detached' });
  let state = await readState();
  assert.equal(state.isDemo, false);
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].end, null);
  assert.equal(state.projects.length, 1);
  assert.equal(state.projects[0].name, 'Newsletter & Content');
  assert.equal(state.entries[0].projectId, state.projects[0].id);

  const timer = page.locator('.clock-card__timer');
  const first = await timer.innerText();
  await wait(1300);
  const second = await timer.innerText();
  assert.notEqual(first, second);
  assert.match(await page.locator('.clock-card').innerText(), /Arbeit läuft/i);
  assert.match(await page.locator('.side-live').innerText(), /Arbeit läuft/i);

  await page.getByRole('button', { name: 'Pause beginnen' }).click();
  await toast('Pause läuft');
  state = await readState();
  assert.equal(state.entries.length, 2);
  assert.equal(state.entries[0].end === null, false);
  assert.equal(state.entries[1].type, 'break');
  assert.equal(state.entries[1].end, null);
  assert.match(await page.locator('.clock-card').innerText(), /Pause läuft/i);

  await page.getByRole('button', { name: 'Weiterarbeiten' }).click();
  await toast('Weiter geht’s');
  state = await readState();
  assert.equal(state.entries.length, 3);
  assert.equal(state.entries[1].end === null, false);
  assert.equal(state.entries[2].type, 'work');
  assert.equal(state.entries[2].end, null);

  // Projekt während der Arbeit wechseln
  await page.locator('.clock-select').selectOption({ label: 'Ohne Projekt' });
  await wait(150);
  state = await readState();
  assert.equal(state.entries[2].projectId, null);
  await page.locator('.clock-select').selectOption({ index: 1 });
  await wait(150);
  state = await readState();
  assert.equal(state.entries[2].projectId, state.projects[0].id);

  await page.getByRole('button', { name: 'Ausstempeln' }).click();
  await toast('Ausgestempelt');
  state = await readState();
  assert.equal(state.entries.filter((e) => e.end === null).length, 0);
  assert.equal(await page.getByRole('button', { name: 'Arbeit starten' }).isVisible(), true);
});

/* ------------------------------------------------------------------ */
await flow('2 · Zeiten: nachtragen, Überschneidung, bearbeiten, löschen, Pause', async () => {
  await page.goto(`${base}/zeiten`, { waitUntil: 'networkidle' });
  await page.locator('.page-head__actions').getByRole('button', { name: 'Zeit nachtragen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Datum', { exact: true }).fill(yesterday);
  await modal().getByLabel('Beginn', { exact: true }).fill('09:00');
  await modal().getByLabel('Ende', { exact: true }).fill('12:30');
  await modal().getByLabel('Projekt', { exact: true }).selectOption({ label: 'Newsletter & Content' });
  await modal().getByLabel(/Notiz/).fill('Konzept & Abstimmung');
  await modal().getByRole('button', { name: 'Eintrag speichern' }).click();
  await toast('Arbeitszeit nachgetragen');
  await modal().waitFor({ state: 'detached' });
  let row = page.locator('.entry-row', { hasText: 'Konzept & Abstimmung' });
  await row.waitFor();
  assert.match(await row.innerText(), /3:30 Std\./);
  assert.match(await row.innerText(), /09:00 – 12:30/);

  // Überschneidung
  await page.locator('.page-head__actions').getByRole('button', { name: 'Zeit nachtragen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Datum', { exact: true }).fill(yesterday);
  await modal().getByLabel('Beginn', { exact: true }).fill('12:00');
  await modal().getByLabel('Ende', { exact: true }).fill('13:00');
  await modal().getByRole('button', { name: 'Eintrag speichern' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /überschneidet/);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });

  // Bearbeiten
  await row.getByRole('button', { name: 'Eintrag bearbeiten' }).click();
  await modal().waitFor();
  assert.match(await modal().locator('.modal__title').innerText(), /Eintrag bearbeiten/);
  await modal().getByLabel('Ende', { exact: true }).fill('13:15');
  await modal().getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Eintrag aktualisiert');
  await modal().waitFor({ state: 'detached' });
  row = page.locator('.entry-row', { hasText: 'Konzept & Abstimmung' });
  assert.match(await row.innerText(), /4:15 Std\./);
  assert.match(await row.innerText(), /09:00 – 13:15/);

  // Löschen
  await row.getByRole('button', { name: 'Eintrag löschen' }).click();
  await confirmDialog('Eintrag löschen');
  await toast('Eintrag gelöscht');
  await page.locator('.entry-row', { hasText: 'Konzept & Abstimmung' }).waitFor({ state: 'detached' });

  // Pause nachtragen
  await page.locator('.page-head__actions').getByRole('button', { name: 'Zeit nachtragen' }).click();
  await modal().waitFor();
  await modal().getByRole('radio', { name: 'Pause' }).click();
  await modal().getByLabel('Datum', { exact: true }).fill(yesterday);
  await modal().getByLabel('Beginn', { exact: true }).fill('12:30');
  await modal().getByLabel('Ende', { exact: true }).fill('13:00');
  await modal().getByLabel(/Notiz/).fill('Kaffeepause');
  await modal().getByRole('button', { name: 'Pause speichern' }).click();
  await toast('Pause nachgetragen');
  await modal().waitFor({ state: 'detached' });
  const pauseRow = page.locator('.entry-row', { hasText: 'Kaffeepause' });
  await pauseRow.waitFor();
  assert.match(await pauseRow.innerText(), /0:30 Std\./);
  await pauseRow.getByRole('button', { name: 'Eintrag löschen' }).click();
  await confirmDialog('Eintrag löschen');
  await pauseRow.waitFor({ state: 'detached' });

  // Filter
  await page.locator('#times-search').fill('gibtesnicht');
  await page.getByText('Keine Einträge gefunden').waitFor();
  await page.locator('.filter-reset').click();
  await page.locator('.entry-row').first().waitFor();
});

/* ------------------------------------------------------------------ */
await flow('3 · Projekte: anlegen, validieren, bearbeiten, archivieren, löschen', async () => {
  await page.goto(`${base}/projekte`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  await modal().waitFor();
  await modal().getByLabel('Projektname').fill('Testprojekt');
  await modal().getByLabel(/Kunde/).fill('Testkunde');
  await modal().getByRole('radio', { name: 'Lagune' }).click();
  await modal().getByLabel(/Stundensatz/).fill('120');
  await modal().getByLabel(/Stundenbudget/).fill('10');
  await modal().getByRole('button', { name: 'Projekt anlegen' }).click();
  await toast('Projekt angelegt');
  const card = page.locator('.project-card', { hasText: 'Testprojekt' });
  await card.waitFor();
  assert.match(await card.innerText(), /TESTKUNDE/i);
  assert.match(await card.innerText(), /120,00\s€/);
  assert.match(await card.innerText(), /Budget: 0 Min\. von 10 Std\./);

  // Validierung: zu kurzer Name
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  await modal().waitFor();
  await modal().getByLabel('Projektname').fill('A');
  await modal().getByRole('button', { name: 'Projekt anlegen' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /mindestens 2/);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });

  // Bearbeiten
  await card.getByRole('button', { name: 'Projekt Testprojekt bearbeiten' }).click();
  await modal().waitFor();
  await modal().getByLabel('Projektname').fill('Testprojekt Plus');
  await modal().getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Projekt aktualisiert');
  const renamed = page.locator('.project-card', { hasText: 'Testprojekt Plus' });
  await renamed.waitFor();

  // Archivieren & reaktivieren
  await renamed.getByRole('button', { name: 'Projekt Testprojekt Plus archivieren' }).click();
  await toast('Projekt archiviert');
  await page.locator('.archived-toggle').click();
  const archivedCard = page.locator('.project-card.is-archived', { hasText: 'Testprojekt Plus' });
  await archivedCard.waitFor();
  assert.match(await archivedCard.innerText(), /Archiviert/i);
  await archivedCard.getByRole('button', { name: 'Reaktivieren' }).click();
  await toast('Projekt reaktiviert');
  const activeCard = page.locator('.project-card:not(.is-archived)', { hasText: 'Testprojekt Plus' });
  await activeCard.waitFor();

  // Löschen (ohne Zeiten)
  await activeCard.getByRole('button', { name: 'Projekt Testprojekt Plus löschen' }).click();
  await confirmDialog('Projekt löschen');
  await toast('Projekt gelöscht');
  await activeCard.waitFor({ state: 'detached' });
  const state = await readState();
  assert.equal(state.projects.some((p) => p.name === 'Testprojekt Plus'), false);
});

/* ------------------------------------------------------------------ */
await flow('4 · Abwesenheiten: eintragen, Validierung, bearbeiten, löschen', async () => {
  await page.goto(`${base}/abwesenheiten`, { waitUntil: 'networkidle' });
  await page.locator('.page-head__actions').getByRole('button', { name: 'Abwesenheit eintragen' }).click();
  await modal().waitFor();
  await modal().getByRole('radio', { name: /Krank/ }).click();
  await modal().getByLabel('Von', { exact: true }).fill('2026-11-10');
  await modal().getByLabel('Bis', { exact: true }).fill('2026-11-11');
  await modal().getByLabel(/Notiz/).fill('Test-Krankmeldung');
  await modal().getByRole('button', { name: 'Abwesenheit speichern' }).click();
  await toast('Abwesenheit eingetragen');
  let row = page.locator('.absence-row', { hasText: 'Test-Krankmeldung' });
  await row.waitFor();
  assert.match(await row.innerText(), /2\s+Arbeitstage/);
  assert.match(await page.locator('.abs-card--sick').innerText(), /2 Tage/);

  // Urlaub
  await page.locator('.page-head__actions').getByRole('button', { name: 'Abwesenheit eintragen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Von', { exact: true }).fill('2026-12-28');
  await modal().getByLabel('Bis', { exact: true }).fill('2026-12-30');
  await modal().getByLabel(/Notiz/).fill('Testurlaub');
  await modal().getByRole('button', { name: 'Abwesenheit speichern' }).click();
  await toast('Abwesenheit eingetragen');
  const vacationRow = page.locator('.absence-row', { hasText: 'Testurlaub' });
  await vacationRow.waitFor();
  assert.match(await vacationRow.innerText(), /3\s+Arbeitstage/);
  assert.match(await page.locator('.abs-card--vacation').innerText(), /25 Tage übrig/);
  assert.match(await page.locator('.abs-card--vacation').innerText(), /3 von 28 Tagen verplant/);

  // Wochenende wird abgelehnt
  await page.locator('.page-head__actions').getByRole('button', { name: 'Abwesenheit eintragen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Von', { exact: true }).fill('2027-01-02');
  await modal().getByLabel('Bis', { exact: true }).fill('2027-01-03');
  await modal().getByRole('button', { name: 'Abwesenheit speichern' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /keine Arbeitstage/);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });

  // Krankmeldung bearbeiten
  await row.getByRole('button', { name: 'Krank bearbeiten' }).click();
  await modal().waitFor();
  await modal().getByLabel('Bis', { exact: true }).fill('2026-11-12');
  await modal().getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Abwesenheit aktualisiert');
  row = page.locator('.absence-row', { hasText: 'Test-Krankmeldung' });
  assert.match(await row.innerText(), /3\s+Arbeitstage/);
  assert.match(await page.locator('.abs-card--sick').innerText(), /3 Tage/);

  // Krankmeldung löschen
  await row.getByRole('button', { name: 'Krank löschen' }).click();
  await confirmDialog('Abwesenheit löschen');
  await toast('Abwesenheit gelöscht');
  await row.waitFor({ state: 'detached' });
  assert.match(await page.locator('.abs-card--sick').innerText(), /0 Tage/);
});

/* ------------------------------------------------------------------ */
await flow('5 · Berichte: Zeiträume, Chart, CSV, Druckansicht', async () => {
  await page.goto(`${base}/berichte`, { waitUntil: 'networkidle' });
  await page.locator('.report-stat').first().waitFor();
  assert.match(await page.locator('.period-nav__label strong').innerText(), /Dezember 2026/);
  assert.equal(await page.getByRole('tab', { name: 'Monat' }).getAttribute('aria-selected'), 'true');
  const pageNext = page.locator('.period-nav .icon-btn').last();
  assert.equal(await pageNext.isDisabled(), true);

  // CSV
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV exportieren' }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^stempel-zeiten-2026-12-01-bis-2026-12-26\.csv$/);
  const csvPath = path.join(tmpDir, download.suggestedFilename());
  await download.saveAs(csvPath);
  const csv = await readFile(csvPath, 'utf8');
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /Datum;Typ;Beginn;Ende;Dauer \(Std\.\)/);
  assert.match(csv, /Arbeit;.*Newsletter & Content/);

  // Chart-Interaktion
  const readoutBefore = await page.locator('.rc-readout__title').innerText();
  const cols = page.locator('.rc-col');
  assert.ok((await cols.count()) >= 2);
  await cols.nth(1).hover();
  await wait(120);
  assert.notEqual(await page.locator('.rc-readout__title').innerText(), readoutBefore);

  // Zeitraumwechsel
  await page.getByRole('tab', { name: 'Woche' }).click();
  await page.locator('.report-chart--week').waitFor();
  assert.match(await page.locator('.period-nav__label strong').innerText(), /^KW 52/);
  assert.equal(await pageNext.isDisabled(), true);
  await page.locator('.period-nav .icon-btn').first().click();
  assert.match(await page.locator('.period-nav__label strong').innerText(), /^KW 51/);
  assert.equal(await pageNext.isDisabled(), false);
  await pageNext.click();
  assert.match(await page.locator('.period-nav__label strong').innerText(), /^KW 52/);

  await page.getByRole('tab', { name: 'Jahr' }).click();
  await page.locator('.report-chart--year').waitFor();
  assert.equal(await page.locator('.rc-col').count(), 12);
  await page.getByRole('tab', { name: 'Quartal' }).click();
  await page.locator('.report-chart--quarter').waitFor();
  assert.ok((await page.locator('.rc-col').count()) >= 10);
  await page.getByRole('tab', { name: 'Monat' }).click();
  await page.locator('.report-chart--month').waitFor();

  // Druckansicht
  await page.emulateMedia({ media: 'print' });
  const printCheck = await page.evaluate(() => ({
    noPrint: getComputedStyle(document.querySelector('.no-print')).display,
    printHead: getComputedStyle(document.querySelector('.print-head')).display,
    days: getComputedStyle(document.querySelector('.report-days')).display,
    sidebar: getComputedStyle(document.querySelector('.sidebar')).display,
    headTitle: document.querySelector('.print-head__title h1')?.textContent,
  }));
  assert.equal(printCheck.noPrint, 'none');
  assert.equal(printCheck.printHead, 'flex');
  assert.equal(printCheck.days, 'block');
  assert.equal(printCheck.sidebar, 'none');
  assert.equal(printCheck.headTitle, 'Stundenzettel');
  await page.screenshot({ path: path.join(outDir, 'print-bericht.png'), fullPage: true });
  await page.emulateMedia({ media: 'screen' });
});

/* ------------------------------------------------------------------ */
let backupPath = '';
await flow('6 · Einstellungen: Profil, Wochenplan, Design, Backup, Daten', async () => {
  await page.goto(`${base}/einstellungen`, { waitUntil: 'networkidle' });
  await page.locator('#settings-name').fill('Kim Muster');
  await page.locator('#settings-role').fill('Produktdesign');
  await page.locator('#settings-day-0').fill('7');
  await page.locator('#settings-vacation').fill('30');
  await page.getByRole('radio', { name: '15 Min.' }).click();
  assert.match(await page.locator('.settings-savebar__state').innerText(), /Ungespeicherte Änderungen/);
  assert.match(await page.locator('.week-plan-summary').innerText(), /39 Std\./);
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Einstellungen gespeichert');
  let state = await readState();
  assert.equal(state.settings.name, 'Kim Muster');
  assert.equal(state.settings.role, 'Produktdesign');
  assert.equal(state.settings.dailyHours[0], 7);
  assert.equal(state.settings.vacationDays, 30);
  assert.equal(state.settings.roundingMinutes, 15);
  assert.match(await page.locator('.sidebar__profile').innerText(), /Kim Muster/);
  assert.match(await page.locator('.settings-savebar__state').innerText(), /Alles gespeichert/);

  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('#settings-name').inputValue(), 'Kim Muster');
  assert.equal(await page.locator('#settings-day-0').inputValue(), '7');
  assert.equal(await page.locator('#settings-vacation').inputValue(), '30');

  // Design dunkel
  await page.getByRole('radio', { name: /Dunkel/ }).click();
  await waitSaved(() => document.documentElement.dataset.theme === 'dark');
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await wait(300);
  assert.match(await page.locator('.page-head__title').innerText(), /Kim\./);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(outDir, 'desktop-home-dark.png'), fullPage: true });

  await page.goto(`${base}/einstellungen`, { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /Hell/ }).click();
  await waitSaved(() => document.documentElement.dataset.theme === 'light');
  await page.getByRole('button', { name: 'Verwerfen' }).click();
  await wait(100);
  assert.match(await page.locator('.settings-savebar__state').innerText(), /Alles gespeichert/);

  // Backup exportieren
  const downloadPromise = page.waitForEvent('download');
  await page.locator('.data-action', { hasText: 'Backup exportieren' }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^stempel-backup-\d{4}-\d{2}-\d{2}\.json$/);
  backupPath = path.join(tmpDir, 'backup.json');
  await download.saveAs(backupPath);
  const exported = JSON.parse(await readFile(backupPath, 'utf8'));
  assert.equal(exported.settings.name, 'Kim Muster');
  assert.ok(exported.entries.length >= 3);

  // Zwischenstand ändern und Backup importieren
  await page.locator('#settings-name').fill('Zwischenstand');
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Einstellungen gespeichert');
  await page.locator('input[type="file"]').setInputFiles(backupPath);
  await page.locator('.modal', { hasText: 'Backup importieren?' }).waitFor();
  await confirmDialog('Backup importieren');
  await toast('Backup importiert');
  await waitSaved(() => JSON.parse(localStorage.getItem('stempelapp.state.v1')).settings.name === 'Kim Muster');
  await wait(150);
  assert.equal(await page.locator('#settings-name').inputValue(), 'Kim Muster');

  // Ungültiges Backup
  const badPath = path.join(tmpDir, 'kaputt.json');
  await writeFile(badPath, '{ das ist kein json');
  await page.locator('input[type="file"]').setInputFiles(badPath);
  await page.locator('.modal', { hasText: 'Backup importieren?' }).waitFor();
  await confirmDialog('Backup importieren');
  await toast('kein gültiges JSON');
  assert.equal((await readState()).settings.name, 'Kim Muster');

  // Beispieldaten laden
  await page.locator('.data-action', { hasText: 'Beispieldaten laden' }).click();
  await confirmDialog('Beispieldaten laden');
  await toast('Beispieldaten geladen');
  await waitSaved(() => JSON.parse(localStorage.getItem('stempelapp.state.v1')).isDemo === true);
  state = await readState();
  assert.ok(state.entries.length > 20);
  assert.equal(state.settings.name, 'Alex Berger');
  await page.locator('.demo-banner').waitFor();

  // Alle Daten löschen
  await page.locator('.data-action', { hasText: 'Alle Daten löschen' }).click();
  await confirmDialog('Alles löschen');
  await toast('Alle Daten gelöscht');
  await waitSaved(() => JSON.parse(localStorage.getItem('stempelapp.state.v1')).entries.length === 0);
  state = await readState();
  assert.equal(state.isDemo, false);
  assert.equal(state.projects.length, 1);
  assert.equal(state.projects[0].name, 'Meine Arbeit');
  assert.equal(state.settings.name, 'Alex Berger');
  await page.locator('.demo-banner').waitFor({ state: 'detached' });
});

/* ------------------------------------------------------------------ */
await flow('7 · 404-Seite', async () => {
  await page.goto(`${base}/gibt-es-nicht`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('.notfound__title').innerText(), /Feierabend/);
  await page.getByRole('link', { name: /Zurück zu Heute/ }).click();
  await page.waitForURL(`${base}/`);
});

/* ------------------------------------------------------------------ */
let mobileContext;
let mobilePage;
await flow('8 · Mobile: Navigation, kein Überlauf, kompakte Stempeluhr', async () => {
  mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
  });
  mobilePage = await mobileContext.newPage();
  mobilePage.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
  await mobilePage.goto(`${base}/`, { waitUntil: 'networkidle' });
  await mobilePage.locator('.mobile-nav').waitFor();
  assert.equal(await mobilePage.locator('.sidebar').isVisible(), false);
  const overflow = await mobilePage.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    win: window.innerWidth,
  }));
  assert.ok(overflow.doc <= overflow.win + 1, `horizontaler Überlauf: ${overflow.doc} > ${overflow.win}`);
  const startBox = await mobilePage.getByRole('button', { name: 'Arbeit starten' }).boundingBox();
  const lateBox = await mobilePage.getByRole('button', { name: 'Nachtragen', exact: true }).boundingBox();
  assert.ok(startBox.height >= 46 && startBox.height <= 60, `Startbutton zu hoch: ${startBox.height}`);
  assert.ok(lateBox.height >= 46 && lateBox.height <= 60, `Nachtragen-Button zu hoch: ${lateBox.height}`);
  const navBox = await mobilePage.locator('.mobile-nav').boundingBox();
  assert.ok(navBox.y + navBox.height <= 844, 'Mobile-Navigation ragt aus dem Viewport');

  await mobilePage.locator('.mobile-nav').getByRole('link', { name: 'Mehr' }).click();
  await mobilePage.waitForURL(`${base}/mehr`);
  await mobilePage.locator('.more-tile', { hasText: 'Abwesenheiten' }).click();
  await mobilePage.waitForURL(`${base}/abwesenheiten`);
  await mobilePage.locator('.mobile-nav').getByRole('link', { name: 'Heute' }).click();
  await mobilePage.waitForURL(`${base}/`);

  for (const route of ['/zeiten', '/projekte', '/berichte', '/abwesenheiten', '/einstellungen', '/mehr']) {
    await mobilePage.goto(`${base}${route}`, { waitUntil: 'networkidle' });
    await mobilePage.waitForTimeout(250);
    const sizes = await mobilePage.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
    assert.ok(sizes.doc <= sizes.win + 1, `Überlauf auf ${route}: ${sizes.doc} > ${sizes.win}`);
  }

  // Mobiles Sheet für Zeit nachtragen
  await mobilePage.goto(`${base}/zeiten`, { waitUntil: 'networkidle' });
  await mobilePage.locator('.page-head__actions').getByRole('button', { name: 'Zeit nachtragen' }).click();
  const sheet = mobilePage.locator('.modal');
  await sheet.waitFor();
  await mobilePage.waitForTimeout(450);
  const sheetBox = await sheet.boundingBox();
  assert.ok(sheetBox.y >= 0 && sheetBox.y + sheetBox.height <= 845, `Modal passt nicht in den Viewport: ${JSON.stringify(sheetBox)}`);
  await sheet.screenshot({ path: path.join(outDir, 'mobile-entry-modal.png') });
  await sheet.getByRole('button', { name: 'Abbrechen' }).click();
});

/* ------------------------------------------------------------------ */
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Flows erfolgreich.`);
if (errors.length) console.log(`\nKonsolenfehler:\n${errors.join('\n')}`);
if (failed.length) process.exitCode = 1;
