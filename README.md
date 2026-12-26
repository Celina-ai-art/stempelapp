# Stempel – Zeiterfassung, die sich leicht anfühlt

**Live:** [stempelapp-two.vercel.app](https://stempelapp-two.vercel.app) · **Quellcode:** [github.com/Celina-ai-art/stempelapp](https://github.com/Celina-ai-art/stempelapp)

**Stempel** ist eine komplette deutsche Arbeitserfassungs-App als installierbare PWA: ein- und ausstempeln, Pausen erfassen, Zeiten nachtragen, Projekte mit Stundensatz und Budget pflegen, Berichte auswerten, Abwesenheiten planen und Daten sichern. Die App läuft live auf **Vercel**, der Quellcode liegt auf **GitHub**. Deine erfassten Zeiten bleiben dabei in deinem Browser – ohne Konto und ohne Serverdatenbank.

![Stempel – Startseite](docs/preview-home.webp)

## Funktionen im Überblick

| Bereich | Route | Was dich erwartet |
| --- | --- | --- |
| **Heute** | `/` | Stempeluhr mit Live-Timer, Tagesfortschritt, Tageskennzahlen, Wochenbalken mit Soll-Linien, Projektverteilung, letzte Einträge (direkt bearbeitbar) und nächste Abwesenheit |
| **Zeiten** | `/zeiten` | Alle Einträge nach Tagen gruppiert, Suche, Projekt- und Zeitraumfilter, Kennzahlen, manuelles Nachtragen, Bearbeiten, Löschen, laufende Einträge stoppen |
| **Projekte** | `/projekte` | Projekte mit Farbe, Kunde, Stundensatz und Stundenbudget; Budgetfortschritt, Monatsumsatz, Archivierung und Löschschutz für Projekte mit Zeiten |
| **Berichte** | `/berichte` | Auswertung nach Woche, Monat, Quartal oder Jahr; Pastell-Kennzahlen, interaktives Balkendiagramm, Projektaufteilung inkl. Umsatz, Abwesenheiten, Tagesübersicht (Stundenzettel), CSV-Export und Druck-/PDF-Ansicht |
| **Abwesenheiten** | `/abwesenheiten` | Urlaub, Krankheit, Feiertag, unbezahlt und Sonstiges; Jahresübersicht mit Urlaubsanspruch, Resturlaub, Krankheitstagen und Arbeitstagszählung |
| **Einstellungen** | `/einstellungen` | Profil, individueller Wochenplan (Mo–So), Urlaubsanspruch, Rundung, Hell/Dunkel/System, Backup exportieren/importieren, Beispieldaten laden, alle Daten löschen, PWA-Installation |
| **Mehr** | `/mehr` | Mobile Schaltzentrale zu Abwesenheiten, Berichten, Einstellungen, Design und Backup |

Weitere Eigenschaften:

- **Live & persistent:** Der laufende Timer bleibt beim Neuladen erhalten und wird in allen Tabs synchronisiert.
- **Responsive:** Desktop mit Seitenleiste, Tablet und Smartphone mit unterer Navigation und Bottom-Sheet-Dialogen.
- **Dark Mode:** Hell, Dunkel oder Systemeinstellung – für die komplette App inklusive Diagramme und Formulare.
- **Barrierefrei gedacht:** Fokusfallen in Dialogen, `aria`-Attribute, Tastaturbedienung (Esc schließt Dialoge), sichtbare Fokusringe, `prefers-reduced-motion`.
- **PWA:** Manifest, Icons, Service Worker und Offline-Cache werden beim Build erzeugt.
- **Beispieldaten:** Beim ersten Öffnen zeigt Stempel realistische Beispieldaten für den aktuellen Monat. Die erste echte Arbeitszeit (Timer starten oder Zeit nachtragen) entfernt die Beispieldaten automatisch und startet deine echte Zeiterfassung. Alternativ kannst du sie über das Banner oder die Einstellungen sofort löschen.

![Stempel – Berichte](docs/preview-reports.webp)

## Live-Deployment (GitHub + Vercel)

- **Live-App:** <https://stempelapp-two.vercel.app>
- **GitHub-Repository:** <https://github.com/Celina-ai-art/stempelapp>
- **Vercel-Projekt:** `stempelapp` (Team `celina23`) – verbunden mit dem Branch `main`. Jeder Push auf `main` startet automatisch ein neues Production-Deployment.
- **Framework-Preset:** Vite · **Build Command:** `npm run build` · **Output Directory:** `dist`
- **SPA-Routing, Cache- und Security-Header:** in [`vercel.json`](vercel.json)
- **Health-Endpunkt auf Vercel:** [`api/health.js`](api/health.js) → <https://stempelapp-two.vercel.app/api/health>
- **PWA:** Manifest, Icons, Service Worker und Offline-Cache werden beim Vercel-Build automatisch mit ausgeliefert. Die Seite ist per HTTPS erreichbar und damit direkt auf Android und iPhone installierbar.

Eigenes Vercel-Projekt anlegen (falls du das Repo forken und selbst deployen möchtest):

```bash
npm install -g vercel
vercel login
vercel link          # neues Projekt aus diesem Ordner erstellen
vercel --prod        # Production-Deployment
```

Oder das Repository in der Vercel-Oberfläche importieren – die Einstellungen aus `vercel.json` werden automatisch erkannt. Geheimnisse oder Umgebungsvariablen sind nicht nötig.

## Lokal entwickeln

Voraussetzungen: **Node.js 22.12 oder neuer** (empfohlen: Node 24/26) und **npm**.

```bash
cd stempelapp
npm install
npm run dev
```

- App im Entwicklungsmodus: <http://localhost:5190> (fester Port, damit er nicht mit anderen Vite-Projekten kollidiert)
- Der Dev-Server liefert nur das Frontend; die App braucht keine API.

Für einen lokalen Produktionslauf (dann ist auch der Service Worker aktiv):

```bash
npm run build
npm start
```

- App: <http://localhost:8790>
- Anderer Port: `PORT=9000 npm start`
- `npm start` liefert den gebauten Ordner `dist/` inklusive SPA-Fallback und `/api/health` aus – der kleine Express-Server in `server/` ist die lokale Alternative zum Vercel-Hosting.
- Alternativ: `npm run preview` (Vite-Preview auf Port 5190).

### PWA auf dem Handy installieren

Die PWA wird bei `npm run build` erzeugt (`dist/manifest.webmanifest`, `dist/sw.js`, Icons unter `public/icons/`). Für die Installation auf einem echten Handy muss die App über **HTTPS** erreichbar sein (Ausnahme: `localhost` auf dem Rechner). Die Live-App unter <https://stempelapp-two.vercel.app> erfüllt das bereits.

- **Android/Chrome:** Browser-Menü → „App installieren“ (oder die Schaltfläche in den Einstellungen, sobald Chrome die App als installierbar erkennt).
- **iPhone/Safari:** Teilen-Symbol → „Zum Home-Bildschirm“ → „Hinzufügen“.
- Nach dem ersten Laden funktionieren Oberfläche, Zeiterfassung, Projekte, Berichte und Einstellungen auch offline. Die Daten bleiben lokal auf dem Gerät.

Für einen schnellen Test im Netzwerk kann man den Produktionsserver hinter einem HTTPS-Tunnel starten (z. B. mit `cloudflared tunnel --url http://localhost:8790`) oder die App auf einem Static-Host mit HTTPS deployen.

## Arbeitsweise & Rechenlogik

Damit Zahlen nachvollziehbar bleiben, hier die Regeln im Detail:

### Stempeluhr

- **Arbeit starten** legt einen laufenden Arbeitseintrag an (mit dem in der Stempeluhr gewählten Projekt). Während der Arbeit kann das Projekt gewechselt werden.
- **Pause beginnen** beendet den laufenden Arbeitsblock und startet einen Pauseneintrag. Pausen zählen nicht zur Arbeitszeit.
- **Weiterarbeiten** beendet die Pause und startet einen neuen Arbeitsblock mit dem gewählten Projekt.
- **Ausstempeln** beendet den laufenden Eintrag – auch während einer Pause.
- Es kann immer nur ein Eintrag gleichzeitig laufen. Ein Eintrag gehört zu dem Tag, an dem er begonnen hat (ein Einsatz über Mitternacht wird also dem Starttag zugerechnet).

### Soll, Saldo und Abwesenheiten

- Das **Tagessoll** ergibt sich aus dem Wochenplan in den Einstellungen (Standard: Mo–Fr 8 Std., Sa/So 0 Std.).
- **Saldo = Arbeitszeit + anerkannte Abwesenheit − Soll.**
- **Urlaub, Krankheit und Feiertag** sind bezahlte Abwesenheiten: Das Tagessoll bleibt bestehen und wird als erfüllt angerechnet (`creditSeconds`). Wer an einem Urlaubstag trotzdem arbeitet, baut Plusstunden auf.
- **Unbezahlt und Sonstiges** setzen das Soll für den Tag aus (Soll = 0) und werden nicht angerechnet.
- **Aktuelle Zeiträume** (laufende Woche, laufender Monat, laufendes Quartal/Jahr) werden für Soll und Saldo nur **bis einschließlich heute** berechnet. Vergangene Zeiträume zählen vollständig.
- **Abwesenheitstage** werden als Arbeitstage laut Wochenplan gezählt (Tage mit mehr als 0 Soll-Stunden). Reine Wochenendzeiträume werden daher abgelehnt.
- Der **Urlaubsanspruch** gilt pro Kalenderjahr. Die Urlaubsübersicht zeigt verplanten und verbleibenden Urlaub; eine Überschreitung wird als „überzogen“ markiert.
- **Rundung (optional):** Abgeschlossene Arbeitsblöcke werden auf 5, 10 oder 15 Minuten gerundet. Pausen und laufende Einträge bleiben sekundengenau. Standard ist „Keine“.
- **Projektumsatz** = gerundete Projektstunden × Stundensatz. Nur Projekte mit hinterlegtem Stundensatz fließen in den Umsatz ein.

### Einträge, Projekte und Daten

- **Manuelles Nachtragen:** Arbeitszeit oder Pause mit Datum, Beginn, Ende, Projekt und Notiz. Endet die Uhrzeit vor dem Beginn, wird der Eintrag automatisch als „endet am Folgetag“ interpretiert. Einträge in der Zukunft, mit identischem Beginn/Ende, länger als 24 Stunden oder mit Überschneidung zu anderen Einträgen werden abgelehnt.
- **Bearbeiten:** Bei abgeschlossenen Einträgen lassen sich Art, Datum, Zeiten, Projekt und Notiz ändern; laufende Einträge können in Beginn, Projekt und Notiz angepasst werden. Der laufende Eintrag bleibt dabei aktiv.
- **Löschen:** Einzelne Einträge werden nach Bestätigung dauerhaft entfernt – auch ein laufender Eintrag.
- **Projekte archivieren:** Archivierte Projekte verschwinden aus der Auswahl für neue Stempelvorgänge, ihre Zeiten und Auswertungen bleiben aber erhalten. Ein laufendes Projekt kann nicht archiviert werden. Löschen ist nur möglich, solange keine Zeiten auf das Projekt verweisen.
- **Import/Export:** Backups enthalten Einstellungen, Projekte, Einträge und Abwesenheiten als JSON. Beim Import werden Struktur, Typen, Datumsangaben und projektbezogene Verweise geprüft und normalisiert; ungültige Dateien werden mit einer verständlichen Meldung abgelehnt.

## Datenhaltung & Datenschutz

- Alle erfassten Daten liegen ausschließlich im **`localStorage`** dieses Browsers unter dem Schlüssel `stempelapp.state.v1`.
- Es gibt **kein Konto, keine Serverdatenbank und kein Tracking**. Vercel liefert nur die statischen Dateien und den zustandslosen Health-Endpunkt `/api/health` aus; die lokale Express-Variante tut dasselbe. Deine Zeiten, Projekte und Abwesenheiten werden niemals an Vercel oder GitHub übertragen.
- Daten werden **nicht** zwischen Geräten oder Browsern synchronisiert. Für Umzüge oder Backups dient der JSON-Export in den Einstellungen.
- Wie bei jedem Webhosting fallen beim Aufruf der Seite technische Zugriffsdaten (z. B. IP-Adresse, Zeitpunkt, User-Agent) in den Server-Logs von Vercel an. Die App selbst setzt keine Cookies und kein Analytics.
- Geöffnete Tabs synchronisieren sich untereinander über das `storage`-Event.
- **Alle Daten löschen** entfernt Zeiten, Projekte und Abwesenheiten, behält aber Profil, Wochenplan und Design. Ein laufender Eintrag wird dabei beendet.
- **Hinweis:** Browserdaten können durch den Nutzer oder Browser-Einstellungen gelöscht werden. Regelmäßige Backups werden empfohlen.

## Technik & Projektstruktur

- **Vite 8**, **React 19**, **TypeScript 7** (strict)
- **React Router 7** für die Seiten
- **date-fns** (deutsche Lokalisierung) für Datum und Kalenderlogik
- **lucide-react** für Icons
- **@fontsource-variable/fraunces** (Display-Serif) und **@fontsource-variable/manrope** (UI-Schrift) – lokal gebündelt, keine externen Font-Aufrufe
- **vite-plugin-pwa** (Workbox) für Manifest, Icons und Offline-Cache
- **Express 5** als schlanker Produktionsserver
- **Vitest** für Unit-Tests, **playwright-core** für die optionalen Browser-Flows

```
stempelapp/
├── api/
│   └── health.js              # Vercel-Serverless-Funktion für /api/health
├── docs/                      # Vorschaubilder für dieses README
├── public/
│   ├── favicon.svg
│   └── icons/                 # PWA-Icons (192, 512, maskable, Apple Touch)
├── scripts/
│   ├── generate-icons.mjs     # erzeugt die PWA-Icons aus dem Marken-SVG
│   ├── qa.mjs                 # Desktop-Screenshots aller Seiten
│   ├── qa-mobile.mjs          # Mobile-Screenshots
│   └── qa-flows.mjs           # Ende-zu-Ende-Prüfung der Kernfunktionen
├── server/
│   └── index.mjs              # Express: statische Auslieferung, SPA-Fallback, /api/health
├── src/
│   ├── components/            # AppShell, Sidebar, Mobile-Navigation, Dialoge, Charts, Banner …
│   ├── context/
│   │   ├── AppContext.tsx     # zentraler Zustand, Validierung, Persistenz, Aktionen
│   │   └── ToastContext.tsx   # Hinweise
│   ├── hooks/                 # useNow, useInstallPrompt
│   ├── lib/
│   │   ├── time.ts            # Tag/Woche/Monat/Quartal/Jahr, Saldo, Buckets, Projektauswertung
│   │   ├── validation.ts      # Eintrags-, Projekt- und Abwesenheitsvalidierung
│   │   ├── backup.ts          # JSON-Backup prüfen/normalisieren
│   │   ├── csv.ts             # CSV-Stundenzettel
│   │   ├── seed.ts            # Beispieldaten & Standardzustand
│   │   ├── format.ts          # deutsche Formatierung (Dauer, Währung, Datum)
│   │   ├── palette.ts         # Projektfarben
│   │   ├── catalog.ts         # Abwesenheitsarten & Regeln
│   │   └── theme.ts           # Design-Auflösung
│   ├── screens/               # Home, Times, Projects, Reports, Absences, Settings, More, NotFound
│   ├── styles/                # tokens.css, base.css, layout.css, components.css, pages.css
│   ├── test/                  # Unit-Tests für Rechenlogik, Validierung, CSV, Backup, Seed
│   ├── App.tsx
│   ├── main.tsx
│   └── types.ts
├── index.html
├── package.json
├── tsconfig.json
├── vercel.json                # Vercel-Build, SPA-Rewrites, Cache- & Security-Header
├── vite.config.ts
├── vitest.config.ts
└── README.md
```

### Datenmodell (Kurzfassung)

```ts
interface TimeEntry {
  id: string;
  type: 'work' | 'break';
  start: string;        // ISO-Zeitstempel
  end: string | null;   // null = läuft gerade
  projectId: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

interface Project {
  id: string;
  name: string;
  client: string;
  color: 'coral' | 'sage' | 'sun' | 'sky' | 'lilac' | 'rose' | 'teal' | 'slate';
  hourlyRate: number | null;
  budgetHours: number | null;
  archived: boolean;
  createdAt: string;
}

interface Absence {
  id: string;
  type: 'urlaub' | 'krank' | 'feiertag' | 'unbezahlt' | 'sonstiges';
  startDate: string;    // YYYY-MM-DD
  endDate: string;      // YYYY-MM-DD
  note: string;
  createdAt: string;
  updatedAt: string;
}
```

## Tests & Qualitätssicherung

```bash
npm run typecheck   # TypeScript strict
npm test            # 36 Unit-Tests (Vitest)
npm run build       # Typprüfung + Produktionsbuild inkl. PWA
```

Die Unit-Tests prüfen unter anderem:

- Rundung und Dauerberechnung (inkl. laufender Einträge),
- Tages- und Zeitraumkennzahlen inkl. Urlaubs-/Krankheitsanrechnung und Kürzung bis heute,
- Perioden- und Bucket-Bildung für Woche, Monat, Quartal und Jahr,
- Projektzeiten, Umsatz und Aufteilung inklusive „Ohne Projekt“,
- Überschneidungs-, Zukunfts-, 24-Stunden- und Wochenendvalidierung,
- CSV-Export mit Escaping, BOM und Rundung,
- Backup-Import (gültig, ungültig, Normalisierung, mehrere laufende Einträge),
- Beispieldaten (deterministisch, keine Zukunfts- oder Wochenend-Einträge, stimmiger Monatssaldo).

### Optionale Browser-Flows

Zusätzlich gibt es eine Ende-zu-Ende-Prüfung mit echtem Chrome. Sie benötigt den laufenden Produktionsserver:

```bash
# Terminal 1
npm run build && npm start

# Terminal 2 (Google Chrome unter macOS; anderer Pfad via CHROME_PATH)
npm run qa:flows
```

Die Flows prüfen: Stempeluhr (Einstempeln → Pause → Weiterarbeiten → Ausstempeln), manuelles Nachtragen inkl. Überschneidung/Bearbeiten/Löschen/Pause, Projekte (anlegen, validieren, bearbeiten, archivieren, löschen), Abwesenheiten, Berichte (Zeitraumwechsel, Chart-Interaktion, CSV-Download, Druckansicht), Einstellungen (Profil, Wochenplan, Rundung, Theme, Backup-Export/-Import, ungültiges Backup, Beispieldaten, Daten löschen), 404-Seite sowie mobile Navigation, Viewport-Überlauf und Bottom-Sheet-Dialoge. Screenshots landen im ignorierten Ordner `screenshots/`.

`npm run qa:shots` und `npm run qa:mobile` erzeugen Screenshots aller Seiten (Desktop bzw. Mobilansicht).

## Bewusste Entscheidungen & Grenzen

- **Local-first statt Benutzerkonten:** Die App wird über Vercel ausgeliefert, speichert deine Zeiten aber nur im Browser. Mehrgeräte-Synchronisation, Teamverwaltung oder Login sind daher nicht enthalten.
- **Beispieldaten:** Sie werden für den aktuellen Monat (plus laufende Woche) relativ zum heutigen Tag erzeugt und enthalten keine laufenden Einträge.
- **Feiertage:** Gesetzliche Feiertage werden nicht automatisch nach Bundesland erkannt; du trägst sie bei Bedarf als Abwesenheit vom Typ „Feiertag“ ein.
- **Über Mitternacht:** Einträge werden dem Starttag zugeordnet; die Tagesübersicht zeigt sie dort vollständig an.
- **Keine Datenbank:** Weder der Express-Server noch die Vercel-Deployment speichern Nutzerdaten; alles liegt im Browser.
- **Sprache:** Die Oberfläche ist durchgehend deutsch (de-DE, EUR, deutsches Datums- und Zahlenformat).

Viel Freude beim Stempeln!
