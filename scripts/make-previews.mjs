import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

/**
 * Erzeugt die README-Vorschaubilder mit einer repräsentativen Beispielbefüllung.
 * Die App selbst startet leer – diese Daten werden nur für die Screenshots in
 * den localStorage injiziert.
 */
const base = process.env.BASE_URL || 'http://localhost:8790';
const outDir = path.resolve('screenshots');
const docsDir = path.resolve('docs');
await mkdir(outDir, { recursive: true });
await mkdir(docsDir, { recursive: true });

function mulberry32(seed) {
  let v = seed >>> 0;
  return () => {
    v += 0x6d2b79f5;
    let t = v;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pad = (n) => String(n).padStart(2, '0');
const dt = (d, h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0).toISOString();
const rng = mulberry32(20261226);
const projects = [
  { id: 'preview-website', name: 'Website Relaunch', client: 'Nordlicht Studio', color: 'coral', hourlyRate: 95, budgetHours: 80, archived: false, createdAt: dt(new Date(2026, 10, 20), 9) },
  { id: 'preview-brand', name: 'Markenidentität', client: 'Berg & Tal Coffee', color: 'sage', hourlyRate: 110, budgetHours: 40, archived: false, createdAt: dt(new Date(2026, 10, 20), 9) },
  { id: 'preview-content', name: 'Newsletter & Content', client: 'Kranich Verlag', color: 'sun', hourlyRate: 85, budgetHours: 24, archived: false, createdAt: dt(new Date(2026, 10, 20), 9) },
  { id: 'preview-internal', name: 'Interne Organisation', client: '', color: 'sky', hourlyRate: null, budgetHours: null, archived: false, createdAt: dt(new Date(2026, 10, 20), 9) },
];
const notes = {
  0: ['Konzept & Wireframes', 'Designsystem & Komponenten', 'Startseite & Unterseiten', 'Übergabe an Entwicklung'],
  1: ['Logo & Farbwelt', 'Typografie & Raster', 'Markenleitfaden', 'Entwürfe präsentieren'],
  2: ['Newsletter-Layout', 'Redaktionsplan', 'LinkedIn-Beiträge', 'Bildauswahl & Text'],
  3: ['Angebote & Buchhaltung', 'Projektplanung', 'Steuerunterlagen sortieren', 'Wochenplanung'],
};
const seq = [[0, 1], [0, 2], [1, 0], [0, 3], [2, 1], [0, 1], [3, 2], [1, 0], [0, 2], [1, 3], [0, 1], [2, 0], [0, 3], [1, 2], [0, 1], [2, 3]];
const entries = [];
let idx = 0;
let dayIdx = 0;
for (let day = 1; day <= 25; day += 1) {
  const d = new Date(2026, 11, day);
  if (d.getDay() === 0 || d.getDay() === 6) continue;
  if (day === 17) continue;
  const [mp, ap] = seq[dayIdx % seq.length];
  dayIdx += 1;
  const start = 8 * 60 + 10 + 5 * Math.floor(rng() * 7);
  const lunchStart = 12 * 60 + 5 * Math.floor(rng() * 4);
  const lunchEnd = lunchStart + 30 + 5 * Math.floor(rng() * 3);
  const end = rng() < 0.18 ? 15 * 60 + 5 * Math.floor(rng() * 7) : 17 * 60 + 5 * Math.floor(rng() * 8);
  const add = (type, s, e, pi, note) => {
    if (e <= s) return;
    const startIso = dt(d, Math.floor(s / 60), s % 60);
    const endIso = dt(d, Math.floor(e / 60), e % 60);
    entries.push({
      id: `preview-entry-${idx++}`,
      type,
      start: startIso,
      end: endIso,
      projectId: type === 'work' ? projects[pi].id : null,
      note,
      createdAt: endIso,
      updatedAt: endIso,
    });
  };
  add('work', start, lunchStart, mp, notes[mp][dayIdx % notes[mp].length]);
  add('break', lunchStart, lunchEnd, null, 'Mittagspause');
  add('work', lunchEnd, end, ap, notes[ap][(dayIdx + 1) % notes[ap].length]);
}
const createdAt = dt(new Date(2026, 11, 10), 10, 15);
const decidedAt = dt(new Date(2026, 11, 12), 9, 30);
const vacation = {
  id: 'preview-vacation-1',
  startDate: '2026-12-28',
  endDate: '2026-12-30',
  note: 'Winterurlaub in den Bergen',
  employeeName: 'Kim Muster',
  employeeEmail: 'kim@example.com',
  approverEmail: 'chef@example.com',
  workingDays: 3,
  status: 'approved',
  createdAt,
  updatedAt: decidedAt,
  decidedAt,
  rejectionReason: null,
  emailStatus: { submitted: 'sent', approvalRequested: 'sent', decision: 'sent' },
};
const state = {
  version: 2,
  settings: {
    name: 'Kim Muster',
    role: 'Art Direction & Design',
    email: 'kim@example.com',
    approverEmail: 'chef@example.com',
    dailyHours: [8, 8, 8, 8, 8, 0, 0],
    vacationDays: 28,
    roundingMinutes: 0,
    theme: 'light',
  },
  projects,
  entries,
  absences: [
    {
      id: 'preview-sick',
      type: 'krank',
      startDate: '2026-12-17',
      endDate: '2026-12-17',
      note: 'Erkältung – vor allem Ruhe und Tee.',
      requestId: null,
      createdAt: dt(new Date(2026, 11, 17), 8),
      updatedAt: dt(new Date(2026, 11, 17), 8),
    },
    {
      id: 'vacation-preview-vacation-1',
      type: 'urlaub',
      startDate: '2026-12-28',
      endDate: '2026-12-30',
      note: 'Winterurlaub in den Bergen',
      requestId: 'preview-vacation-1',
      createdAt,
      updatedAt: decidedAt,
    },
  ],
  vacationRequests: [vacation],
  trackingStartDate: '2026-12-01',
};

const executablePath =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE', deviceScaleFactor: 1 });
await context.addInitScript((seed) => {
  localStorage.setItem('stempelapp.state.v2', JSON.stringify(seed));
}, state);
const page = await context.newPage();
const shots = [
  ['/', 'home', 'docs/preview-home.webp'],
  ['/abwesenheiten', 'absences', 'docs/preview-absences.webp'],
  ['/berichte', 'reports', 'docs/preview-reports.webp'],
  ['/einstellungen', 'settings', null],
  ['/projekte', 'projects', null],
  ['/zeiten', 'times', null],
];
for (const [route, name] of shots) {
  await page.goto(base + route, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, `preview-${name}.png`), fullPage: true });
  console.log(`📸 ${name}`);
}

// Dunkle Variante der Startseite
const darkContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'de-DE', deviceScaleFactor: 1 });
await darkContext.addInitScript((seed) => {
  localStorage.setItem('stempelapp.state.v2', JSON.stringify(seed));
}, { ...state, settings: { ...state.settings, theme: 'dark' } });
const darkPage = await darkContext.newPage();
await darkPage.goto(`${base}/`, { waitUntil: 'networkidle' });
await darkPage.evaluate(() => document.fonts.ready);
await darkPage.waitForTimeout(900);
await darkPage.screenshot({ path: path.join(outDir, 'preview-home-dark.png'), fullPage: true });
console.log('📸 home-dark');
await darkContext.close();

await browser.close();

const sharp = (await import('sharp')).default;
for (const [name, target] of [
  ['home', 'docs/preview-home.webp'],
  ['absences', 'docs/preview-absences.webp'],
  ['reports', 'docs/preview-reports.webp'],
]) {
  const info = await sharp(path.join(outDir, `preview-${name}.png`))
    .resize({ width: 1400, withoutEnlargement: true })
    .webp({ quality: 86 })
    .toFile(target);
  console.log(`✓ ${target} (${info.width}×${info.height}, ${Math.round(info.size / 1024)} KB)`);
}
