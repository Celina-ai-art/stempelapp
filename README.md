# Stempel Studio – Zeiterfassung für Designagenturen

**Live:** [stempelapp-two.vercel.app](https://stempelapp-two.vercel.app) · **Quellcode:** [github.com/Celina-ai-art/stempelapp](https://github.com/Celina-ai-art/stempelapp)

**Stempel Studio** ist die Team-App für Designagenturen, Kreativstudios und Freelancer: ein- und ausstempeln, Pausen erfassen, eigene Projekte als Kategorie mit kurzer Notiz anlegen, Berichte auswerten, Urlaub einreichen und genehmigen lassen – und sich mit Kolleg:innen und der Studioleitung **wie in einem privaten Messenger** unterhalten. Die App läuft live auf **Vercel**, der Quellcode liegt auf **GitHub**. Angemeldete Konten synchronisieren ihre Arbeitszeiten und Kategorien geräteübergreifend mit dem Konto; im Gast-Modus ohne Anmeldung bleiben Zeiten und Projekte lokal im Browser. Teamkonten, Urlaubsanträge und private Nachrichten werden serverseitig gespeichert. Als **PWA** lässt sich Stempel auf dem Smartphone installieren – auf dem **iPhone/iPad über Safari** und auf **Android über Chrome** – und läuft dann im Vollbild mit eigenem Icon wie eine native App.

Das Erscheinungsbild ist wie ein Studio-Produkt gestaltet: Graphit-Papier mit feinem Raster, Kobaltblau als Leitfarbe, Limette für Aktionen und Koralle für Akzente, große editoriale Typografie (Bricolage Grotesque plus Instrument Serif Italic), gebogene Bento-Kacheln mit kräftigen Farben und ein dunkles Tinten-Seitenmenü. Der Dark Mode ist kein Anhängsel, sondern eigenständig durchgestaltet – inklusive PWA-Icons und Genehmigungsseite.

> Die Bilder in diesem README zeigen eine Beispielbefüllung zur Illustration. Die App selbst startet **ohne Beispieldaten und ohne Minusstunden** – nur mit den fünf Standard-Kategorien **Azubispot, PowerPoint, Schulen, Vertrieb und Studenten**, die du umbenennen, archivieren, löschen oder durch eigene ergänzen kannst.

![Stempel – Startseite](docs/preview-home.webp)

## Funktionen im Überblick

| Bereich | Route | Was dich erwartet |
| --- | --- | --- |
| **Heute** | `/` | Stempeluhr mit Live-Timer, Tagesfortschritt, Tageskennzahlen, Wochenbalken mit Soll-Linien, Projektverteilung, letzte Einträge (direkt bearbeitbar), nächste Abwesenheit bzw. offener Urlaubsantrag („In Bearbeitung“) und – je nach Mitarbeiter-Typ – Hinweise zu Arbeitszeit und Pausen |
| **Zeiten** | `/zeiten` | Alle Einträge nach Tagen gruppiert, Suche, Projekt- und Zeitraumfilter, Kennzahlen, manuelles Nachtragen von **Arbeitszeit & Pause in einer Maske** (mit Schnellwahl und Netto-Vorschau), Bearbeiten, Löschen, laufende Einträge stoppen |
| **Kalender** | `/kalender` | Unbegrenzt navigierbarer Monatskalender (Pfeile, „Heute“, Monatsauswahl) mit allen **Urlaubs- und Krankheitstagen**, weiteren Abwesenheiten, offenen Urlaubsanträgen („In Bearbeitung“), laufender Stempeluhr und gearbeiteten Stunden pro Tag. Tippen auf einen Tag zeigt die Tagesdetails: Abwesenheiten bearbeiten, laufende Stempeluhr mit Live-Zeit, Tages-Arbeitszeit und Pausen, aufklappbare Arbeitsblöcke mit den zugehörigen Pausen sowie **Krank eintragen** und **Urlaub eintragen** für genau diesen Tag; darüber die Jahresübersicht (Urlaub, Krankheit, weitere Abwesenheiten) |
| **Projekte** | `/projekte` | Nur für die Studioleitung (und den lokalen Gast-Modus): Projekte nur mit **Kategorie**, **Notiz (was machst du?)** und Farbe – keine Stundenangabe, keine Preise, kein Budget; ab Start die Kategorien **Azubispot, PowerPoint, Schulen, Vertrieb, Studenten**; Monats-/Gesamtstunden, Einträge, Archivierung und Löschschutz für Projekte mit Zeiten. **Azubispot-Regel:** Jeder Arbeitszeit-Eintrag mit der Kategorie Azubispot zählt automatisch **12:00 Std.** – unabhängig von der gestempelten Dauer. Angemeldete Mitarbeiter:innen sehen die Kategorien bei der Zeiterfassung, aber keine Projektverwaltung |
| **Berichte** | `/berichte` | Auswertung nach Woche, Monat, Quartal oder Jahr; Pastell-Kennzahlen, interaktives Balkendiagramm, Projektaufteilung mit Notiz, Abwesenheiten, Tagesübersicht (Stundenzettel), CSV-Export (Kategorie & Notiz) und Druck-/PDF-Ansicht |
| **Abwesenheiten** | `/abwesenheiten` | Urlaubsanträge mit Eingangsbestätigung, Genehmigungsseite, E-Mail- und In-App-Benachrichtigungen; offene Anträge erscheinen als **„In Bearbeitung“**, bis die Studioleitung genehmigt oder ablehnt (bei angemeldeten Mitarbeiter:innen ausschließlich über den Kasten **„Offene Urlaubsanträge“** in der App – kein Selbst-Genehmigen, auch nicht durch die Studioleitung beim eigenen Antrag); zusätzlich Krankheit, Feiertag, unbezahlt und Sonstiges; Jahresübersicht mit dem von der Studioleitung gepflegten Urlaubsanspruch. Schnellaktionen aus „Mein Bereich“ öffnen die Maske direkt passend vorausgewählt (`?neu=urlaub` bzw. `?neu=krank`) |
| **Mein Bereich** | `/mein-bereich` | Persönliche Seite für jede:n Mitarbeiter:in und die Studioleitung: Profilkarte mit **Mitarbeiter-Typ**, **persönliche Urlaubsübersicht** (Gesamt, Genommen, Geplant, Noch offen, dazu offene Anträge „In Bearbeitung“), Schnellaktionen **Urlaub anfragen** / **Krank melden**, **Kurznotiz** an Kolleg:innen, **Meine Statistik**, **Protokoll** der eigenen Aktionen, letzte Chats, Kolleg:innenliste, Passwort ändern, Abmelden. Die Studioleitung sieht zusätzlich den Kasten **„Offene Urlaubsanträge“** mit Genehmigen/Ablehnen |
| **Nachrichten** | `/nachrichten` | Privater 1:1-Messenger mit Chatliste, Suche, Blasen, Tages-Trennern, Ungelesen-Zählern, Lesebestätigungen („Gesendet“ / „Gelesen“), Live-Aktualisierung und mobiler Listen-/Chat-Ansicht |
| **Team** | `/team` | Nur für die Studioleitung: Mitarbeiter:innen anlegen und **alle mitarbeiterbezogenen Daten bearbeiten** – Name, E-Mail, Rolle, Kontostatus (aktiv/deaktiviert), Passwort zurücksetzen, **Mitarbeiter-Typ** (Student:in oder Vollzeit-Mitarbeiter:in), **Urlaubsanspruch pro Jahr** (0–365 Tage, halbe Tage) und **Soll-Stunden pro Wochentag** (0–24 Std./Tag, max. 60 Std./Woche) |
| **Ideen & Feedback** | `/feedback` | Angemeldete Personen teilen ihre Erfahrung mit Stempel und schicken der Studioleitung Ideen, Verbesserungsvorschläge oder Fehlerberichte. Die Studioleitung sieht alle Einsendungen, kann antworten und sie als „Umgesetzt“ markieren; Mitarbeiter:innen sehen nur ihre eigenen Einträge samt Antwort und Status |
| **Registrierung (nur Arbeitgeber:innen)** | `/registrieren` | Eigene Maske **ausschließlich für Arbeitgeber:innen**: Beim ersten Start wird das Konto der Arbeitgeber:in (Studioleitung) angelegt. Sobald ein Studio besteht, ist die öffentliche Registrierung geschlossen – dort steht nur noch der Hinweis zur Anmeldung (weitere Arbeitgeberkonten legt die Studioleitung im Team an) |
| **Login (gemeinsam)** | `/login` | Gemeinsame Anmeldung **für Arbeitnehmer:innen und Arbeitgeber:innen** mit E-Mail und Passwort. Nur im Erststart (solange noch kein Studio besteht) erscheint der Hinweis mit Link zur Arbeitgeber-Registrierung. Zeiterfassung bleibt auch ohne Anmeldung als Gast nutzbar |
| **Arbeitgeberbereich** | `/arbeitgeber` | **Nur für die Arbeitgeber:in (Rolle Studioleitung):** Urlaubsanträge aller Mitarbeiter:innen genehmigen oder ablehnen (Selbstgenehmigung bleibt ausgeschlossen), komplette **Antragshistorie**, **Zeitenkorrektur** für jedes Teammitglied (Einträge ergänzen, korrigieren oder löschen – mit **Pflicht-Grund**) und das **Änderungsprotokoll** aller Korrekturen und Urlaubsentscheidungen. Mitarbeiter:innen und Gäste sehen diesen Bereich nicht und werden bei direktem Aufruf abgelehnt |
| **Einstellungen** | `/einstellungen` | Nur für die Studioleitung (und den lokalen Gast-Modus): Profil, E-Mail-Adressen für Urlaubsbenachrichtigungen, **Mitarbeiter-Typ & Regeln**, individueller Wochenplan (Mo–So), Urlaubsanspruch, Rundung, Hell/Dunkel/System, Backup exportieren/importieren, alle Daten löschen, PWA-Installation mit iOS-/Android-Hinweis |
| **Mehr** | `/mehr` | Mobile Schaltzentrale zu Mein Bereich, Nachrichten, **Ideen & Feedback**, Team, Abwesenheiten, **Kalender**, Berichten, Einstellungen, Design, Backup und **App installieren** (iOS-/Android-Anleitung) – für Mitarbeiter:innen ohne Einstellungen, Team und Backup |

Weitere Eigenschaften:

- **Sauberer Start mit Standard-Kategorien:** Keine Demo-Daten, keine „Meine Arbeit“-Vorlage. Beim ersten Öffnen sind nur die fünf Kategorien **Azubispot, PowerPoint, Schulen, Vertrieb und Studenten** angelegt – ohne Zeiten, ohne Notizen, ohne Soll-Stunden. Eigene Projekte legst du direkt auf der Startseite oder unter „Projekte“ an.
- **Azubispot zählt 12 Stunden:** Jeder Arbeitszeit-Eintrag (auch ein laufender) mit der Kategorie **Azubispot** zählt automatisch **12:00 Std. Arbeitszeit** – egal, wie lange die Stempeluhr läuft, ob Pausen verknüpft sind oder welche Rundung eingestellt ist. Die Regel hängt an der Kategorie: Wird ein Projekt in „Azubispot“ umbenannt, gilt sie sofort für alle seine Einträge; heißt es anders, zählt wieder die tatsächliche Zeit. Groß-/Kleinschreibung, Leerzeichen und Bindestriche spielen keine Rolle („Azubi Spot“ genügt). Die App weist im Projekt-, Eintrags- und Stempeluhr-Dialog sowie in der Zeitenliste („12 Std. angerechnet“) darauf hin; Beginn und Ende bleiben als tatsächlich gestempelte Zeiten sichtbar.
- **Keine Minusstunden beim Start:** Soll und Saldo werden erst ab dem ersten erfassten Eintrag berechnet. Vorher und nach dem Zurücksetzen sind alle Werte `0:00` bzw. `+0:00 Std.`.
- **Live & persistent:** Der laufende Timer bleibt beim Neuladen erhalten und wird in allen Tabs synchronisiert.
- **Mobil optimiert:** Desktop mit Seitenleiste, Tablet und Smartphone mit unterer Navigation und Bottom-Sheet-Dialogen. Das Layout ist für Bildschirmbreiten ab 320 px optimiert (u. a. iPhone 390×844 und Android 360×800): kein horizontales Scrollen, Safe-Area-Abstände für Notch und Home-Indicator, Tooltips werden auf Touch-Geräten ausgeblendet.
- **Dark Mode:** Hell, Dunkel oder Systemeinstellung – für die komplette App inklusive Diagramme, Formulare und Genehmigungsseite.
- **Barrierefrei gedacht:** Fokusfallen in Dialogen, `aria`-Attribute, Tastaturbedienung (Esc schließt Dialoge), sichtbare Fokusringe, `prefers-reduced-motion`.
- **PWA für iOS & Android:** Manifest mit `id`, `display: standalone`, Icons (192, 512, maskable), Apple-Touch-Icon (180), iOS-Meta-Tags, Theme-Color für Hell und Dunkel, App-Shortcuts (Heute, Zeiten, Nachrichten, Mein Bereich), Service Worker und Offline-Cache werden beim Build erzeugt. Installationsanleitung je Plattform direkt in der App unter **Mehr → App installieren** und in den Einstellungen.

![Stempel – Abwesenheiten & Urlaubsanträge](docs/preview-absences.webp)

### Neue Regeln für Stempeln, Projekte, Feiertage & Team (1.10.x)

- **Stempeln ohne Projekt:** Wer auf *Arbeit starten* klickt, ohne ein Projekt/eine Kategorie ausgewählt zu haben, bekommt eine deutliche Hinweismeldung (Banner + Toast), und die Maske **Projekt anlegen** öffnet sich direkt. Sobald das Projekt angelegt ist (oder vorher ausgewählt wurde), startet die Arbeitszeit sofort auf diesem Projekt.
- **25-Minuten-Pausenhinweis:** Läuft eine Pause **25 Minuten**, erscheint app-weit eine Hinweiskarte „Zeit, wieder einzustempeln!“ (plus Toast). Ein Klick auf **„Wieder einstempeln“** beendet die Pause und setzt die Arbeit direkt auf dem letzten Projekt fort.
- **Projekt jederzeit wechseln:** Im laufenden Timer kann das Projekt über das Auswahlfeld oder den Projektplan gewechselt werden. Dabei wird der laufende Arbeitsblock zum Wechselzeitpunkt **beendet** und ein neuer Block auf dem gewählten Projekt **begonnen** – die zuvor gearbeitete Zeit bleibt korrekt dem vorherigen Projekt zugeordnet.
- **Projektplan nach Uhrzeit:** Direkt unter der Stempeluhr auf der Startseite lassen sich Tagesblöcke nach **Uhrzeit (Von–Bis)** mit Projekt und Notiz planen (mit Überschneidungsschutz und Direkt-Anlage neuer Projekte). *„Jetzt laut Plan“* und *„Als Nächstes geplant“* werden angezeigt, zur Startzeit gibt es einen Hinweis, und per Klick auf **Starten / Wechseln** wird sofort auf das geplante Projekt umgeschaltet.
- **DHBW-Kategorie mit 8 Stunden:** Die Kategorie **DHBW** rechnet wie Azubispot (12 Std.) pro Arbeitszeit-Eintrag automatisch eine feste Zeit gut – hier **8 Stunden pro Eintrag** (für Uni-Phasen von Studierenden, die typischerweise im 3-Monats-Rhythmus wechseln). Studierende-Konten (`Mitarbeiter-Typ: Student:in`) bekommen die Kategorie **DHBW** beim ersten Login automatisch angelegt; sie lässt sich auch überall manuell anlegen (Groß-/Kleinschreibung egal).
- **Genehmigter Urlaub = 8 Stunden pro Arbeitstag:** An Tagen mit Urlaubsabwesenheit (auch aus genehmigten Anträgen) werden **automatisch 8 Stunden pro Arbeitstag** als Urlaubsanrechnung gutgeschrieben – auch wenn an dem Tag nicht gestempelt wurde oder noch keine Einstempel-Zeit im Konto existiert. Tage ohne Tages-Soll (z. B. Sonntag) bekommen keine Gutschrift. Im Kalender steht an Urlaubstagen sichtbar *„8:00 Std. Urlaub angerechnet“*.
- **Feiertage automatisch mit 8 Stunden:** Eingetragene Feiertag-Abwesenheiten zählen ebenfalls **8 Stunden pro Arbeitstag**. Zusätzlich werden **gesetzliche Feiertage ohne manuellen Abwesenheits-Eintrag** automatisch mit **8 Stunden pro Arbeitstag** angerechnet – bundesweite Feiertage für alle Konten, Landesfeiertage für das gewählte Bundesland (einstellbar direkt im Kalender unter *„Feiertage für“* oder in den **Einstellungen → Bundesland für Feiertagsanrechnung**). An Wochenenden (0 Std. Tages-Soll) werden keine Stunden gutgeschrieben.
- **Löschen von Stundeneinträgen nur durch die Leitung:** Angemeldete Mitarbeiter:innen sehen keine Löschen-Buttons für Zeit- und Pauseneinträge mehr und können sie auch über den Sync nicht entfernen (der Server lehnt das Entfernen vorhandener Eintrags-IDs durch Nicht-Leitung mit **403** ab). Die Studioleitung kann Einträge direkt unter **Zeiten** und für alle Mitarbeiter:innen im **Arbeitgeberbereich → Zeiten** korrigieren/löschen.
- **Mitarbeiter:innen löschen im Team:** Unter **Team** gibt es neben *Bearbeiten* jetzt auch **Löschen** (sowohl in der Zeile als auch im Bearbeiten-Dialog). Das Löschen entfernt das Konto dauerhaft, beendet sofort alle Sitzungen und nimmt die Person aus Team, Verzeichnis und Arbeitgeberbereich. Auf Wunsch (Standard an) werden auch die serverseitig synchronisierten Arbeitszeiten gelöscht. Jeder Löschvorgang wird im **Änderungsprotokoll** des Arbeitgeberbereichs dokumentiert. Schutzregeln: Das eigene Konto kann nicht gelöscht werden, und mindestens eine aktive Studioleitung muss bestehen bleiben. Alternativ bleibt **Deaktivieren** weiterhin möglich.
- **Kalender mit allen gesetzlichen Feiertagen je Bundesland:** Im Kalender werden alle gesetzlichen Feiertage Deutschlands berechnet – die **9 bundesweiten** plus alle Landes- und Regionalfeiertage (Heilige Drei Könige, Frauentag BE/MV, Fronleichnam inkl. regionalen Regeln SN/TH, Augsburger Friedensfest, Mariä Himmelfahrt SL sowie regional BY, Weltkindertag TH am 20.09., Reformationstag in 9 Ländern, Allerheiligen, Buß- und Bettag SN, Ostersonntag/Pfingstsonntag als Sonntags-Feiertage BB/HE sowie einmalige Berliner Termine 2020/2025/2028). Jedes Bundesland ist im Kalenderraster per Kürzel beschriftet und in **Tagesdetails** und der neuen **Jahres-Feiertagsliste** mit vollem Bundesland-Namen ausgewiesen. Ein Dropdown **„Feiertage für“** filtert optional auf ein Bundesland (Standard: *Alle Bundesländer*).


### E-Mail-Versand für Urlaub & neue Nachrichten

Stempel versendet echte E-Mails über dein eigenes Mailpostfach (SMTP) oder über Resend. Die Konfiguration erfolgt direkt in der App unter **Einstellungen → E-Mail-Versand mit eigenem Postfach** (nur für die Arbeitgeber:in / Studioleitung sichtbar):

- **Unterstützte Anbieter:** **IONOS** (`smtp.ionos.de`, Port 465 SSL fest hinterlegt), **Gmail / Google Workspace** (`smtp.gmail.com:465`, App-Passwort nötig), **iCloud Mail** (`smtp.mail.me.com:587`, App-spezifisches Passwort nötig) und **Eigener SMTP-Server** (beliebiger Anbieter mit Host, Port und SSL/TLS- oder STARTTLS-Auswahl).
- **Sicherheit:** Das eingegebene Postfach- oder App-Passwort wird **AES-256-GCM-verschlüsselt** (Schlüssel aus `AUTH_SECRET`) im privaten Speicher (`mail/config.json`) abgelegt und nie wieder an den Browser ausgeliefert. Leer gelassenes Passwortfeld beim erneuten Speichern behält das hinterlegte Passwort.
- **Versandte Benachrichtigungen (sobald aktiv):**
  1. **Urlaubsentscheidung:** Wird ein Urlaubsantrag genehmigt oder abgelehnt, erhält der Antragsteller automatisch eine E-Mail an seine **Konto-E-Mail-Adresse** (Fallback: im Antrag eingetragene Adresse) mit Zeitraum, Arbeitstagen und Entscheidung. Bei neuen Urlaubsanträgen gehen zusätzlich Eingangsbestätigung und Prüfungsanfrage an die hinterlegten Adressen raus.
  2. **Neue Chat-Nachrichten:** Schreibt jemand eine Nachricht (Mitarbeiter:in → Arbeitgeber:in, Arbeitgeber:in → Mitarbeiter:in oder Mitarbeiter:in → Mitarbeiter:in), erhält die Empfängerin / der Empfänger automatisch eine **Benachrichtigungs-E-Mail** mit Absendername, kurzer Vorschau und einem Button, der direkt den Chat öffnet (`/nachrichten?mit=<absender>`). Der Chat-Versand funktioniert auch weiter, wenn der E-Mail-Server gerade nicht erreichbar ist.
- **Testversand & Diagnose:** Nach dem Speichern kannst du mit **„Test senden“** eine Test-Mail an eine beliebige Adresse schicken. SMTP-Fehler (z. B. falsches App-Passwort) werden in verständlicher deutscher Meldung angezeigt. Alternativ lassen sich `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` oder `RESEND_API_KEY` + `MAIL_FROM` als Vercel-Umgebungsvariablen hinterlegen.

## Team, Mein Bereich & privater Messenger

Die App kennt zwei Rollen: **Studioleitung (Chef:in)** und **Mitarbeiter:in**. Jede Person hat einen eigenen Zugang, eine eigene Seite („Mein Bereich“) und ein eigenes Postfach. Zusätzlich gibt es pro Konto einen **Mitarbeiter-Typ** (Student:in oder Vollzeit-Mitarbeiter:in), einen **Urlaubsanspruch** und einen **Wochenplan mit Soll-Stunden**, die die Studioleitung im Team festlegt. Alle kontobezogenen Angaben werden serverseitig gespeichert und beim Anmelden bzw. beim Zurückkehren in die App auf jedem Gerät übernommen.

**Rollenrechte:** Angemeldete Mitarbeiter:innen stempeln und erfassen ihre Arbeitszeit, tragen Zeiten nach, beantragen Urlaub, melden sich krank, sehen ihre eigenen **Berichte**, schreiben private Nachrichten, nutzen „Mein Bereich“ und teilen unter **Ideen & Feedback**. **Projekte, Einstellungen und Team** sind für sie weder sichtbar noch erreichbar (auch nicht über die direkte Adresse); Backup/Import und das Löschen aller Daten bleiben der Studioleitung vorbehalten. Ohne Anmeldung bleibt der bisherige lokale Funktionsumfang als Gast-Modus erhalten.

![Stempel – Privater Messenger](docs/preview-messages.webp)

### Registrierung nur für Arbeitgeber:innen & gemeinsame Anmeldung

- **Eigene Registrierungsmaske nur für Arbeitgeber:innen (`/registrieren`):** Diese Maske legt ausschließlich ein Konto mit der Rolle **Arbeitgeber:in** (in der Rollenlogik `chef`, bezeichnet als Studioleitung) an. Sie ist **nur beim allerersten Start** möglich, solange noch kein Studio existiert (`setupRequired`). Auf der Login-Seite wird sie nur in diesem Erststart-Zustand verlinkt („Registrierung für Arbeitgeber:innen“).
- **Sobald ein Studio besteht, ist die Registrierung geschlossen:** Der Aufruf von `/registrieren` zeigt dann kein Formular mehr, sondern den Hinweis **„Euer Studio ist bereits eingerichtet“** mit Link zur Anmeldung. Auch technisch lässt der Server `action: register` / `setup` nur zu, wenn noch kein Konto existiert. Weitere Arbeitgeber- oder Mitarbeiterkonten legt die Studioleitung unter **Team** an (Rolle wählbar).
- **Gemeinsame Anmeldemaske (`/login`):** Arbeitnehmer:innen und Arbeitgeber:innen melden sich über dieselbe Maske mit E-Mail und Passwort an. Im Erststart verweist `/login` auf die Arbeitgeber-Registrierung; danach zeigt sie nur noch das Anmeldeformular.
- **Mitarbeiter-Zugänge:** Die Studioleitung legt unter **Team** die Zugänge an. Startpasswörter können per Klick generiert und kopiert werden. Angemeldete Mitarbeiter:innen landen in **Mein Bereich** und sehen weder den Link „Arbeitgeber“ noch die Adresse `/arbeitgeber` (dort erscheint „Nur für die Arbeitgeber:in“; alle Arbeitgeber-APIs verlangen serverseitig `chef`).
- Ohne Anmeldung bleibt die lokale Zeiterfassung als Gast-Modus weiterhin nutzbar; Team-, Arbeitgeber- und Nachrichtenfunktionen führen zur Anmeldung.
- **Sicherheit:** Passwörter werden mit `scrypt` und individuellem Salt gehasht und nie im Klartext gespeichert. Die Sitzung liegt in einem signierten, `HttpOnly`-Cookie (`SameSite=Lax`, `Secure` auf Vercel, 30 Tage). Passwortänderung, Passwort-Reset oder Deaktivierung erhöhen die Session-Version und melden andere Sitzungen ab. Fehlgeschlagene Login-Versuche werden pro Adresse/IP begrenzt.

### Arbeitgeberbereich (`/arbeitgeber`) – Genehmigen, Korrigieren, Protokollieren

Der Arbeitgeberbereich ist ausschließlich für die Rolle **Arbeitgeber:in (`chef`)** bestimmt – sichtbar in der Seitenleiste („Organisieren → Arbeitgeber“), auf Mobilgeräten unter **Mehr** und über `/arbeitgeber`:

1. **Urlaub (Genehmigungen & Historie):**
   - Alle **offenen Urlaubsanträge** der Mitarbeiter:innen liegen hier im Posteingang und können mit einem Klick **genehmigt** oder mit optionaler Begründung **abgelehnt** werden. Neue Anträge erzeugen eine Benachrichtigung an die Arbeitgeber:in (Glocke, Badge, Auto-Popup).
   - **Antragshistorie:** Alle Anträge des Teams (offen, genehmigt, abgelehnt, zurückgezogen) mit Zeitraum, Arbeitstagen, Entscheider:in und Zeitpunkt.
   - **Kein Selbst-Genehmigen:** Der Schutz bleibt unverändert – niemand kann den eigenen Antrag freigeben, auch die Arbeitgeber:in nicht.
2. **Zeiten (falsch gestempelte Zeiten anpassen):**
   - Links erscheint die Teamliste mit der Anzahl erfasster Einträge und offenen Urlaubsanträgen; rechts stehen die **Arbeitszeiten und Pausen** der ausgewählten Person nach Tagen sortiert.
   - **Eintrag ergänzen**, **Bearbeiten** oder **Löschen** (beim Löschen eines Arbeitsblocks werden verknüpfte Pausen mitentfernt und im Protokoll vermerkt).
   - **Pflicht-Grund (3–280 Zeichen):** Jede Änderung braucht eine Begründung – ohne Grund speichert der Server nicht. Überschneidungen mit anderen Einträgen (außer verknüpften Pausen im selben Block) werden verhindert.
   - **Korrektur anderer Arbeitgeberkonten / eigene Zeiten:** Eigene Zeiten bearbeitest du direkt unter „Zeiten“; fremde Arbeitgeberkonten dürfen im Arbeitgeberbereich nicht über diese Funktion geändert werden.
   - **Benachrichtigung & Synchronisation:** Die betroffene Mitarbeiter:in erhält sofort eine App-Benachrichtigung (`time-corrected`, „Arbeitszeit angepasst“ mit Grund) und bekommt den korrigierten Zeitenstand automatisch auf ihr Gerät synchronisiert.
3. **Protokoll (alles wird dokumentiert):**
   - Jede **Urlaubsentscheidung** und jede **Zeitenkorrektur** (ergänzt, geändert, gelöscht) wird als Eintrag im Änderungsprotokoll gespeichert – mit Person, ausführender Person, Zeitpunkt, Vorher/Nachher und Grund.
   - Filterbar nach **Mitarbeiter:in** und **Art** (Zeitenkorrekturen / Urlaubsentscheidungen). Das Protokoll ist nur für die Arbeitgeber:in lesbar.

### Zeiterfassung geräteübergreifend synchronisiert

- Für jedes **angemeldete Konto** wird der Zeitenstand (`entries` und `projects`) serverseitig unter `timesheets/<userId>.json` gespeichert und beim Login, beim Zurückkehren in den Tab, regelmäßig (alle 30 Sekunden) und nach jeder Änderung (kurze Verzögerung) abgeglichen (`GET`/`PUT /api/timesheet`).
- **Konfliktschutz:** Jeder Stand hat eine `revision`; Schreibzugriffe müssen die zuletzt gesehene `baseRevision` mitschicken, sonst antwortet der Server mit **409**. So überschreibt der Client eine Korrektur der Arbeitgeber:in niemals mit einem alten lokalen Stand – stattdessen wird der aktuelle Stand übernommen und ein Hinweis angezeigt.
- **Migration & Trennung:** Bestehende lokale Zeiten im Gast-Modus werden beim ersten Login in das Konto übernommen (und der Gast-Stand zurückgesetzt); die lokale Browser-Ablage ist pro Konto getrennt (`stempelapp.state.v2.user.<userId>`), damit sich Daten verschiedener Konten auf einem Gerät nicht vermischen.

### Mein Bereich – die eigene Seite

Jede angemeldete Person – egal ob Mitarbeiter:in oder Studioleitung – hat unter `/mein-bereich` ihre persönliche Seite:

- Profilkarte mit Avatar, Name, Rolle, E-Mail, **Mitarbeiter-Typ** (z. B. „Student:in“), „Dabei seit“ und Abmelden.
- Bento-Kacheln: **Heute** und **Diese Woche** (aus der lokalen Zeiterfassung), **Offene Anträge** (Urlaubsanträge) und **Nachrichten** (ungelesen).
- **Persönliche Urlaubsübersicht:** Gesamtanspruch, **Genommen**, **Geplant** (reserviert aus offenen Anträgen) und **Noch offen** mit Fortschrittsbalken – dieselbe Berechnung wie im Abwesenheitsbereich. Offene Anträge erscheinen zusätzlich als **„In Bearbeitung“** mit Zeitraum und Hinweis, dass sie erst nach der Freigabe angerechnet werden. Nur die Person selbst sieht ihr Urlaubskonto.
- **Mitarbeiter-Typ & Regeln:** Karte mit dem eigenen Typ, den wichtigsten Vorgaben (z. B. 40-Std.-Woche, Pausen, Urlaubstage) und Hinweisen, falls Wochenplan oder gestempelte Wochenstunden davon abweichen.
- **Schnellaktionen:** „Urlaub anfragen“ öffnet direkt die Urlaubsmaske unter `/abwesenheiten?neu=urlaub`, „Krank melden“ die Abwesenheitsmaske mit vorausgewählter Krankmeldung unter `/abwesenheiten?neu=krank`. Nach dem Öffnen wird der Parameter aus der Adresse entfernt.
- **Kurznotiz an Kolleg:innen:** Empfänger:in aus dem Team auswählen, kurz schreiben, **Enter sendet** (Shift + Enter für eine neue Zeile). Die Notiz wird als normale private 1:1-Nachricht über `/api/messages` verschickt – mit denselben Privatsphäre-Regeln wie im Messenger (keine Gruppen, keine Anhänge, für die Studioleitung nicht mitlesbar). Zuletzt gesendete Notizen erscheinen mit Link in den Chat.
- **Meine Statistik:** Arbeitsstunden (bis heute), Sollzeit laut Wochenplan, Saldo, Top-Projekt, genommene Urlaubstage und Krankheitstage des laufenden Jahres.
- **Protokoll:** die letzten eigenen Aktionen auf einen Blick (zuletzt gesendete Nachrichten, Projektanlage, erfasste oder bearbeitete Arbeitszeit/Pausen, Abwesenheiten, Urlaubsanträge inkl. Statuswechsel). Über **Alle ansehen** öffnet sich das vollständige Protokoll (bis zu 80 Einträge, neueste zuerst). Es wird aus den vorhandenen lokalen Daten und den letzten gesendeten Nachrichten abgeleitet – kein zusätzliches Tracking.
- **Letzte Nachrichten** mit Direktlink in den Chat sowie **Deine Kolleg:innen** (ohne die eigene Person) mit Ein-Klick-Kontaktaufnahme.
- **Passwort ändern** (aktuelle Prüfung, mindestens 8 Zeichen) und Abmelden.
- Die Studioleitung sieht zusätzlich den Link zur Teamverwaltung. Mitarbeiter:innen haben keinen Zugriff auf `/team`, `/projekte` oder `/einstellungen` – dort erscheint ein freundlicher Hinweis mit weiterführenden Links.

### Privater Messenger

Der Nachrichtenbereich ist wie ein privater Messenger aufgebaut:

- **Chatliste links:** alle aktiven Kolleg:innen und die Studioleitung, sortiert nach letzten Nachrichten, mit Avatar, Rollen-Label, Vorschau, Zeit und Ungelesen-Zähler; Suchfeld inklusive.
- **Chat rechts:** Kopf mit Gegenüber, Rolle und **Privat**-Kennzeichnung, Nachrichtenblasen (eigene in Kobalt, Gegenüber in Hell), Tages-Trenner („Heute“, „Gestern“, Datum), Uhrzeit und Lesestatus **Gesendet** (ein Haken) bzw. **Gelesen** (zwei Haken in Limette).
- **Schreiben:** Enter sendet, Shift + Enter erzeugt eine neue Zeile. Nach dem Senden erscheint die Nachricht sofort; der Chat wird alle 4 Sekunden und beim Fokuswechsel aktualisiert.
- **Ungelesen:** Sidebar, mobile Navigation und „Mein Bereich“ zeigen die Zahl ungelesener Nachrichten; sobald ein Chat geöffnet wird, markiert der Server eingehende Nachrichten als gelesen.
- **Mobil:** Die Chatliste und der Verlauf wechseln einspaltig; ein Zurück-Pfeil führt aus dem Chat zurück zur Liste.
- **Privat heißt privat:** Jede Unterhaltung ist strikt 1:1 zwischen Absender:in und Empfänger:in. Die API liefert nur Konversationen, an denen die angemeldete Person beteiligt ist – **auch die Studioleitung kann Chats zwischen anderen Personen weder in der App noch über die API lesen**. Ein Admin-Sonderzugriff existiert nicht.
- **Grenzen:** Es gibt keine Gruppenchats, keine Dateianhänge und keine Ende-zu-Ende-Verschlüsselung. Nachrichten werden über HTTPS übertragen und im privaten Vercel-Blob-Store (`conversations/…`) gespeichert; der Zugriff ist durch die API auf die Beteiligten beschränkt.

![Stempel – Mein Bereich](docs/preview-mein-bereich.webp)

### Teamverwaltung (nur Studioleitung)

![Stempel – Teamverwaltung](docs/preview-team.webp)

- Konten anlegen (Name, E-Mail, Rolle, **Mitarbeiter-Typ**, Startpasswort), bearbeiten, deaktivieren/reaktivieren, Passwörter zurücksetzen und E-Mail-Adressen ändern.
- Schutzregeln: Die letzte aktive Studioleitung kann weder herabgestuft noch deaktiviert werden; die eigene Rolle und der eigene Kontostatus lassen sich nicht selbst ändern; das eigene Passwort wird über „Mein Bereich“ geändert.
- Deaktivierte Konten können sich nicht anmelden und keine Nachrichten mehr senden; bestehende Chats bleiben lesbar.
- Mitarbeiter:innen sehen die Team-Seite nicht („Nur für die Studioleitung“) und erhalten vom Server bei Verwaltungsaktionen `403`.

### Mitarbeiter-Typen & Regeln

Die Studioleitung legt für jedes Konto im Team den **Mitarbeiter-Typ** fest (Standard: Vollzeit). Der Typ wird serverseitig gespeichert und auf allen Geräten übernommen; ein Wechsel setzt den Wochenplan auf die Vorgabe (Mo–Fr 8 Std.) zurück.

**Urlaubsanspruch & Arbeitszeit pro Konto:** Im Team-Dialog „Bearbeiten“ stellt die Studioleitung für jede Person den **Urlaubsanspruch pro Jahr** (0–365 Tage, halbe Tage wie 27,5) und die **Soll-Stunden pro Wochentag** (Mo–So, je 0–24 Std., zusammen höchstens 60 Std./Woche) ein. Beide Werte liegen am Konto (`vacationDays`, `dailyHours`) und werden von der App bei der Anmeldung und beim Fokuswechsel geräteunabhängig übernommen – sie steuern Urlaubskonto, Urlaubsanträge, Kalender, Wochenplan, Soll und Saldo der Person. Für Vollzeit weist der Dialog auf den gesetzlichen Mindesturlaub von 20 Tagen hin; die Eingabe bleibt trotzdem möglich. In den Einstellungen angemeldeter Konten sind Urlaubsanspruch und Wochenplan deshalb schreibgeschützt und verweisen auf **Team → Bearbeiten**; im lokalen Gast-Modus bleiben sie frei editierbar. Die Team-Liste zeigt Anspruch und Wochenstunden jeder Person auf einen Blick.

| Mitarbeiter-Typ | Vorgaben |
| --- | --- |
| **Student:in** | 40-Std.-Woche als Wochenplan (Mo–Fr 8 Std.) |
| **Vollzeit-Mitarbeiter:in** | 40 Std./Woche, max. 8 Std./Tag (bis 10 Std. nur mit Ausgleich), Pause mind. 30 Min. ab mehr als 6 Std. und 45 Min. ab mehr als 9 Std., mind. 20 Urlaubstage bei 5-Tage-Woche |

Die Regeln sind **Soll-Werte und Hinweise – keine harte Sperre**. Abweichungen werden angezeigt: im Eintrags-Dialog beim Nachtragen, auf der Startseite (Tages- und Wochenhinweise), in den Einstellungen (Wochenplan/Urlaubsanspruch) und in „Mein Bereich“. Gespeichert werden darf immer. Für die Wochenhinweise zählt die tatsächlich gestempelte Arbeitszeit – die Azubispot-Gutschrift von 12 Std. wird dabei nicht als Arbeitszeit gewertet (sie bleibt als Gutschrift in Saldo und Berichten erhalten).

### Ideen & Feedback

Unter **Ideen & Feedback** (`/feedback`) können alle angemeldeten Personen ihre Erfahrung mit Stempel teilen und der Studioleitung Ideen, Verbesserungsvorschläge oder Fehler schildern:

- **Kategorien:** Idee, Verbesserung, Erfahrung, Fehler; optional ein kurzer Titel und ein Text mit bis zu 2.000 Zeichen.
- **Sichtbarkeit:** Mitarbeiter:innen sehen ausschließlich ihre eigenen Einträge – inklusive Antwort der Studioleitung und Status **Offen** oder **Umgesetzt**. Die Studioleitung sieht alle Einsendungen, kann filtern, direkt antworten, als umgesetzt markieren oder wieder öffnen und Einträge löschen.
- **Ablage:** Die Einträge liegen im privaten Vercel-Blob-Store unter `feedback/<id>.json`; die API prüft die Sitzung und gibt Einträge nur an die verfassende Person oder die Studioleitung zurück.
- Der Eintrag ist über die Seitenleiste, mobil unter **Mehr** und direkt unter `/feedback` erreichbar (Anmeldung erforderlich).
- Die API `/api/feedback` (`GET`, `POST`, `PATCH`, `DELETE`) liefert eigene bzw. alle Einsendungen, speichert neue Einträge und erlaubt das Beantworten, Markieren und Löschen.

## Kalender

Der Kalender unter `/kalender` (auch als eigener Tab in der mobilen Navigation) gibt den Überblick über **alle Urlaubstage, Krankheitstage und gearbeiteten Zeiten** – Monat für Monat und unbegrenzt in Vergangenheit und Zukunft:

- **Monatsnavigation:** Pfeile für den vorherigen/nächsten Monat, **Heute** springt zurück, die Monatsauswahl (`<input type="month">`) erlaubt jeden beliebigen Monat. Das Raster beginnt montags und zeigt sechs Wochen inklusive Randtagen.
- **Tagesmarkierungen:** farbige Balken für genehmigte/local erfasste Abwesenheiten (Urlaub grün, Krank koralle, Feiertag kobalt, Unbezahlt grau, Sonstiges flieder), gestrichelter Balken für offene Urlaubsanträge (**„In Bearbeitung“**), ein pulsierender Punkt für eine laufende Stempeluhr und die gearbeiteten Stunden des Tages (inkl. Azubispot-Gutschrift).
- **Jahresübersicht:** Urlaub (genommen, in Bearbeitung, übrig/überzogen mit Fortschrittsbalken), Krankheitstage sowie weitere Abwesenheiten des angezeigten Jahres.
- **Tagesdetails:** Tippen auf einen Tag zeigt Datum, Abwesenheiten (bearbeitbar), offene Urlaubsanträge, die laufende Stempeluhr mit Live-Zeit, Tages-Arbeitszeit und Pausen. Jeder Arbeitsblock lässt sich aufklappen und zeigt die zugehörigen Pausen mit Zeitraum und Dauer; ohne Pause erscheint ein entsprechender Hinweis.
- **Eintragen:** **Krank eintragen** und **Urlaub eintragen** öffnen den bekannten Abwesenheitsdialog mit dem gewählten Tag vorausgefüllt (`defaultDate`, `initialType`). Urlaub wird als Antrag eingereicht und bleibt „In Bearbeitung“, bis die Studioleitung entscheidet; Krankmeldungen werden direkt erfasst.
- **Für alle verfügbar:** Der Kalender funktioniert für Gäste (lokale Daten) und angemeldete Personen (lokale Daten plus eigene offene Anträge). Die Logik liegt in `src/lib/calendar.ts` (Monatsraster, Tagesereignisse, Formatierung) und ist unit-getestet.

## Urlaubsanträge & E-Mail-Benachrichtigungen

Der Urlaubsprozess ist als kleiner Genehmigungsworkflow umgesetzt:

1. **Urlaub einreichen:** Unter „Abwesenheiten“ (oder auf der Startseite) öffnet sich der Dialog „Urlaub einreichen“. Angemeldete Mitarbeiter:innen sehen ihren Kontonamen und ihre Konto-E-Mail schreibgeschützt; der Server übernimmt beides aus der Sitzung und richtet die Genehmigungsanfrage automatisch an alle aktiven Studioleitungskonten. Im lokalen Gast-Modus werden Name, eigene E-Mail-Adresse (für Bestätigungen) und die E-Mail-Adresse der genehmigenden Person weiterhin manuell erfasst.
2. **Speichern & Bestätigung:** Der Antrag wird über `POST /api/vacations` angenommen und im privaten **Vercel Blob**-Speicher abgelegt. Die App sendet eine **Eingangsbestätigung** an die Konto-E-Mail, eine **Genehmigungsanfrage mit Link** an die Studioleitung und legt für die antragstellende Person eine **In-App-Benachrichtigung** („Urlaubsantrag eingereicht“) sowie für die Studioleitung („Neuer Urlaubsantrag“) an. In der App erscheint der Antrag bis zur Entscheidung als **„In Bearbeitung“** – in der Antragsliste, in der Urlaubsübersicht, auf der Startseite, im Kalender und in „Mein Bereich“.
3. **Genehmigen oder ablehnen – nur die Studioleitung:** Angemeldete Anträge sind an das Konto der antragstellenden Person gebunden (`ownerId`). Der Server gibt den Genehmigungslink nicht an deren Browser zurück und lehnt eine Entscheidung per Token ohne Studioleitungs-Sitzung mit **403** ab. Niemand kann den eigenen Urlaub selbst genehmigen oder ablehnen – auch die Studioleitung nicht: eigene Anträge der Studioleitung sind im Kasten „Offene Urlaubsanträge“ als **„Dein Antrag“** markiert und mit einem Hinweis statt der Aktionsbuttons versehen; der Server lehnt eine Entscheidung über den eigenen Antrag mit **403** ab (eine andere Studioleitung darf entscheiden). Die Studioleitung entscheidet direkt in der App unter **„Offene Urlaubsanträge“** (in „Mein Bereich“ und unter „Abwesenheiten“) über **Genehmigen** oder **Ablehnen** mit optionaler Begründung. Reine Gast-Anträge ohne Konto (lokaler Modus) bleiben wie bisher über den signierten Link auf `/urlaub/genehmigen` entscheidbar; dort ist der Link 30 Tage gültig. Bereits entschiedene oder zurückgezogene Anträge können nicht erneut entschieden werden.
4. **Bestätigung nach Entscheidung:** Nach der Genehmigung (oder Ablehnung) erhält die antragstellende Person automatisch eine **Entscheidungs-E-Mail** und eine **In-App-Benachrichtigung** („Urlaubsantrag genehmigt“ bzw. „Urlaubsantrag abgelehnt“ mit Begründung). Gleichzeitig wird der Antrag in der App automatisch synchronisiert: Genehmigter Urlaub wird als bezahlte Abwesenheit angerechnet und vom Urlaubskonto abgezogen. Offene Anträge werden separat als **„In Bearbeitung“** ausgewiesen und noch nicht angerechnet.
5. **Zurückziehen:** Solange ein Antrag offen ist, kann er zurückgezogen werden – kontogebundene Anträge von jedem Gerät aus über die Sitzung, Gast-Anträge über das lokale Management-Token in dem Browser, in dem sie eingereicht wurden. Die Studioleitung erhält dann eine In-App-Benachrichtigung („Urlaubsantrag zurückgezogen“). Der Genehmigungslink verliert damit seine Gültigkeit.

### Benachrichtigungsfenster in der App

Angemeldete Konten haben eine **Glocke** in der Seitenleiste (Desktop) bzw. in der mobilen Kopfzeile. Ungelesene Benachrichtigungen erscheinen als Badge; ein Klick öffnet das **Benachrichtigungsfenster** mit Liste, Zeitstempel, „Alle gelesen“ und Aktualisieren. Sobald eine neue ungelesene Benachrichtigung eintrifft (beim Einreichen, Genehmigen, Ablehnen oder Zurückziehen – auch per 15-Sekunden-Abfrage, beim Fokuswechsel oder nach eigenen Aktionen), **ploppt** sie zusätzlich automatisch als kompaktes Fenster mit **Ansehen**-Button auf; bereits in der Browser-Sitzung gesehene Meldungen werden nicht erneut aufploppen. Auf der **Startseite** zeigt eine Karte „Benachrichtigungen“ die neuesten Einträge. „Ansehen“ markiert die Meldung als gelesen und springt zum passenden Bereich (in der Regel „Abwesenheiten“); dort werden eigene Anträge und Entscheidungen geräteunabhängig über `GET /api/vacations?scope=mine` abgeglichen. Benachrichtigungen liegen pro Konto unter `notifications/<userId>/<id>.json` im privaten Blob-Store und sind ausschließlich für das jeweilige Konto abrufbar.

![Stempel – Genehmigungsseite](docs/preview-approval.webp)

### E-Mail-Versand mit Resend einrichten

Der Versand ist über [Resend](https://resend.com) implementiert. Dafür werden in Vercel folgende Umgebungsvariablen benötigt:

| Variable | Pflicht | Bedeutung |
| --- | --- | --- |
| `RESEND_API_KEY` | ja, für echten Versand | API-Schlüssel aus deinem Resend-Konto |
| `MAIL_FROM` | empfohlen | Absender, z. B. `Stempel <urlaub@deine-domain.de>`; Standard: `Stempel <onboarding@resend.dev>` |
| `APP_URL` | nein | Basis-URL für Links in E-Mails; Standard wird aus der Anfrage abgeleitet (z. B. `https://stempelapp-two.vercel.app`) |
| `VACATION_TOKEN_SECRET` | ja | Secret zum Signieren der Genehmigungslinks (im Projekt bereits gesetzt) |
| `AUTH_SECRET` | ja | Secret zum Signieren der Login-Cookies (im Projekt bereits gesetzt; Fallback ist `VACATION_TOKEN_SECRET`) |
| `BLOB_STORE_ID` | ja | Wird beim Verbinden des Vercel-Blob-Stores automatisch gesetzt; speichert Urlaubsanträge, Teamkonten und Chats |

**Aktueller Stand:** `VACATION_TOKEN_SECRET` und der private Blob-Store sind eingerichtet, ein Resend-API-Schlüssel ist noch nicht hinterlegt (`emailConfigured: false` unter `/api/health`). Ohne Schlüssel werden Urlaubsanträge trotzdem gespeichert und offen als „In Bearbeitung“ angezeigt; die Studioleitung genehmigt oder lehnt sie direkt in der App unter „Offene Urlaubsanträge“ ab. Bei Gast-Anträgen ohne Konto erscheint weiterhin der **Genehmigungslink** in der Antragsliste. Der Versand wird in der App transparent als „nicht eingerichtet“ ausgewiesen. Sobald `RESEND_API_KEY` (und ggf. `MAIL_FROM`) in Vercel gesetzt und neu deployt wurde, werden alle Bestätigungs- und Genehmigungsmails automatisch versendet.

Hinweise zu Resend:

- Mit der Testadresse `onboarding@resend.dev` können ohne eigene Domain meist nur E-Mails an die im Resend-Konto hinterlegte eigene Adresse zugestellt werden. Für echte Genehmigungsanfragen an beliebige Führungskräfte sollte eine eigene Domain in Resend verifiziert und als `MAIL_FROM` gesetzt werden.
- Du kannst für Bestätigung und Genehmigung dieselbe Adresse eintragen (z. B. als Einzelperson); dann landen beide E-Mails in deinem Postfach.
- Schlägt der Versand einer einzelnen Mail fehl, bleibt der Antrag gespeichert. Die App zeigt dann den Warnhinweis und – solange die Genehmigungsanfrage nicht zugestellt wurde – den Genehmigungslink als Fallback an.

### API-Endpunkte

| Endpunkt | Methoden | Aufgabe |
| --- | --- | --- |
| `/api/vacations` | `POST`, `GET` | Antrag anlegen; Status per `?ids=…` abrufen (ohne interne Tokens); `?scope=pending` liefert alle offenen Anträge für die Studioleitung (inkl. `ownRequest`), `?scope=mine` die eigenen Anträge des angemeldeten Kontos |
| `/api/notifications` | `GET`, `POST` | Eigene In-App-Benachrichtigungen laden (mit `unreadCount`); eine (`{ id }`) oder alle (`{ all: true }`) als gelesen markieren |
| `/api/vacation-decision` | `GET`, `POST` | Antragsdaten zum signierten Token laden (inkl. `canDecide`); per Token (Gast-Anträge) oder mit Studioleitungs-Sitzung per `id` genehmigen/ablehnen |
| `/api/vacation-withdraw` | `POST` | Offenen Antrag mit lokalem Management-Token zurückziehen |
| `/api/auth` | `GET`, `POST` | Sitzung prüfen; Aktionen `setup`, `login`, `logout`, `change-password` |
| `/api/team` | `GET`, `POST`, `PATCH` | Teamverzeichnis (alle), Konten verwalten (nur Studioleitung): Name, E-Mail, Rolle, Mitarbeiter-Typ, Urlaubsanspruch, Soll-Stunden pro Tag, Aktivstatus und Passwort |
| `/api/messages` | `GET`, `POST` | Chatübersicht & Kontakte, Verlauf mit einer Person (markiert als gelesen), Nachricht senden |
| `/api/feedback` | `GET`, `POST`, `PATCH`, `DELETE` | Ideen & Feedback: eigene bzw. alle Einsendungen laden, teilen, von der Studioleitung beantworten/als umgesetzt markieren, löschen |
| `/api/health` | `GET` | Status inkl. `emailConfigured` und `storageConfigured` |

Die Anträge liegen als JSON-Dateien unter `vacation-requests/<id>.json` in einem **privaten** Vercel-Blob-Store. Bei angemeldeten Anträgen speichert der Server `ownerId` und `ownerRole`; `sanitizeRequest` liefert nur `ownerBound`, `decidedByName` und niemals Tokens. Interne Tokens (`manageToken`) werden nie an andere Clients zurückgegeben. Die Genehmigungslinks sind HMAC-signiert und laufen nach 30 Tagen ab. Für kontogebundene Anträge verweigert der Server Token-Entscheidungen ohne Studioleitungs-Sitzung (403).

## Live-Deployment (GitHub + Vercel)

- **Live-App:** <https://stempelapp-two.vercel.app>
- **GitHub-Repository:** <https://github.com/Celina-ai-art/stempelapp>
- **Vercel-Projekt:** `stempelapp` (Team `celina23`) – verbunden mit dem Branch `main`. Jeder Push auf `main` startet automatisch ein neues Production-Deployment.
- **Framework-Preset:** Vite · **Build Command:** `npm run build` · **Output Directory:** `dist`
- **SPA-Routing, Cache- und Security-Header:** in [`vercel.json`](vercel.json)
- **Serverless Functions:** unter `api/` (Auth/Session, Team inkl. Mitarbeiter-Typ, Nachrichten, Ideen & Feedback, Urlaubsanträge, Entscheidung, Zurückziehen, Health)
- **Storage:** Vercel Blob `stempel-vacations` (privat, Region `fra1`), verbunden für Production, Preview und Development.
- **PWA:** Manifest, Icons, Service Worker und Offline-Cache werden beim Vercel-Build automatisch mit ausgeliefert. Die Seite ist per HTTPS erreichbar und damit direkt auf Android und iPhone installierbar.
- **Wichtig für Offline:** Zeiten und Projekte funktionieren offline; das Einreichen/Genehmigen von Urlaubsanträgen benötigt Internet.

Eigenes Vercel-Projekt anlegen (falls du das Repo forken und selbst deployen möchtest):

```bash
npm install -g vercel
vercel login
vercel link
vercel storage create stempel-vacations --type blob --access private --region fra1
vercel storage connect stempel-vacations
vercel env add VACATION_TOKEN_SECRET production,preview,development
vercel env add AUTH_SECRET production,preview,development
vercel env add RESEND_API_KEY production,preview,development
vercel --prod
```

Oder das Repository in der Vercel-Oberfläche importieren – die Einstellungen aus `vercel.json` werden automatisch erkannt. Zusätzlich muss ein privater Blob-Store verbunden und `VACATION_TOKEN_SECRET`, `AUTH_SECRET` (sowie für E-Mails `RESEND_API_KEY`) gesetzt werden.

## Lokal entwickeln

Voraussetzungen: **Node.js 22.12 oder neuer** (empfohlen: Node 24/26) und **npm**.

```bash
cd stempelapp
npm install
npm run dev
```

- App im Entwicklungsmodus: <http://localhost:5190> (fester Port)
- Der Vite-Dev-Server liefert nur das Frontend. Die APIs für Urlaub, Anmeldung, Team und Nachrichten (Vercel Functions + Blob) laufen dort nicht. Für die komplette Funktion inklusive Login, Messenger und Urlaubsanträgen lokal `npx vercel dev` (mit verknüpftem Projekt und Umgebungsvariablen; `vercel env pull .env.local`) oder die Live-URL verwenden.
- Für einen lokalen Produktionslauf der Oberfläche: `npm run build && npm start` → <http://localhost:8790> (Express liefert `dist/` und `/api/health`, aber nicht die Urlaubs-API).

### PWA auf dem Handy installieren (iOS & Android)

Stempel ist eine **Progressive Web App (PWA)**. Sie wird direkt aus dem Browser installiert – kein App Store, kein Play Store, keine Developer-Accounts nötig. Die Live-App unter <https://stempelapp-two.vercel.app> ist per HTTPS erreichbar und erfüllt damit die Installationsvoraussetzungen.

**iPhone / iPad (Safari):**

1. Die Live-Adresse in **Safari** öffnen (auf dem iPhone/iPad, nicht in Chrome oder In-App-Browsern).
2. Unten auf das **Teilen-Symbol** tippen.
3. **„Zum Home-Bildschirm“** wählen und mit **„Hinzufügen“** bestätigen.
4. Stempel erscheint mit eigenem Icon auf dem Home-Bildschirm und startet im Vollbild (Standalone-Modus).

**Android (Chrome):**

1. Die Live-Adresse in **Chrome** öffnen.
2. Oben rechts das **Dreipunkt-Menü (⋮)** antippen.
3. **„App installieren“** wählen – oder, falls nicht angeboten, **„Zum Startbildschirm hinzufügen“**.
4. Bestätigen; Stempel liegt danach als App-Icon auf dem Startbildschirm bzw. in der App-Übersicht.

**In der App:** Unter **Mehr → App installieren – iOS & Android** zeigt Stempel die passende Anleitung für das erkannte Gerät (iPhone, Android oder Desktop). Auf Android und Desktop erscheint bei Verfügbarkeit direkt der native Installationsdialog von Chrome/Edge; auf iOS gibt es keinen solchen Browser-Dialog, daher die Schritt-für-Schritt-Anleitung. In den **Einstellungen** steht derselbe plattformspezifische Hinweis.

**Nach der Installation:**

- **Vollbild & eigenes Icon:** `display: standalone`, Theme-Color für Hell und Dunkel, Safe-Area-Abstände für Notch und Home-Indicator.
- **Shortcuts:** Langes Drücken auf das App-Icon zeigt Abkürzungen zu **Heute**, **Zeiten**, **Nachrichten** und **Mein Bereich**.
- **Offline:** Der Service Worker cached die Oberfläche; Zeiterfassung funktioniert weiter offline. Anmeldung, Messenger und Urlaubsanträge brauchen Internet.
- **Daten:** Angemeldete Konten synchronisieren Arbeitszeiten und Kategorien automatisch mit dem Server (geräteübergreifend, mit Revisions-Schutz gegen Überschreiben). Nur der Gast-Modus ohne Anmeldung hält Zeiten lokal im jeweiligen Browser (dafür Backup exportieren/importieren). Teamkonten, Urlaubsanträge, Nachrichten und Korrekturen werden serverseitig gespeichert.

> **Hinweis zur Verfügbarkeit:** Damit ist Stempel auf iPhone, iPad und Android installierbar und wie eine App nutzbar. Eine Veröffentlichung in Apples App Store oder Googles Play Store ist damit nicht verbunden – dafür wären native Builds und kostenpflichtige Developer-Konten nötig.

## Arbeitsweise & Rechenlogik

### Stempeluhr

- **Arbeit starten** legt einen laufenden Arbeitseintrag mit dem gewählten Projekt an. Während der Arbeit kann das Projekt gewechselt werden.
- **Pause beginnen** beendet den laufenden Arbeitsblock und startet einen Pauseneintrag. Pausen zählen nicht zur Arbeitszeit.
- **Arbeitszeit & Pause in einer Maske:** Beim Nachtragen und Bearbeiten eines abgeschlossenen Arbeitsblocks lässt sich die Pause direkt mit erfassen („Pause abziehen“): Pause von/bis, Schnellwahl 15/30/45/60 Minuten (mittig platziert) und Live-Vorschau von Brutto, Pause und Netto-Arbeitszeit. Die Pause muss innerhalb des Arbeitsblocks liegen und kürzer als dieser sein. Verknüpfte Pausen werden von der Arbeitszeit abgezogen, bevor gerundet wird, und erscheinen in der Liste als eigener Eintrag mit Hinweis „im Arbeitsblock“. Wird der Arbeitsblock gelöscht, verschwindet seine Pause mit; beim Bearbeiten der Pause öffnet sich die gemeinsame Maske. Pausen über die Stempeluhr bleiben eigenständige Einträge.
- **Weiterarbeiten** beendet die Pause und startet einen neuen Arbeitsblock.
- **Ausstempeln** beendet den laufenden Eintrag – auch während einer Pause.
- **Azubispot:** Ist die Kategorie Azubispot gewählt bzw. läuft ein Azubispot-Eintrag, zeigt die Stempeluhr den Hinweis, dass jeder Eintrag automatisch 12:00 Std. Arbeitszeit zählt. Der Live-Timer läuft dabei weiter als reine Uhrzeit mit; in Tages-, Wochen-, Monats- und Projektauswertungen zählt der Eintrag sofort 12:00 Std. (auch während er noch läuft).
- Es kann immer nur ein Eintrag gleichzeitig laufen. Ein Eintrag gehört zu dem Tag, an dem er begonnen hat (ein Einsatz über Mitternacht wird dem Starttag zugerechnet).

### Soll, Saldo, Minusstunden und Abwesenheiten

- **Erfassungsbeginn:** `trackingStartDate` ist der früheste Tag mit einem erfassten Eintrag. An Tagen davor (und solange noch kein Eintrag existiert) werden **kein Soll und kein Saldo** berechnet. Deshalb zeigt ein frischer oder zurückgesetzter Zustand überall `0:00` und `+0:00 Std.` statt rückwirkender Minusstunden.
- Das **Tagessoll** ergibt sich aus dem Wochenplan in den Einstellungen (Standard: Mo–Fr 8 Std., Sa/So 0 Std.).
- **Saldo = Arbeitszeit + anerkannte Abwesenheit − Soll** ab dem Erfassungsbeginn.
- **Aktuelle Zeiträume** (laufende Woche, laufender Monat, laufendes Quartal/Jahr) werden für Soll und Saldo nur **bis einschließlich heute** berechnet. Vergangene Zeiträume zählen vollständig.
- **Urlaub** wird erst nach der Genehmigung als bezahlte Abwesenheit angerechnet: Das Tagessoll bleibt bestehen und gilt als erfüllt. Offene oder abgelehnte Anträge werden nicht angerechnet.
- **Krankheit und Feiertag** sind bezahlte Abwesenheiten: Das Tagessoll bleibt bestehen und wird als erfüllt angerechnet. Wer an einem solchen Tag trotzdem arbeitet, baut Plusstunden auf.
- **Unbezahlt und Sonstiges** setzen das Soll für den Tag aus (Soll = 0) und werden nicht angerechnet.
- **Abwesenheitstage** werden als Arbeitstage laut Wochenplan gezählt (Tage mit mehr als 0 Soll-Stunden). Reine Wochenendzeiträume werden abgelehnt.
- Der **Urlaubsanspruch** gilt pro Kalenderjahr. Die Urlaubsübersicht zeigt genehmigte und verbleibende Tage sowie offene Tage im Status „In Bearbeitung“ separat.
- **Rundung (optional):** Abgeschlossene Arbeitsblöcke werden auf 5, 10 oder 15 Minuten gerundet. Pausen und laufende Einträge bleiben sekundengenau. Standard ist „Keine“. **Azubispot-Einträge** werden nie gerundet – sie zählen immer genau 12:00 Std.

### Einträge, Projekte und Daten

- **Manuelles Nachtragen:** Arbeitszeit mit optionaler Pause in einer Maske oder eine eigenständige Pause – mit Datum, Beginn, Ende, Projekt und Notiz. Endet die Uhrzeit vor dem Beginn, wird der Eintrag als „endet am Folgetag“ interpretiert. Einträge in der Zukunft, mit identischem Beginn/Ende, länger als 24 Stunden, Pausen außerhalb der Arbeitszeit oder mit Überschneidung zu anderen Einträgen werden abgelehnt.
- **Bearbeiten:** Bei abgeschlossenen Arbeitsblöcken lassen sich Datum, Arbeitszeiten, optionale Pause, Projekt und Notiz gemeinsam in einer Maske ändern; eigenständige Pausen werden in der Pausen-Maske bearbeitet. Laufende Einträge können in Beginn, Projekt und Notiz angepasst werden und bleiben dabei aktiv.
- **Projekte & Kategorien:** Beim Anlegen tippst du nur die **Kategorie** ein (z. B. „Social Media“, „Website Relaunch“), schreibst eine kurze **Notiz**, was du machst, und wählst eine Farbe. Stundenanzahl, Stundensatz, Budget oder Kundenname werden nicht abgefragt und nirgends angezeigt – auch nicht in Berichten oder im CSV-Export. Ab Start sind die fünf Kategorien **Azubispot, PowerPoint, Schulen, Vertrieb und Studenten** vorhanden; sie lassen sich umbenennen, archivieren, löschen und durch eigene ergänzen. Archivierte Projekte verschwinden aus der Auswahl für neue Stempelvorgänge, ihre Zeiten bleiben aber erhalten. Ein laufendes Projekt kann nicht archiviert werden; Löschen ist nur ohne Zeiten möglich. Alte Backups mit Kunde/Stundensatz/Budget lassen sich weiterhin importieren; diese Felder werden dabei ignoriert.
- **Azubispot-Regel:** Jeder Arbeitszeit-Eintrag der Kategorie **Azubispot** zählt automatisch **12:00 Std. Arbeitszeit** – egal, ob 5 Minuten oder 9 Stunden gestempelt wurden, ob eine Pause verknüpft ist, welche Rundung eingestellt ist oder ob der Eintrag noch läuft. Die Gutschrift wird beim Lesen aus dem Kategorienamen abgeleitet (nicht am Eintrag gespeichert): Bestehende und importierte Einträge sowie umbenannte Projekte folgen automatisch. Der Vergleich ignoriert Groß-/Kleinschreibung, führende/folgende Leerzeichen sowie Leer- und Bindestriche. Pausen bleiben Pausen und erhalten keine Gutschrift. Der Projekt- und Eintrags-Dialog, die Stempeluhr, die Projektkarte, die Zeitenliste und der CSV-Export machen die Anrechnung sichtbar (Zeitenliste: „12 Std. angerechnet“, CSV: Dauer `12,00` bei den echten Zeiten unter Beginn/Ende).
- **Zurücksetzen:** „Alle Daten löschen“ entfernt Zeiten, Abwesenheiten und Urlaubsanträge aus dem Browser, zieht offene Urlaubsanträge zurück, setzt den Erfassungsbeginn auf null und stellt die fünf Standard-Kategorien (Azubispot, PowerPoint, Schulen, Vertrieb, Studenten) wieder her. Profil, E-Mail-Adressen, Wochenplan und Design bleiben erhalten.
- **Import/Export:** Backups enthalten Einstellungen, Projekte, Einträge, Abwesenheiten und Urlaubsanträge als JSON. Beim Import werden Struktur, Typen, Datumsangaben und projektbezogene Verweise geprüft und normalisiert; ältere Backups ohne Erfassungsbeginn oder Urlaubsanträge werden automatisch auf das aktuelle Schema gehoben.

## Datenhaltung & Datenschutz

- **Lokal im Browser:** Zeiten, Projekte, Abwesenheiten, Einstellungen und die lokale Antragsliste liegen im **`localStorage`** unter `stempelapp.state.v2`. Die Zeiterfassung benötigt kein Konto; Konten werden nur für Team, Urlaub und Nachrichten verwendet.
- **Teamkonten (Server):** Name, E-Mail, Rolle, **Mitarbeiter-Typ**, **Urlaubsanspruch** (`vacationDays`), **Soll-Stunden pro Wochentag** (`dailyHours`), Farbe, Passwort-Hash/Salt und Session-Version liegen im privaten Vercel-Blob-Store unter `users/<id>.json`. Für schnelle, schonende Lesezugriffe liegen Benachrichtigungen (pro Konto), Urlaubsanträge (Sammel-Index), Teamkonten (Sammel-Index) und das Änderungsprotokoll (rollendes Sammel-Dokument) zusätzlich in gemeinsamen Sammeldateien unter `collection-index/`, `notification-box/`, `vacation-index/` und `audit-log/rolling.json` – beim ersten Zugriff werden vorhandene Einzeldateien automatisch migriert, ohne dass Daten verloren gehen. Klartextpasswörter werden nie gespeichert. Standard-Urlaubsanspruch für neue Konten: **25 Tage** (individuell pro Konto anpassbar). Bestandskonten ohne diese Felder gelten als Vollzeit mit 25 Urlaubstagen und 40 Std./Woche (Mo–Fr 8 Std.).
- **Nachrichten (Server):** Jede 1:1-Unterhaltung liegt als `conversations/<idA>__<idB>.json` im privaten Blob-Store. Die API gibt einem Nutzer nur Unterhaltungen zurück, in denen seine ID vorkommt; ein Zugriff auf fremde Chats – auch durch die Studioleitung – ist nicht implementiert. Die Studioleitung kann Konten verwalten, aber keine fremden Nachrichten lesen.
- **Sitzungen:** Signiertes `HttpOnly`-Cookie `stempel_session` (30 Tage, `SameSite=Lax`, `Secure` auf Vercel). Das Secret liegt in `AUTH_SECRET` (Fallback `VACATION_TOKEN_SECRET`). Abmelden löscht das Cookie; Passwortänderung/-reset und Deaktivierung invalidieren bestehende Sitzungen über die Session-Version.
- **Urlaubsanträge:** Name, E-Mail-Adressen, Zeitraum, Arbeitstage und Notiz werden an `/api/vacations` gesendet und unter `vacation-requests/<id>.json` gespeichert. Die Antrags-ID und das Management-Token liegen zusätzlich lokal.
- **Ideen & Feedback:** Kategorie, Titel, Text, Absender:in, Status und Antwort der Studioleitung liegen unter `feedback/<id>.json` im privaten Blob-Store. Gelöschte Einträge werden als gelöscht markiert und nicht mehr ausgeliefert. Die API gibt Mitarbeiter:innen nur ihre eigenen Einträge zurück.
- **Benachrichtigungen:** Pro Konto liegen Benachrichtigungen unter `notifications/<userId>/<id>.json` im privaten Blob-Store (Typ, Titel, Text, Link, Antrags-ID, gelesen-Status). Die API liefert ausschließlich die Benachrichtigungen der angemeldeten Sitzung und akzeptiert keine fremden Benutzer-IDs.
- **E-Mail:** Bei eingerichtetem Resend-Schlüssel werden die Antragsdaten für die Bestätigungs- und Genehmigungs-E-Mails an Resend übermittelt. Ohne Schlüssel verlassen sie den Server nicht.
- **Hosting:** Vercel liefert die statischen Dateien und betreibt die API-Funktionen; wie bei jedem Webhosting fallen technische Zugriffsdaten in Server-Logs an. Die App setzt keine Analyse-Cookies und kein Analytics; das Session-Cookie ist technisch notwendig.
- **Keine Synchronisation der Zeiten:** Zeiten werden nicht zwischen Geräten oder Browsern abgeglichen. Für Umzüge oder Backups dient der JSON-Export. Eigene Urlaubsanträge (inkl. Entscheidungen), Benachrichtigungen, Chats und Teamkonten werden über die Anmeldung mit dem Server synchronisiert; Urlaubsanspruch und Wochenplan kommen vom Konto.
- **Löschen:** „Alle Daten löschen“ entfernt die lokalen Daten. Offene Urlaubsanträge werden vorher zurückgezogen; Teamkonten, Chats und bereits entschiedene Anträge bleiben serverseitig bestehen. Teamkonten werden über die Teamverwaltung deaktiviert (nicht gelöscht), damit Chatverläufe und Zuordnungen erhalten bleiben.

## Technik & Projektstruktur

- **Vite 8**, **React 19**, **TypeScript 7** (strict)
- **React Router 7** für die Seiten (inkl. öffentlicher Genehmigungsseite)
- **date-fns** (deutsche Lokalisierung) für Datum und Kalenderlogik
- **lucide-react** für Icons
- **Bricolage Grotesque Variable** (Display & Zahlen), **Instrument Sans Variable** (UI) und **Instrument Serif Italic** (editoriale Akzente) – über @fontsource lokal gebündelt, keine externen Font-Aufrufe
- **vite-plugin-pwa** (Workbox) für Manifest, Icons und Offline-Cache
- **Vercel Functions** (Node.js, ESM) für die Urlaubs-API
- **@vercel/blob** für den privaten Antragsspeicher
- **Resend** (HTTP-API) für transaktionale E-Mails
- **Express 5** als lokale Alternative zur Auslieferung von `dist/`
- **Vitest** für Unit-Tests, **playwright-core** für die Browser-Flows

```
stempelapp/
├── api/
│   ├── _lib/                  # Konfiguration, HTTP-Helfer, Tokens, Blob-Store, E-Mails, Users, Messaging, Fachlogik
│   ├── health.js              # /api/health (Version, E-Mail-/Storage-Status)
│   ├── auth.js                # /api/auth (Setup, Login, Logout, Passwort ändern, Session prüfen)
│   ├── team.js                # /api/team (Teamverzeichnis, Konten anlegen/bearbeiten – nur Chef)
│   ├── messages.js            # /api/messages (Chatübersicht, Verlauf, Senden, Lesestatus)
│   ├── feedback.js            # /api/feedback (Ideen & Feedback teilen, lesen, beantworten)
│   ├── vacations.js           # /api/vacations (POST anlegen, GET Status / offene Anträge für die Studioleitung)
│   ├── vacation-decision.js   # /api/vacation-decision (Vorschau, Genehmigen/Ablehnen)
│   └── vacation-withdraw.js   # /api/vacation-withdraw (Zurückziehen)
├── docs/                      # Vorschaubilder für dieses README
├── public/
│   ├── favicon.svg
│   └── icons/                 # PWA-Icons (192, 512, maskable, Apple Touch)
├── scripts/
│   ├── generate-icons.mjs     # erzeugt die PWA-Icons aus dem Marken-SVG
│   ├── qa.mjs                 # Desktop-Screenshots
│   ├── qa-mobile.mjs          # Mobile-Screenshots
│   ├── qa-team.mjs            # E2E: Studio einrichten, Team, Login, Messenger, Lesebestätigungen
│   ├── make-previews.mjs      # README-Vorschaubilder mit Beispielbefüllung
│   └── qa-flows.mjs           # Ende-zu-Ende-Prüfung gegen die Live-URL
├── server/
│   └── index.mjs              # lokaler Express-Server (dist, SPA-Fallback, /api/health)
├── src/
│   ├── components/            # AppShell, Sidebar, Mobile-Navigation, Dialoge, Charts, Banner …
│   ├── context/
│   │   ├── AppContext.tsx     # Zustand, Validierung, Persistenz, Stempel-/Projekt-/Urlaubsaktionen
│   │   ├── AuthContext.tsx    # Anmeldung, Session, Ungelesen-Zähler, Passwortwechsel
│   │   └── ToastContext.tsx   # Hinweise
│   ├── hooks/                 # useNow, useInstallPrompt
│   ├── lib/
│   │   ├── time.ts            # Tag/Woche/Monat/Quartal/Jahr, Saldo, Erfassungsbeginn, Buckets
│   │   ├── validation.ts      # Eintrags-, Projekt-, Abwesenheits- und Urlaubsantragsvalidierung
│   │   ├── categories.ts      # Standard-Kategorien & Azubispot-Regel (12 Std. pro Eintrag)
│   │   ├── backup.ts          # JSON-Backup prüfen/normalisieren (inkl. v1→v2)
│   │   ├── csv.ts             # CSV-Stundenzettel
│   │   ├── seed.ts            # Startzustand mit Standard-Kategorien & Standardeinstellungen
│   │   ├── format.ts          # deutsche Formatierung (Dauer, Währung, Datum)
│   │   ├── personal.ts        # Mein Bereich: Urlaubsübersicht, persönliche Statistik, Protokoll
│   │   ├── palette.ts         # Projektfarben
│   │   ├── catalog.ts         # Abwesenheitsarten & Regeln
│   │   ├── employment.ts      # Mitarbeiter-Typen: Vorgaben, Hinweise, Wochenplan-Preset
│   │   ├── feedback.ts        # Ideen & Feedback: Kategorien, Validierung, Formatierung
│   │   ├── calendar.ts        # Kalender: Monatsraster, Tagesereignisse, Formatierung
│   │   ├── permissions.ts     # Rollenrechte (Studioleitung, Mitarbeiter:in, Gast)
│   │   └── theme.ts           # Design-Auflösung
│   ├── screens/               # Home, Times, Calendar, Projects, Reports, Absences, Approval, Settings, More, Login, MeinBereich, Messages, Feedback, Team, NotFound
│   ├── styles/                # tokens.css, base.css, layout.css, components.css, pages.css, redesign.css, team.css
│   ├── test/                  # Unit-Tests (Zeitlogik, Validierung, CSV, Backup, Startzustand, Mein Bereich, Mitarbeiter-Typen, Feedback, Rechte, Kalender)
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
  name: string;         // Kategorie; ab Start: Azubispot, PowerPoint, Schulen, Vertrieb, Studenten
  note: string;         // kurze Notiz: was mache ich hier?
  color: 'coral' | 'sage' | 'sun' | 'sky' | 'lilac' | 'rose' | 'teal' | 'slate';
  archived: boolean;
  createdAt: string;
}

interface VacationRequest {
  id: string;
  startDate: string;    // YYYY-MM-DD
  endDate: string;      // YYYY-MM-DD
  note: string;
  employeeName: string;
  employeeEmail: string;
  approverEmail: string;
  workingDays: number;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  createdAt: string;
  updatedAt: string;
  decidedAt?: string | null;
  rejectionReason?: string | null;
  emailStatus?: { submitted?: DeliveryStatus; approvalRequested?: DeliveryStatus; decision?: DeliveryStatus };
  approvalUrl?: string; // nur lokal als Fallback
  manageToken?: string; // nur lokal zum Zurückziehen
}

interface AppState {
  version: 2;
  settings: Settings;             // inkl. email, approverEmail
  projects: Project[];
  entries: TimeEntry[];
  absences: Absence[];            // genehmigter Urlaub trägt requestId
  vacationRequests: VacationRequest[];
  trackingStartDate: string | null; // frühester Eintragstag; davor kein Soll/Saldo
  defaultCategoriesSeeded?: boolean; // Standard-Kategorien einmal angelegt (auch nach Löschen nicht erneut)
}
```

## Tests & Qualitätssicherung

```bash
npm run typecheck   # TypeScript strict
npm test            # 58 Unit-Tests (Vitest)
npm run build       # Typprüfung + Produktionsbuild inkl. PWA
```

Die Unit-Tests prüfen unter anderem:

- **Mein Bereich:** persönliche Urlaubsübersicht (genehmigt, reserviert, abgelehnt/ignoriert, Jahresrand, 0 Anspruch), persönliche Statistik (Netto-Arbeitszeit inkl. verknüpfter Pausen, Soll, Saldo, Top-Projekt, Urlaubs-/Krankheitstage) und Protokoll (chronologische Reihenfolge, Statuswechsel von Anträgen, leeres Protokoll),
- Rundung und Dauerberechnung (inkl. laufender Einträge),
- **Azubispot-Regel:** jeder Arbeitszeit-Eintrag (kurz, laufend, mit verknüpfter Pause, mit Rundung) zählt 12:00 Std., Schreibweise/Leerzeichen/Bindestriche werden toleriert, andere Kategorien und Pausen bleiben unverändert – in Tages-, Zeitraum-, Projekt- und Aufteilungsauswertung, in „Mein Bereich“ und im CSV-Export,
- Tages- und Zeitraumkennzahlen inkl. Erfassungsbeginn (keine Minusstunden vor dem ersten Eintrag), Urlaubs-/Krankheitsanrechnung und Kürzung bis heute,
- Perioden- und Bucket-Bildung für Woche, Monat, Quartal und Jahr,
- Projektzeiten und Aufteilung inklusive Notiz und „Ohne Projekt“,
- Projektvalidierung (Kategorie, Notiz, Duplikate) und Backup-Import älterer Projekte, bei dem Preis-, Budget- und Kundenfelder ignoriert werden,
- Überschneidungs-, Zukunfts-, 24-Stunden- und Wochenendvalidierung,
- Validierung von Urlaubsanträgen (E-Mails, Arbeitstage, Überschneidungen mit Abwesenheiten und Anträgen),
- CSV-Export mit Kategorie, Notiz, Escaping, BOM, Rundung und Azubispot-Gutschrift (`12,00` bei den echten Zeiten),
- Backup-Import (gültig, ungültig, v1→v2-Migration, laufende Einträge, Urlaubsanträge),
- frischen Startzustand mit den fünf Standard-Kategorien, aber ohne Einträge oder Soll-Stunden.

### Browser-Flows

Die Ende-zu-Ende-Prüfung läuft standardmäßig gegen die Live-URL (und legt dort echte Test-Urlaubsanträge im Blob-Store an):

```bash
npm run qa:flows
# oder gegen eine andere Instanz:
BASE_URL=https://stempelapp-two.vercel.app npm run qa:flows
```

Geprüft werden: frischer Start mit den fünf Standard-Kategorien und ohne Minusstunden (Stempeluhr startet bei „Ohne Projekt“), eigenes Projekt nur mit Kategorie und Notiz anlegen (ohne Preis-, Budget- oder Stundenfelder), Stempeluhr (Einstempeln → Pause → Weiterarbeiten → Ausstempeln), manuelles Nachtragen inkl. Überschneidung/Bearbeiten/Löschen/Pause sowie Arbeitszeit & Pause in einer Maske (verknüpfte Pause wird abgezogen und mitgelöscht), **Azubispot-Regel** (Hinweise im Projekt-, Eintrags- und Stempeluhr-Dialog, 09:00–10:00 gestempelt → 12:00 Std. in Zeitenliste, gefilterter Summe, Berichten und CSV-Export trotz 15-Min.-Rundung), Projekte (Standard-Kategorien, anlegen, validieren, bearbeiten, archivieren, löschen), Urlaub einreichen → E-Mail-Status → Genehmigungslink → Genehmigung → automatische Anrechnung → Zurückziehen, Krankmeldung, Berichte (Zeitraumwechsel, Chart-Interaktion, CSV-Download, Druckansicht), Einstellungen (Profil, E-Mails, Wochenplan, Rundung, Theme, Backup-Export/-Import, ungültiges Backup, Daten löschen → Standard-Kategorien wieder da), 404-Seite sowie mobile Navigation, Azubispot-Hinweis ohne Überlauf, Viewport-Überlauf und Bottom-Sheet-Dialoge. Screenshots landen im ignorierten Ordner `screenshots/`.

`npm run qa:shots` und `npm run qa:mobile` erzeugen Screenshots aller Seiten (Desktop bzw. Mobilansicht) gegen `BASE_URL` (Standard: `http://localhost:8790`). `npm run previews` erzeugt die README-Vorschaubilder mit einer injizierten Beispielbefüllung (die App selbst startet nur mit den Standard-Kategorien).

### Team- & Messenger-Flows

```bash
npm run qa:team
```

Prüft gegen die Live-Umgebung: Studio über `/login` einrichten, Mitarbeiter:innen über die Team-Seite anlegen (inkl. generierter Startpasswörter und Zugangsdaten-Dialog), Anmeldung als Mitarbeiterin, persönliche Seite „Mein Bereich“, 1:1-Nachrichten an Chef und Kollegen, Lesebestätigungen („Gesendet“ → „Gelesen“), Ungelesen-Zähler, Sichtschutz (Chef sieht keine fremden Chats), Passwortwechsel mit neuer Anmeldung sowie Deaktivierung eines Kontos.

Für die Handy- und PWA-Prüfung (Version 1.6.0) wurden die Ansichten „Mein Bereich“ (Urlaubsübersicht, Schnellaktionen, Kurznotiz mit Enter-Versand, Statistik, Protokoll inkl. Modal), „Abwesenheiten“ (`?neu=urlaub` / `?neu=krank`), „Mehr“ (Installationskachel + plattformspezifische Anleitung) und „Einstellungen“ auf **iPhone 390×844**, **Android 360×800** und **Android 320×640** (hell und dunkel) geprüft – inklusive Manifest, Icons, Theme-Color, Apple-Meta-Tags, Service Worker und horizontalem Überlauf. Mit **Version 1.7.0** kamen die Standard-Kategorien, die Azubispot-Regel (Hinweise in Projekt-, Eintrags- und Stempeluhr-Dialog, Zeitenliste, Projektkarte, Berichte, CSV) und der mobile Azubispot-Hinweis ohne horizontalen Überlauf dazu. **Version 1.8.0** ergänzt den Status **„In Bearbeitung“** für offene Urlaubsanträge (Liste, Startseite, „Mein Bereich“, Genehmigungsseite), die **Mitarbeiter-Typen** (Student:in / Vollzeit-Mitarbeiter:in mit Soll und Hinweisen, aber ohne Sperre), **Ideen & Feedback** sowie die **Rollenrechte** für angemeldete Mitarbeiter:innen (ohne Projekte, Einstellungen und Team) sowie der **Kalender** (unbegrenzte Monatsnavigation, Urlaubs-/Krankheitstage, laufende Stempeluhr, Tagesdetails mit Pausen, Eintragen von Krankheit/Urlaub für den gewählten Tag, mobiler Tab „Kalender“) und die **Genehmigung nur durch die Studioleitung** (kontogebundene Anträge, 403 für Token-Entscheidungen ohne Studioleitung, Kasten „Offene Urlaubsanträge“ in „Mein Bereich“ und „Abwesenheiten“) hinzu. **Version 1.9.0** bringt das **Benachrichtigungsfenster** für Urlaubsanträge (Glocke mit Badge, Panel, automatisch aufploppender Hinweis, Dashboard-Karte, 15-s-Abgleich), **kontogebundene Urlaubs-E-Mails** (Bestätigung an die Konto-Adresse, Genehmigungsanfragen automatisch an alle aktiven Studioleitungen), den **Schutz vor Selbst-Genehmigung auch für die Studioleitung**, geräteunabhängige eigene Anträge (`scope=mine`), die **Bearbeitung von Urlaubsanspruch und Soll-Stunden pro Mitarbeiter:in** durch die Studioleitung im Team sowie die Bearbeitung aller mitarbeiterbezogenen Kontodaten (Name, E-Mail, Rolle, Status, Passwort, Mitarbeiter-Typ, Urlaubsanspruch, Wochenplan).

> **Hinweis:** Der Test erwartet einen frischen Blob-Store (`setupRequired: true`) und legt echte Testkonten an. Danach den Store wieder leeren (`vercel blob empty-store --confirm-name <STORE_ID>`), damit die eigene Studio-Einrichtung wieder über `/login` möglich ist. Die Screenshots landen in `screenshots/` und wurden für die Vorschaubilder in `docs/` verwendet.

## Bewusste Entscheidungen & Grenzen

- **Local-first für Zeiten, Server für Team & Urlaub:** Zeiten und Projekte bleiben im Browser; Teamkonten, Chats und Urlaubsanträge werden für Anmeldung, Genehmigung und Benachrichtigungen serverseitig gespeichert. Eine Synchronisation der Zeiten zwischen Geräten ist nicht enthalten.
- **Rollen & Privatsphäre:** Es gibt zwei Rollen (Studioleitung und Mitarbeiter:in) sowie zwei Mitarbeiter-Typen (Student:in, Vollzeit-Mitarbeiter:in). Angemeldete Mitarbeiter:innen können stempeln, Zeiten nachtragen, Urlaub beantragen, sich krankmelden, Nachrichten schreiben, ihre Berichte sehen und Ideen & Feedback teilen – Projekte, Einstellungen und Team bleiben der Studioleitung vorbehalten. Die Studioleitung verwaltet Konten (inkl. Urlaubsanspruch, Soll-Stunden, Mitarbeiter-Typ, Status und Passwort), hat aber keinen Sonderzugriff auf private Chats anderer Personen und kann weder eigene noch fremde Anträge ohne Sitzung per Token entscheiden. Nachrichten sind 1:1, nicht Ende-zu-Ende-verschlüsselt und ohne Gruppenchats oder Anhänge.
- **Anmeldung optional für Zeiterfassung:** Wer nur stempeln möchte, kann die Zeiterfassung ohne Konto nutzen. Mein Bereich, Team und Nachrichten benötigen eine Anmeldung. Die Studioleitung wird beim ersten Aufruf von `/login` eingerichtet; Mitarbeiter:innen erhalten ihren Zugang über die Teamverwaltung.
- **Urlaubsgenehmigung nur durch die Studioleitung:** Angemeldete Mitarbeiter:innen können ihren eigenen Urlaub nicht genehmigen – kontogebundene Anträge entscheidet ausschließlich die Studioleitung in der App unter „Offene Urlaubsanträge“ (serverseitig geprüft). Der signierte E-Mail-Link bleibt für Gast-Anträge ohne Konto sowie als E-Mail-Weg bestehen; Mitarbeiter:innen sehen ihn bei eigenen Anträgen nicht. Bei fehlendem E-Mail-Versand werden Gast-Anträge weiterhin über den Link in der Antragsliste freigegeben.
- **E-Mail-Dienst:** Für den echten Versand wird ein Resend-API-Schlüssel benötigt. Ohne ihn bleiben Anträge funktionsfähig, aber der Versandstatus ist „nicht eingerichtet“.
- **Feiertage:** Gesetzliche Feiertage werden nicht automatisch nach Bundesland erkannt; du trägst sie bei Bedarf als Abwesenheit vom Typ „Feiertag“ ein.
- **Über Mitternacht:** Einträge werden dem Starttag zugeordnet; die Tagesübersicht zeigt sie dort vollständig an.
- **Speicherung:** Der Express-Server ist rein statisch; auf Vercel werden Teamkonten, Chats, Urlaubsanträge, Benachrichtigungen, Zeiterfassungen (`timesheets/`) und das Änderungsprotokoll (`audit-log/`) im privaten Blob-Store gespeichert. Zusätzlich liegt auf jedem Gerät ein schneller lokaler Cache pro Konto vor.
- **PWA statt App Store:** Stempel ist als PWA für iOS und Android installierbar (Home-Bildschirm, Vollbild, Offline-Cache, Shortcuts). Eine native Veröffentlichung in App Store oder Play Store ist nicht Teil des Projekts.
- **Designsprache:** Das Studio-Redesign ist als eigenes Layer in `src/styles/redesign.css` über den Tokens aufgebaut. Farben, Radien, Schatten und Kacheln liegen zentral in `tokens.css` und funktionieren in Hell und Dunkel. Die App ist damit ohne Framework-Wechsel neu gestaltet; Funktionslogik und Datenmodell blieben unverändert.
- **Sprache:** Die Oberfläche ist durchgehend deutsch (de-DE, EUR, deutsches Datums- und Zahlenformat).

Viel Freude beim Stempeln!
