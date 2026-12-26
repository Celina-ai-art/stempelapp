import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://localhost:8790';
const outDir = path.resolve('screenshots');
await mkdir(outDir, { recursive: true });

const executablePath =
  process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'de-DE',
});
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

const allRoutes = ['/', '/zeiten', '/projekte', '/berichte', '/abwesenheiten', '/einstellungen', '/mehr'];
const targets = process.argv.slice(2).length ? process.argv.slice(2) : allRoutes;

for (const route of targets) {
  const name = route === '/' ? 'home' : route.replace(/^\//, '').replace(/\//g, '-');
  await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, `mobile-${name}.png`), fullPage: process.env.FULL === '1' });
  console.log(`📸 mobile-${name}${process.env.FULL === '1' ? ' (full)' : ''}`);
}

console.log(errors.length ? `\nFEHLER:\n${errors.join('\n')}` : '\nKeine Konsolenfehler.');
await browser.close();
