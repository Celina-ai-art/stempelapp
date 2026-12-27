import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const base = process.env.BASE_URL || 'https://stempelapp-two.vercel.app';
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

const readState = () => page.evaluate(() => JSON.parse(localStorage.getItem('stempelapp.state.v2')));
const wait = (ms) => page.waitForTimeout(ms);
const toast = async (text) => {
  await page.locator('.toast', { hasText: text }).first().waitFor({ state: 'visible', timeout: 5000 });
};
const modal = () => page.locator('.modal');
const confirmDialog = async (label) => {
  const dialog = page.locator('.modal').filter({ has: page.locator('.confirm') });
  await dialog.getByRole('button', { name: label, exact: true }).click();
};
const waitSaved = async (check) => {
  await page.waitForFunction(check, null, { timeout: 5000 });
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
    console.log(`✗ ${name}\n  ${String(error?.stack || error).split('\n').slice(0, 7).join('\n  ')}`);
    await page.screenshot({ path: path.join(outDir, `fehler-${name.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: true }).catch(() => {});
  }
}

console.log(`QA gegen: ${base}\n`);

/* ------------------------------------------------------------------ */
await flow('1 · Frischer Start mit Standard-Kategorien, eigenes Projekt anlegen, Stempeluhr', async () => {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  assert.equal(await page.locator('.demo-banner').count(), 0);
  const initialState = await readState();
  assert.equal(initialState.version, 2);
  // Ab Start vorhanden: Azubispot, PowerPoint, Schulen, Vertrieb, Studenten – ohne Zeiten oder Projekte mit Stunden.
  assert.deepEqual(
    initialState.projects.map((project) => project.name),
    ['Azubispot', 'PowerPoint', 'Schulen', 'Vertrieb', 'Studenten'],
  );
  assert.equal(initialState.projects.every((project) => project.archived === false), true);
  assert.equal(initialState.defaultCategoriesSeeded, true);
  assert.deepEqual(initialState.entries, []);
  assert.equal(initialState.trackingStartDate, null);
  assert.match(await page.locator('.today-card').innerText(), /Noch keine Zeiten erfasst/i);
  const todayText = await page.locator('.today-card').innerText();
  assert.match(todayText, /\+0:00 Std\./);
  assert.doesNotMatch(todayText, /−\d/);
  assert.match(await page.locator('.week-card__foot').innerText(), /\+0:00 Std\./);
  assert.doesNotMatch(await page.locator('.week-card__foot').innerText(), /−\d/);
  assert.equal(await page.getByRole('button', { name: 'Arbeit starten' }).isVisible(), true);
  // Auswahl steht anfangs bewusst auf „Ohne Projekt“; Start ohne Projekt öffnet die Projekt-Anlege-Maske mit Hinweis.
  assert.equal(await page.locator('.clock-select').inputValue(), '');
  assert.equal(await page.locator('.clock-card__credit').count(), 0);

  // Azubispot auswählen → Hinweis auf die automatische 12-Stunden-Gutschrift.
  await page.locator('.clock-select').selectOption({ label: 'Azubispot' });
  await page.locator('.clock-card__credit').waitFor();
  assert.match(await page.locator('.clock-card__credit').innerText(), /12:00 Std\./);
  assert.match(await page.locator('.clock-card__credit').innerText(), /unabhängig von der gestempelten Dauer/i);
  await page.locator('.clock-select').selectOption({ label: 'PowerPoint' });
  assert.equal(await page.locator('.clock-card__credit').count(), 0);
  await page.locator('.clock-select').selectOption({ label: 'Ohne Projekt' });

  // Eigenes Projekt über den Dialog anlegen.
  await page.getByRole('button', { name: 'Neues Projekt anlegen' }).click();
  await modal().waitFor();
  assert.match(await modal().locator('.modal__title').innerText(), /Neues Projekt/);
  // Nur Kategorie und Notiz – keine Stunden, Preise, Budgets oder Kundennamen.
  await modal().locator('.modal__body').getByLabel('Kategorie').fill('Website Relaunch');
  await modal().locator('.modal__body').getByLabel(/Notiz/).fill('Konzept, Design & Relaunch');
  assert.equal(await modal().getByLabel(/Stundensatz|Stundenbudget|Kunde|Budget/).count(), 0, 'Keine Preis- oder Stundenfelder');
  assert.equal(await modal().locator('.form-hint--credit').count(), 0, 'Keine 12-Stunden-Regel für normale Kategorien');
  // Tippt man „Azubispot“, erklärt der Dialog die Sonderregel – hier nur prüfen, nicht speichern.
  await modal().locator('.modal__body').getByLabel('Kategorie').fill('Azubispot');
  assert.match(await modal().locator('.form-hint--credit').innerText(), /12 Std\./);
  await modal().locator('.modal__body').getByLabel('Kategorie').fill('Website Relaunch');
  assert.equal(await modal().locator('.form-hint--credit').count(), 0);
  await modal().getByRole('button', { name: 'Projekt anlegen' }).click();
  await toast('Projekt angelegt');
  await modal().waitFor({ state: 'detached' });

  let state = await readState();
  assert.equal(state.projects.length, 6);
  const ownProject = state.projects.find((project) => project.name === 'Website Relaunch');
  assert.ok(ownProject, 'Eigenes Projekt wurde angelegt');
  assert.equal(ownProject.note, 'Konzept, Design & Relaunch');
  assert.equal('hourlyRate' in ownProject, false);
  assert.equal('budgetHours' in ownProject, false);
  assert.equal('client' in ownProject, false);
  assert.equal(state.entries.length, 0);
  assert.equal(state.trackingStartDate, null);
  assert.equal(await page.locator('.clock-select').inputValue(), ownProject.id);
  assert.equal(await page.getByRole('button', { name: 'Arbeit starten' }).isVisible(), true);

  // Einstempeln
  await page.getByRole('button', { name: 'Arbeit starten' }).click();
  await toast('Eingestempelt');
  state = await readState();
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].end, null);
  assert.equal(state.entries[0].projectId, ownProject.id);
  const firstDayKey = await page.evaluate((iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, state.entries[0].start);
  assert.equal(state.trackingStartDate, firstDayKey);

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

  // Projekt während der Arbeit wechseln: beendet den laufenden Block und beginnt einen neuen
  await page.locator('.clock-select').selectOption({ label: 'Ohne Projekt' });
  await wait(250);
  state = await readState();
  const workAfterFirst = state.entries.filter((e) => e.type === 'work');
  assert.equal(workAfterFirst.length, 2);
  assert.notEqual(workAfterFirst[0].end, null);
  assert.equal(workAfterFirst[1].end, null);
  assert.equal(workAfterFirst[1].projectId, null);

  await page.locator('.clock-select').selectOption({ label: 'Website Relaunch' });
  await wait(250);
  state = await readState();
  const workAfterSecond = state.entries.filter((e) => e.type === 'work');
  assert.equal(workAfterSecond.length, 3);
  assert.equal(workAfterSecond[2].end, null);
  assert.equal(workAfterSecond[2].projectId, state.projects.find((p) => p.name === 'Website Relaunch').id);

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
  await modal().getByLabel('Projekt', { exact: true }).selectOption({ label: 'Website Relaunch' });
  await modal().getByLabel(/Notiz/).fill('Konzept & Abstimmung');
  await modal().getByRole('button', { name: 'Arbeitszeit speichern' }).click();
  await toast('Arbeitszeit nachgetragen');
  await modal().waitFor({ state: 'detached' });
  let state = await readState();
  assert.equal(state.trackingStartDate, yesterday);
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
  await modal().getByRole('button', { name: 'Arbeitszeit speichern' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /überschneidet/);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });

  // Bearbeiten
  await row.getByRole('button', { name: 'Eintrag bearbeiten' }).click();
  await modal().waitFor();
  assert.match(await modal().locator('.modal__title').innerText(), /Arbeitszeit & Pause bearbeiten/);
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

  // Arbeitszeit & Pause in einer Maske: verknüpfte Pause wird vom Arbeitsblock abgezogen
  await page.locator('.page-head__actions').getByRole('button', { name: 'Zeit nachtragen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Datum', { exact: true }).fill(yesterday);
  await modal().getByLabel('Beginn', { exact: true }).fill('09:00');
  await modal().getByLabel('Ende', { exact: true }).fill('17:00');
  await modal().locator('label.switch', { hasText: 'Pause abziehen' }).click();
  assert.equal(await modal().getByLabel('Pause abziehen').isChecked(), true, 'Pause abziehen aktiviert');
  await modal().getByRole('button', { name: '60 Min.' }).click();
  await modal().getByLabel('Projekt', { exact: true }).selectOption({ label: 'Website Relaunch' });
  await modal().getByLabel(/Notiz/).fill('Konzeption mit Pause');
  await modal().getByRole('button', { name: 'Arbeitszeit speichern' }).click();
  await toast('Arbeitszeit und Pause nachgetragen');
  await modal().waitFor({ state: 'detached' });
  const combinedRow = page.locator('.entry-row', { hasText: 'Konzeption mit Pause' });
  await combinedRow.waitFor();
  assert.match(await combinedRow.innerText(), /7:00 Std\./);
  const combinedState = await readState();
  const linkedWork = combinedState.entries.find((entry) => entry.note === 'Konzeption mit Pause');
  const linkedPause = linkedWork
    ? combinedState.entries.find((entry) => entry.linkedWorkId === linkedWork.id)
    : null;
  assert.ok(linkedWork && linkedPause, 'Verknüpfte Pause wurde angelegt');
  assert.equal((Date.parse(linkedWork.end) - Date.parse(linkedWork.start)) / 3600000, 8, 'Arbeitsblock 09:00–17:00');
  assert.equal((Date.parse(linkedPause.end) - Date.parse(linkedPause.start)) / 60000, 60, 'Pause 60 Minuten');
  // Beim Löschen des Arbeitsblocks verschwindet die verknüpfte Pause mit.
  await combinedRow.getByRole('button', { name: 'Eintrag löschen' }).click();
  await confirmDialog('Eintrag löschen');
  await toast('Eintrag gelöscht');
  await combinedRow.waitFor({ state: 'detached' });
  const afterCleanup = await readState();
  assert.equal(
    afterCleanup.entries.some((entry) => entry.id === linkedPause.id),
    false,
    'Verknüpfte Pause wurde mitgelöscht',
  );

  // Azubispot: jeder Eintrag zählt automatisch 12:00 Std. – unabhängig von der gestempelten Dauer.
  await page.locator('.page-head__actions').getByRole('button', { name: 'Zeit nachtragen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Datum', { exact: true }).fill(yesterday);
  await modal().getByLabel('Beginn', { exact: true }).fill('09:00');
  await modal().getByLabel('Ende', { exact: true }).fill('10:00');
  await modal().getByLabel('Projekt', { exact: true }).selectOption({ label: 'Azubispot' });
  await modal().getByLabel(/Notiz/).fill('Azubi-Tag');
  await modal().locator('.form-hint--credit').waitFor();
  assert.match(await modal().locator('.form-hint--credit').innerText(), /12 Std\./);
  assert.match(await modal().locator('.time-summary__net').innerText(), /Netto-Arbeitszeit\s*12 Std\./i);
  await modal().getByRole('button', { name: 'Arbeitszeit speichern' }).click();
  await toast('Arbeitszeit nachgetragen');
  await modal().waitFor({ state: 'detached' });
  const azubiRow = page.locator('.entry-row', { hasText: 'Azubi-Tag' });
  await azubiRow.waitFor();
  assert.match(await azubiRow.innerText(), /12:00 Std\./);
  assert.match(await azubiRow.innerText(), /09:00 – 10:00/);
  assert.match(await azubiRow.innerText(), /12 Std\. angerechnet/i);
  // Auch in der gefilterten Summe zählen 12 Stunden statt einer gestempelten Stunde.
  await page.locator('#times-search').fill('Azubi-Tag');
  await page.locator('.entry-row', { hasText: 'Azubi-Tag' }).waitFor();
  assert.match(await page.locator('.summary-strip .summary-item').first().innerText(), /Arbeitszeit\s*12:00 Std\./i);
  await page.locator('#times-search').fill('');

  // Filter
  state = await readState();
  assert.equal(state.projects.length, 6);
  assert.equal(state.projects.some((project) => project.name === 'Website Relaunch'), true);
  await page.locator('#times-search').fill('gibtesnicht');
  await page.getByText('Keine Einträge gefunden').waitFor();
  await page.locator('.filter-reset').click();
  await page.locator('.entry-row').first().waitFor();
});

/* ------------------------------------------------------------------ */
await flow('3 · Projekte: Standard-Kategorien, anlegen, validieren, bearbeiten, archivieren, löschen', async () => {
  await page.goto(`${base}/projekte`, { waitUntil: 'networkidle' });
  for (const name of ['Azubispot', 'PowerPoint', 'Schulen', 'Vertrieb', 'Studenten']) {
    await page.locator('.project-card', { hasText: name }).first().waitFor();
  }
  const azubiCard = page.locator('.project-card', { hasText: 'Azubispot' }).first();
  assert.match(await azubiCard.innerText(), /Automatisch 12:00 Std\. Arbeitszeit pro Eintrag/);
  const powerpointCard = page.locator('.project-card', { hasText: 'PowerPoint' }).first();
  assert.doesNotMatch(await powerpointCard.innerText(), /Automatisch 12:00 Std\./);
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  await modal().waitFor();
  await modal().locator('.modal__body').getByLabel('Kategorie').fill('Testprojekt');
  await modal().locator('.modal__body').getByLabel(/Notiz/).fill('Testnotiz: Entwürfe und Abstimmung');
  await modal().getByRole('radio', { name: 'Lagune' }).click();
  assert.equal(await modal().getByLabel(/Stundensatz|Stundenbudget|Kunde|Budget/).count(), 0, 'Keine Preis- oder Stundenfelder');
  await modal().getByRole('button', { name: 'Projekt anlegen' }).click();
  await toast('Projekt angelegt');
  await modal().waitFor({ state: 'detached' });
  const card = page.locator('.project-card', { hasText: 'Testprojekt' });
  await card.waitFor();
  assert.match(await card.innerText(), /KATEGORIE/i);
  assert.match(await card.innerText(), /Testnotiz: Entwürfe und Abstimmung/);
  assert.doesNotMatch(await card.innerText(), /€|Budget|Umsatz|Stundensatz/i);

  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  await modal().waitFor();
  await modal().locator('.modal__body').getByLabel('Kategorie').fill('A');
  await modal().getByRole('button', { name: 'Projekt anlegen' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /mindestens 2/);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });

  await card.getByRole('button', { name: 'Projekt Testprojekt bearbeiten' }).click();
  await modal().waitFor();
  await modal().locator('.modal__body').getByLabel('Kategorie').fill('Testprojekt Plus');
  await modal().locator('.modal__body').getByLabel(/Notiz/).fill('Aktualisierte Notiz');
  await modal().getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Projekt aktualisiert');
  await modal().waitFor({ state: 'detached' });
  const renamed = page.locator('.project-card', { hasText: 'Testprojekt Plus' });
  await renamed.waitFor();
  assert.match(await renamed.innerText(), /Aktualisierte Notiz/);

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

  // Projekt mit Zeiten (Website Relaunch) bietet keinen Löschen-Button an.
  const usedCard = page.locator('.project-card', { hasText: 'Website Relaunch' });
  assert.equal(await usedCard.getByRole('button', { name: /Projekt Website Relaunch löschen/ }).count(), 0);

  await activeCard.getByRole('button', { name: 'Projekt Testprojekt Plus löschen' }).click();
  await confirmDialog('Projekt löschen');
  await toast('Projekt gelöscht');
  await activeCard.waitFor({ state: 'detached' });
  const state = await readState();
  assert.equal(state.projects.some((p) => p.name === 'Testprojekt Plus'), false);
});

/* ------------------------------------------------------------------ */
let approvalUrl = '';
await flow('4 · Urlaub einreichen, per Link genehmigen, E-Mail-Status, Zurückziehen, Krankmeldung', async () => {
  await page.goto(`${base}/abwesenheiten`, { waitUntil: 'networkidle' });
  await page.locator('.page-head__actions').getByRole('button', { name: 'Urlaub einreichen' }).click();
  await modal().waitFor();
  assert.match(await modal().locator('.modal__title').innerText(), /Urlaub einreichen/);

  // Validierung: fehlende E-Mail
  await modal().getByLabel('Von', { exact: true }).fill('2026-12-28');
  await modal().getByLabel('Bis', { exact: true }).fill('2026-12-30');
  await modal().getByLabel('Dein Name').fill('Kim Muster');
  await modal().getByLabel(/Deine E-Mail/).fill('keine-mail');
  await modal().getByLabel(/E-Mail Genehmigung/).fill('chef@example.com');
  await modal().getByRole('button', { name: 'Urlaub einreichen' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /gültige E-Mail-Adresse/);

  await modal().getByLabel(/Deine E-Mail/).fill('kim@example.com');
  await modal().getByLabel(/Notiz/).fill('Winterurlaub in den Bergen');
  assert.match(await modal().locator('.entry-preview').innerText(), /3\s+Arbeitstage/);
  await modal().getByRole('button', { name: 'Urlaub einreichen' }).click();
  await toast('Urlaub eingereicht');
  await modal().waitFor({ state: 'detached' });

  let state = await readState();
  assert.equal(state.vacationRequests.length, 1);
  assert.equal(state.vacationRequests[0].status, 'pending');
  assert.equal(state.settings.name, 'Kim Muster');
  assert.equal(state.settings.email, 'kim@example.com');
  assert.equal(state.settings.approverEmail, 'chef@example.com');
  assert.equal(state.absences.filter((a) => a.type === 'urlaub').length, 0, 'Offener Antrag zählt noch nicht als Urlaub');
  const request = state.vacationRequests[0];
  approvalUrl = request.approvalUrl;
  assert.ok(approvalUrl && approvalUrl.includes('/urlaub/genehmigen?token='));

  let requestRow = page.locator('.request-row', { hasText: 'Winterurlaub in den Bergen' });
  await requestRow.waitFor();
  assert.match(await requestRow.innerText(), /In Bearbeitung/i);
  assert.match(await requestRow.locator('.request-row__status').innerText(), /wartet auf Genehmigung oder Ablehnung/);
  assert.match(await requestRow.innerText(), /3\s+Arbeitstage/);
  assert.match(await requestRow.innerText(), /E-Mail-Versand derzeit nicht eingerichtet/);
  assert.equal(await requestRow.locator('.request-row__approval-link').count(), 1);
  assert.match(await page.locator('.abs-card--vacation').innerText(), /25 Tage übrig/);
  assert.match(await page.locator('.abs-card--vacation').innerText(), /3 Tage in Bearbeitung/);

  // Auf der Startseite erscheint der offene Antrag als „In Bearbeitung“, bevor er genehmigt wurde.
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const pendingUpcoming = page.locator('.upcoming--pending');
  await pendingUpcoming.waitFor();
  const pendingText = await pendingUpcoming.innerText();
  assert.match(pendingText, /In Bearbeitung/i);
  assert.match(pendingText, /wartet auf Entscheidung/i);
  assert.match(pendingText, /3 Arbeitstage/);
  assert.match(pendingText, /Winterurlaub in den Bergen/);
  assert.equal(
    await page.locator('.upcoming:not(.upcoming--pending)').filter({ hasText: 'Winterurlaub in den Bergen' }).count(),
    0,
    'Offener Antrag zählt noch nicht als genehmigter Urlaub',
  );

  // Genehmigungsseite über den Link öffnen und genehmigen
  await page.goto(approvalUrl, { waitUntil: 'networkidle' });
  await page.locator('.approval-card').waitFor();
  await page.getByRole('heading', { name: 'Urlaubsantrag prüfen' }).waitFor();
  const approvalText = await page.locator('.approval-card').innerText();
  assert.match(approvalText, /Kim Muster/);
  assert.match(approvalText, /3 Arbeitstage/);
  assert.match(approvalText, /Winterurlaub in den Bergen/);
  await page.getByRole('button', { name: 'Urlaub genehmigen' }).click();
  await page.getByRole('heading', { name: 'Urlaub genehmigt.' }).waitFor();
  assert.match(await page.locator('.approval-card').innerText(), /E-Mail-Versand ist noch nicht eingerichtet/);
  // Zweiter Klick auf einen bereits entschiedenen Link ist nicht möglich – die Seite zeigt den Status.
  assert.equal(await page.getByRole('button', { name: 'Urlaub genehmigen' }).count(), 0);

  // Zurück in der App: Antrag wird automatisch synchronisiert und angerechnet.
  await page.goto(`${base}/abwesenheiten`, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => document.querySelector('.request-row .badge')?.textContent?.includes('Genehmigt'),
    null,
    { timeout: 8000 },
  );
  requestRow = page.locator('.request-row', { hasText: 'Winterurlaub in den Bergen' });
  assert.match(await requestRow.innerText(), /Genehmigt/);
  assert.match(await requestRow.innerText(), /Bestätigungs-E-Mail wurde nicht versendet/);
  assert.match(await page.locator('.abs-card--vacation').innerText(), /22 Tage übrig/);
  assert.match(await page.locator('.abs-card--vacation').innerText(), /3 von 25 Tagen genehmigt/);
  state = await readState();
  const approvedRequest = state.vacationRequests.find((r) => r.id === request.id);
  assert.equal(approvedRequest.status, 'approved');
  assert.equal(approvedRequest.emailStatus.decision, 'not_configured');
  const approvedAbsence = state.absences.find((a) => a.requestId === request.id);
  assert.ok(approvedAbsence);
  assert.equal(approvedAbsence.type, 'urlaub');

  // Nach der Genehmigung verschwindet „In Bearbeitung“ – auf der Startseite und in den Abwesenheiten.
  assert.equal(await page.getByText('In Bearbeitung', { exact: true }).count(), 0);
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.upcoming--pending').count(), 0);
  const approvedUpcoming = await page.locator('.upcoming').first().innerText();
  assert.match(approvedUpcoming, /Urlaub/);
  assert.doesNotMatch(approvedUpcoming, /In Bearbeitung/);
  await page.goto(`${base}/abwesenheiten`, { waitUntil: 'networkidle' });
  assert.equal(approvedAbsence.startDate, '2026-12-28');
  assert.equal(approvedAbsence.endDate, '2026-12-30');

  // Überschneidung mit genehmigtem Antrag wird abgelehnt
  await page.locator('.page-head__actions').getByRole('button', { name: 'Urlaub einreichen' }).click();
  await modal().waitFor();
  assert.equal(await modal().getByLabel('Dein Name').inputValue(), 'Kim Muster');
  assert.equal(await modal().getByLabel(/Deine E-Mail/).inputValue(), 'kim@example.com');
  await modal().getByLabel('Von', { exact: true }).fill('2026-12-29');
  await modal().getByLabel('Bis', { exact: true }).fill('2026-12-31');
  await modal().getByRole('button', { name: 'Urlaub einreichen' }).click();
  assert.match(await modal().locator('.form-error').innerText(), /überschneidet/);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });

  // Zweiten Antrag einreichen und zurückziehen
  await page.locator('.page-head__actions').getByRole('button', { name: 'Urlaub einreichen' }).click();
  await modal().waitFor();
  await modal().getByLabel('Von', { exact: true }).fill('2026-12-31');
  await modal().getByLabel('Bis', { exact: true }).fill('2026-12-31');
  await modal().getByLabel(/Notiz/).fill('Silvester frei');
  await modal().getByRole('button', { name: 'Urlaub einreichen' }).click();
  await toast('Urlaub eingereicht');
  await modal().waitFor({ state: 'detached' });
  const secondRow = page.locator('.request-row', { hasText: 'Silvester frei' });
  await secondRow.waitFor();
  await secondRow.getByRole('button', { name: 'Zurückziehen' }).click();
  const withdrawDialog = page.locator('.modal').filter({ hasText: 'Urlaubsantrag zurückziehen?' });
  await withdrawDialog.getByRole('button', { name: 'Antrag zurückziehen' }).click();
  await toast('Urlaubsantrag zurückgezogen');
  await page.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.request-row')).some(
        (row) => row.textContent?.includes('Silvester frei') && row.textContent?.includes('Zurückgezogen'),
      ),
    null,
    { timeout: 5000 },
  );
  state = await readState();
  assert.equal(state.vacationRequests.find((r) => r.note === 'Silvester frei').status, 'withdrawn');
  // Zurückgezogenen Antrag aus der lokalen Liste entfernen
  const withdrawnRow = page.locator('.request-row', { hasText: 'Silvester frei' });
  await withdrawnRow.getByRole('button', { name: 'Antrag aus der Liste entfernen' }).click();
  await confirmDialog('Aus Liste entfernen');
  await withdrawnRow.waitFor({ state: 'detached' });
  assert.equal((await readState()).vacationRequests.length, 1);

  // Krankmeldung direkt erfassen, bearbeiten und löschen
  await page.locator('.page-head__actions').getByRole('button', { name: 'Abwesenheit', exact: true }).click();
  await modal().waitFor();
  assert.match(await modal().locator('.modal__title').innerText(), /Abwesenheit eintragen/);
  assert.match(await modal().locator('.modal__title + p, .modal__subtitle').innerText(), /Krankheit|Abwesenheit/);
  await modal().getByLabel('Von', { exact: true }).fill('2026-11-10');
  await modal().getByLabel('Bis', { exact: true }).fill('2026-11-11');
  await modal().getByLabel(/Notiz/).fill('Test-Krankmeldung');
  await modal().getByRole('button', { name: 'Abwesenheit speichern' }).click();
  await toast('Abwesenheit eingetragen');
  await modal().waitFor({ state: 'detached' });
  let sickRow = page.locator('.absence-row', { hasText: 'Test-Krankmeldung' });
  await sickRow.waitFor();
  assert.match(await page.locator('.abs-card--sick').innerText(), /2 Tage/);

  await sickRow.getByRole('button', { name: 'Krank bearbeiten' }).click();
  await modal().waitFor();
  await modal().getByLabel('Bis', { exact: true }).fill('2026-11-12');
  await modal().getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Abwesenheit aktualisiert');
  await modal().waitFor({ state: 'detached' });
  sickRow = page.locator('.absence-row', { hasText: 'Test-Krankmeldung' });
  assert.match(await sickRow.innerText(), /3\s+Arbeitstage/);
  assert.match(await page.locator('.abs-card--sick').innerText(), /3 Tage/);
  await sickRow.getByRole('button', { name: 'Krank löschen' }).click();
  await confirmDialog('Abwesenheit löschen');
  await toast('Abwesenheit gelöscht');
  await sickRow.waitFor({ state: 'detached' });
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

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV exportieren' }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), `stempel-zeiten-2026-12-01-bis-${toKey(now)}.csv`);
  const csvPath = path.join(tmpDir, download.suggestedFilename());
  await download.saveAs(csvPath);
  const csv = await readFile(csvPath, 'utf8');
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /Datum;Typ;Beginn;Ende;Dauer \(Std\.\)/);
  assert.match(csv, /Arbeit;.*Website Relaunch/);
  // Azubispot: 09:00–10:00 gestempelt, aber 12,00 Std. Arbeitszeit im Export – trotz 15-Min.-Rundung.
  assert.match(csv, /Arbeit;09:00;10:00;12,00;Azubispot;Azubi-Tag/);
  assert.match(await page.locator('.report-projects').innerText(), /Azubispot/);

  const readoutBefore = await page.locator('.rc-readout__title').innerText();
  const cols = page.locator('.rc-col');
  assert.ok((await cols.count()) >= 2);
  await cols.nth(1).hover();
  await wait(150);
  assert.notEqual(await page.locator('.rc-readout__title').innerText(), readoutBefore);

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
await flow('6 · Einstellungen: Profil, E-Mails, Design, Backup, Daten löschen', async () => {
  await page.goto(`${base}/einstellungen`, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.data-action', { hasText: 'Beispieldaten' }).count(), 0);
  assert.match(await page.locator('.mail-status--warn').innerText(), /E-Mail-Versand ist noch nicht eingerichtet/);
  await page.locator('#settings-name').fill('Kim Muster');
  await page.locator('#settings-role').fill('Produktdesign');
  await page.locator('#settings-email').fill('kim.muster@example.com');
  await page.locator('#settings-approver-email').fill('leitung@example.com');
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
  assert.equal(state.settings.email, 'kim.muster@example.com');
  assert.equal(state.settings.approverEmail, 'leitung@example.com');
  assert.equal(state.settings.dailyHours[0], 7);
  assert.equal(state.settings.vacationDays, 30);
  assert.equal(state.settings.roundingMinutes, 15);
  assert.match(await page.locator('.sidebar__profile').innerText(), /Kim Muster/);
  assert.match(await page.locator('.settings-savebar__state').innerText(), /Alles gespeichert/);

  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('#settings-name').inputValue(), 'Kim Muster');
  assert.equal(await page.locator('#settings-day-0').inputValue(), '7');
  assert.equal(await page.locator('#settings-vacation').inputValue(), '30');
  assert.equal(await page.locator('#settings-email').inputValue(), 'kim.muster@example.com');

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

  const downloadPromise = page.waitForEvent('download');
  await page.locator('.data-action', { hasText: 'Backup exportieren' }).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^stempel-backup-\d{4}-\d{2}-\d{2}\.json$/);
  backupPath = path.join(tmpDir, 'backup.json');
  await download.saveAs(backupPath);
  const exported = JSON.parse(await readFile(backupPath, 'utf8'));
  assert.equal(exported.version, 2);
  assert.equal(exported.settings.name, 'Kim Muster');
  assert.ok(exported.entries.length >= 3);
  assert.equal(exported.vacationRequests.length, 1);
  assert.equal(exported.vacationRequests[0].status, 'approved');
  // 5 Standard-Kategorien + Website Relaunch (Testprojekt Plus wurde zuvor gelöscht).
  assert.equal(exported.projects.length, 6);
  assert.equal(exported.defaultCategoriesSeeded, true);

  await page.locator('#settings-name').fill('Zwischenstand');
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await toast('Einstellungen gespeichert');
  await page.locator('input[type="file"]').setInputFiles(backupPath);
  await page.locator('.modal', { hasText: 'Backup importieren?' }).waitFor();
  await confirmDialog('Backup importieren');
  await toast('Backup importiert');
  await waitSaved(() => JSON.parse(localStorage.getItem('stempelapp.state.v2')).settings.name === 'Kim Muster');
  await wait(200);
  assert.equal(await page.locator('#settings-name').inputValue(), 'Kim Muster');
  state = await readState();
  assert.equal(state.trackingStartDate, exported.trackingStartDate);
  assert.ok(state.trackingStartDate);
  assert.ok(state.absences.some((a) => a.requestId));

  const badPath = path.join(tmpDir, 'kaputt.json');
  await writeFile(badPath, '{ das ist kein json');
  await page.locator('input[type="file"]').setInputFiles(badPath);
  await page.locator('.modal', { hasText: 'Backup importieren?' }).waitFor();
  await confirmDialog('Backup importieren');
  await toast('kein gültiges JSON');
  assert.equal((await readState()).settings.name, 'Kim Muster');

  // Alle Daten löschen → Zeiten weg, keine Minusstunden, Standard-Kategorien bleiben als sauberer Start
  await page.locator('.data-action', { hasText: 'Alle Daten löschen' }).click();
  await confirmDialog('Alles löschen');
  await toast('Alle Daten gelöscht');
  await waitSaved(() => JSON.parse(localStorage.getItem('stempelapp.state.v2')).entries.length === 0);
  state = await readState();
  assert.deepEqual(
    state.projects.map((project) => project.name),
    ['Azubispot', 'PowerPoint', 'Schulen', 'Vertrieb', 'Studenten'],
  );
  assert.equal(state.projects.every((project) => project.note === '' && !project.archived), true);
  assert.equal(state.defaultCategoriesSeeded, true);
  assert.deepEqual(state.entries, []);
  assert.deepEqual(state.absences, []);
  assert.deepEqual(state.vacationRequests, []);
  assert.equal(state.trackingStartDate, null);
  assert.equal(state.settings.name, 'Kim Muster');

  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const todayText = await page.locator('.today-card').innerText();
  assert.match(todayText, /\+0:00 Std\./);
  assert.doesNotMatch(todayText, /−\d/);
  assert.equal(await page.getByRole('button', { name: 'Arbeit starten' }).isVisible(), true);
  assert.equal(await page.locator('.clock-select').inputValue(), '');
  assert.equal(await page.locator('.demo-banner').count(), 0);
});

/* ------------------------------------------------------------------ */
await flow('7 · 404-Seite', async () => {
  await page.goto(`${base}/gibt-es-nicht`, { waitUntil: 'networkidle' });
  assert.match(await page.locator('.notfound__title').innerText(), /Feierabend/);
  await page.getByRole('link', { name: /Zurück zu Heute/ }).click();
  await page.waitForURL(`${base}/`);
});

/* ------------------------------------------------------------------ */
await flow('8 · Kalender: Monatsnavigation, Tag auswählen, Krank eintragen, Urlaub-Dialog, Tagesdetails', async () => {
  const monthNames = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
  ];
  const currentMonthLabel = `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const selectedDate = `${currentMonthKey}-15`;

  await page.goto(`${base}/kalender`, { waitUntil: 'networkidle' });
  await page.locator('.cal-day').first().waitFor();
  assert.match(await page.locator('.page-head__title').innerText(), /Urlaub, Krankheit/);
  assert.equal(await page.locator('.cal-day').count(), 42);
  assert.equal(await page.locator('.cal-toolbar__title').innerText(), currentMonthLabel);
  assert.match(await page.locator('.sidebar').innerText(), /Kalender/);

  // Unbegrenzte Monatsnavigation: vor, zurück, Sprung in die Zukunft und „Heute“
  await page.getByRole('button', { name: 'Nächster Monat' }).click();
  assert.notEqual(await page.locator('.cal-toolbar__title').innerText(), currentMonthLabel);
  await page.getByRole('button', { name: 'Vorheriger Monat' }).click();
  assert.equal(await page.locator('.cal-toolbar__title').innerText(), currentMonthLabel);
  await page.locator('.cal-month-input').fill('2035-05');
  assert.equal(await page.locator('.cal-toolbar__title').innerText(), 'Mai 2035');
  await page.locator('.cal-month-input').fill('1999-02');
  assert.equal(await page.locator('.cal-toolbar__title').innerText(), 'Februar 1999');
  await page.getByRole('button', { name: 'Heute', exact: true }).click();
  assert.equal(await page.locator('.cal-toolbar__title').innerText(), currentMonthLabel);

  // Tag auswählen → Tagesdetails, Krankmeldung für genau diesen Tag erfassen
  const day = page.locator(`.cal-day[data-date="${selectedDate}"]`);
  await day.click();
  await day.waitFor();
  assert.equal(await day.getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('.cal-day-card__title').innerText(), /15\./);
  await page.getByRole('button', { name: 'Krank eintragen' }).click();
  await modal().waitFor();
  assert.equal(await modal().getByLabel('Von', { exact: true }).inputValue(), selectedDate);
  assert.equal(await modal().getByRole('radio', { name: /Krank/ }).getAttribute('aria-checked'), 'true');
  await modal().getByRole('button', { name: 'Abwesenheit speichern' }).click();
  await toast('Abwesenheit eingetragen');
  await modal().waitFor({ state: 'detached' });
  await page.locator('.cal-absence--krank').waitFor();
  assert.equal(await day.locator('.cal-bar--krank').count(), 1);
  const calendarState = await readState();
  assert.equal(
    calendarState.absences.some((absence) => absence.type === 'krank' && absence.startDate === selectedDate),
    true,
  );

  // Urlaub für den gewählten Tag öffnet den Antragsdialog vorausgefüllt (ohne einzureichen)
  await page.getByRole('button', { name: 'Urlaub eintragen' }).click();
  await modal().waitFor();
  assert.equal(await modal().getByLabel('Von', { exact: true }).inputValue(), selectedDate);
  assert.equal(await modal().getByRole('button', { name: 'Urlaub einreichen' }).isVisible(), true);
  await modal().getByRole('button', { name: 'Abbrechen' }).click();
  await modal().waitFor({ state: 'detached' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(outDir, 'desktop-kalender.png'), fullPage: true });
});

/* ------------------------------------------------------------------ */
let mobileContext;
await flow('9 · Mobile: Standard-Kategorien, Azubispot-Hinweis, Navigation, kein Überlauf, Bottom-Sheet', async () => {
  mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
  });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
  mobilePage.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`mobile console: ${msg.text()}`);
  });
  await mobilePage.goto(`${base}/`, { waitUntil: 'networkidle' });
  await mobilePage.locator('.mobile-nav').waitFor();
  assert.equal(await mobilePage.locator('.sidebar').isVisible(), false);
  const mobileNavText = await mobilePage.locator('.mobile-nav').innerText();
  for (const label of ['Heute', 'Zeiten', 'Kalender', 'Chats', 'Projekte', 'Mehr']) {
    assert.match(mobileNavText, new RegExp(label), `Mobiler Tab ${label} fehlt`);
  }
  const mobileTabFit = await mobilePage.evaluate(() => {
    const nav = document.querySelector('.mobile-nav');
    const items = [...nav.querySelectorAll('.mobile-nav__item')];
    return {
      labelOverflow: Math.max(...items.map((item) => item.scrollWidth - item.clientWidth)),
      navOverflow: nav.scrollWidth - nav.clientWidth,
    };
  });
  assert.ok(mobileTabFit.labelOverflow <= 1, `Mobile-Tab-Beschriftung läuft über: ${JSON.stringify(mobileTabFit)}`);
  assert.ok(mobileTabFit.navOverflow <= 1, `Mobile-Navigation läuft über: ${JSON.stringify(mobileTabFit)}`);
  const overflow = await mobilePage.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    win: window.innerWidth,
  }));
  assert.ok(overflow.doc <= overflow.win + 1, `horizontaler Überlauf: ${overflow.doc} > ${overflow.win}`);

  // Azubispot auswählen: Hinweis auf 12 Stunden erscheint und darf mobil keinen Überlauf erzeugen.
  await mobilePage.locator('.clock-select').selectOption({ label: 'Azubispot' });
  await mobilePage.locator('.clock-card__credit').waitFor();
  assert.match(await mobilePage.locator('.clock-card__credit').innerText(), /12:00 Std\./);
  const creditOverflow = await mobilePage.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    win: window.innerWidth,
  }));
  assert.ok(creditOverflow.doc <= creditOverflow.win + 1, `Überlauf mit Azubispot-Hinweis: ${creditOverflow.doc} > ${creditOverflow.win}`);

  const startButtonBefore = await mobilePage.getByRole('button', { name: 'Arbeit starten' }).boundingBox();
  const lateBox = await mobilePage.getByRole('button', { name: 'Nachtragen', exact: true }).boundingBox();
  assert.ok(startButtonBefore.height >= 46 && startButtonBefore.height <= 60, `Startbutton zu hoch: ${startButtonBefore.height}`);
  assert.ok(lateBox.height >= 46 && lateBox.height <= 60, `Nachtragen-Button zu hoch: ${lateBox.height}`);
  const navBox = await mobilePage.locator('.mobile-nav').boundingBox();
  assert.ok(navBox.y + navBox.height <= 845, `Mobile-Navigation ragt aus dem Viewport: ${JSON.stringify(navBox)}`);

  // Eigenes Projekt auch mobil anlegen und danach die Stempeluhr sehen
  await mobilePage.getByRole('button', { name: 'Neues Projekt anlegen' }).click();
  const projectModal = mobilePage.locator('.modal');
  await projectModal.waitFor();
  await projectModal.locator('.modal__body').getByLabel('Kategorie').fill('Mobiles Projekt');
  await projectModal.getByRole('button', { name: 'Projekt anlegen' }).click();
  await mobilePage.locator('.toast', { hasText: 'Projekt angelegt' }).first().waitFor();
  await mobilePage.waitForTimeout(450);
  assert.equal(await mobilePage.locator('.clock-select').inputValue() !== '', true);
  assert.equal(await mobilePage.getByRole('button', { name: 'Arbeit starten' }).isVisible(), true);
  const startBox = await mobilePage.getByRole('button', { name: 'Arbeit starten' }).boundingBox();
  assert.ok(startBox.height >= 46 && startBox.height <= 60, `Startbutton zu hoch: ${startBox.height}`);
  const mobileState = await mobilePage.evaluate(() => JSON.parse(localStorage.getItem('stempelapp.state.v2')));
  assert.deepEqual(
    mobileState.projects.map((project) => project.name),
    ['Azubispot', 'PowerPoint', 'Schulen', 'Vertrieb', 'Studenten', 'Mobiles Projekt'],
  );

  await mobilePage.locator('.mobile-nav').getByRole('link', { name: 'Kalender' }).click();
  await mobilePage.waitForURL(`${base}/kalender`);
  await mobilePage.locator('.cal-day').first().waitFor();
  await mobilePage.locator('.mobile-nav').getByRole('link', { name: 'Heute' }).click();
  await mobilePage.waitForURL(`${base}/`);

  await mobilePage.locator('.mobile-nav').getByRole('link', { name: 'Mehr' }).click();
  await mobilePage.waitForURL(`${base}/mehr`);
  await mobilePage.locator('.more-tile', { hasText: 'Abwesenheiten' }).click();
  await mobilePage.waitForURL(`${base}/abwesenheiten`);
  await mobilePage.locator('.mobile-nav').getByRole('link', { name: 'Heute' }).click();
  await mobilePage.waitForURL(`${base}/`);

  for (const route of ['/zeiten', '/kalender', '/projekte', '/berichte', '/abwesenheiten', '/einstellungen', '/mehr']) {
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
  await mobileContext.close();
});

/* ------------------------------------------------------------------ */
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} Flows erfolgreich.`);
if (errors.length) console.log(`\nKonsolenfehler:\n${errors.join('\n')}`);
if (failed.length) process.exitCode = 1;
