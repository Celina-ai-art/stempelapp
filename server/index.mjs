import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const port = Number(process.env.PORT) || 8790;

if (!existsSync(path.join(distDir, 'index.html'))) {
  console.error('Der Ordner dist/ fehlt. Bitte zuerst `npm run build` ausführen.');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'stempel',
    version: '1.10.0',
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
    storageConfigured: false,
  });
});

app.use(
  express.static(distDir, {
    index: false,
    setHeaders(res, filePath) {
      const normalized = filePath.split(path.sep).join('/');
      if (normalized.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (normalized.endsWith('/sw.js') || normalized.endsWith('/index.html') || normalized.endsWith('.webmanifest')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/api/')) return next();
  res.setHeader('Cache-Control', 'no-cache');
  return res.sendFile(path.join(distDir, 'index.html'));
});

app.use((req, res) => {
  res.status(404).json({ error: 'not_found', path: req.path });
});

app.listen(port, () => {
  console.log(`Stempel läuft auf http://localhost:${port}`);
});
