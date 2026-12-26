import { addDays, eachDayOfInterval, startOfMonth, startOfWeek, subDays } from 'date-fns';
import type { Absence, AppState, Project, Settings, ThemeMode, TimeEntry } from '../types';
import { newId } from './id';
import { combineDateAndTime, minutesToTime, toDateKey } from './time';

export const APP_VERSION = 1 as const;
export const STORAGE_KEY = 'stempelapp.state.v1';

export const DEFAULT_SETTINGS: Settings = {
  name: 'Alex Berger',
  role: 'Freelance Design & Brand',
  dailyHours: [8, 8, 8, 8, 8, 0, 0],
  vacationDays: 28,
  roundingMinutes: 0,
  theme: 'light',
};

export function cloneDefaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS, dailyHours: [...DEFAULT_SETTINGS.dailyHours] as Settings['dailyHours'] };
}

export function createDefaultProject(now: Date = new Date()): Project {
  return {
    id: newId(),
    name: 'Meine Arbeit',
    client: '',
    color: 'sage',
    hourlyRate: null,
    budgetHours: null,
    archived: false,
    createdAt: now.toISOString(),
  };
}

export function createEmptyState(settings: Settings = cloneDefaultSettings(), now: Date = new Date()): AppState {
  return {
    version: APP_VERSION,
    isDemo: false,
    settings: { ...settings, dailyHours: [...settings.dailyHours] as Settings['dailyHours'] },
    projects: [createDefaultProject(now)],
    entries: [],
    absences: [],
  };
}

/** Kleiner deterministischer Zufallsgenerator, damit die Beispieldaten stabil aussehen. */
function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEMO_NOTES: Record<number, string[]> = {
  0: ['Konzept & Wireframes', 'Designsystem & Komponenten', 'Startseite & Unterseiten', 'Übergabe an Entwicklung'],
  1: ['Logo & Farbwelt', 'Typografie & Raster', 'Markenleitfaden', 'Entwürfe präsentieren'],
  2: ['Newsletter-Layout', 'Redaktionsplan', 'LinkedIn-Beiträge', 'Bildauswahl & Text'],
  3: ['Angebote & Buchhaltung', 'Projektplanung', 'Steuerunterlagen sortieren', 'Wochenplanung'],
};

function isWeekend(day: Date): boolean {
  const dow = day.getDay();
  return dow === 0 || dow === 6;
}

export function createDemoState(now: Date = new Date(), theme: ThemeMode = 'light'): AppState {
  const settings: Settings = { ...cloneDefaultSettings(), theme };
  const created = now.toISOString();

  const projects: Project[] = [
    {
      id: 'demo-website',
      name: 'Website Relaunch',
      client: 'Nordlicht Studio',
      color: 'coral',
      hourlyRate: 95,
      budgetHours: 80,
      archived: false,
      createdAt: created,
    },
    {
      id: 'demo-brand',
      name: 'Markenidentität',
      client: 'Berg & Tal Coffee',
      color: 'sage',
      hourlyRate: 110,
      budgetHours: 40,
      archived: false,
      createdAt: created,
    },
    {
      id: 'demo-content',
      name: 'Newsletter & Content',
      client: 'Kranich Verlag',
      color: 'sun',
      hourlyRate: 85,
      budgetHours: 24,
      archived: false,
      createdAt: created,
    },
    {
      id: 'demo-internal',
      name: 'Interne Organisation',
      client: '',
      color: 'sky',
      hourlyRate: null,
      budgetHours: null,
      archived: false,
      createdAt: created,
    },
  ];

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const absences: Absence[] = [];

  // Ein Krankheitstag vor gut einer Woche.
  let sickDay = subDays(today, 9);
  while (isWeekend(sickDay)) sickDay = subDays(sickDay, 1);
  const sickKey = toDateKey(sickDay);
  absences.push({
    id: 'demo-absence-sick',
    type: 'krank',
    startDate: sickKey,
    endDate: sickKey,
    note: 'Erkältung – vor allem Ruhe und Tee.',
    createdAt: created,
    updatedAt: created,
  });

  // Geplanter Winterurlaub in der kommenden Woche.
  const nextMonday = addDays(startOfWeek(today, { weekStartsOn: 1 }), 7);
  absences.push({
    id: 'demo-absence-vacation',
    type: 'urlaub',
    startDate: toDateKey(nextMonday),
    endDate: toDateKey(addDays(nextMonday, 2)),
    note: 'Winterurlaub in den Bergen.',
    createdAt: created,
    updatedAt: created,
  });

  const isAbsent = (key: string) =>
    absences.some((absence) => absence.startDate <= key && absence.endDate >= key);

  const rng = mulberry32(20261226);
  const entries: TimeEntry[] = [];
  const projectSequence: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 0],
    [0, 3],
    [2, 1],
    [0, 1],
    [3, 2],
    [1, 0],
    [0, 2],
    [1, 3],
    [0, 1],
    [2, 0],
    [0, 3],
    [1, 2],
    [0, 1],
    [2, 3],
  ];

  const addEntry = (
    dateKey: string,
    type: 'work' | 'break',
    startMinutes: number,
    endMinutes: number,
    projectIndex: number | null,
    note: string,
    index: number,
  ) => {
    const start = combineDateAndTime(dateKey, minutesToTime(startMinutes));
    const end = combineDateAndTime(dateKey, minutesToTime(endMinutes));
    if (end.getTime() <= start.getTime()) return;
    entries.push({
      id: `demo-entry-${dateKey}-${index}`,
      type,
      start: start.toISOString(),
      end: end.toISOString(),
      projectId: type === 'work' && projectIndex !== null ? projects[projectIndex].id : null,
      note,
      createdAt: end.toISOString(),
      updatedAt: end.toISOString(),
    });
  };

  let workDayIndex = 0;
  let entryIndex = 0;

  // Beispieldaten für den kompletten aktuellen Monat (plus die Tage der
  // laufenden Woche, falls sie in den Vormonat hineinragt) erzeugen, damit
  // Monats- und Wochenwerte von Anfang an stimmig aussehen.
  const monthStart = startOfMonth(today);
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const seedStart = monthStart < weekStart ? monthStart : weekStart;
  const todayKeyValue = toDateKey(today);
  const seedDays = eachDayOfInterval({ start: seedStart, end: today });

  for (const day of seedDays) {
    if (isWeekend(day)) continue;
    const key = toDateKey(day);
    if (isAbsent(key)) continue;

    const isToday = key === todayKeyValue;
    const [morningProject, afternoonProject] = projectSequence[workDayIndex % projectSequence.length];
    workDayIndex += 1;

    const startMinutes = 8 * 60 + 10 + 5 * Math.floor(rng() * 7); // 08:10–08:40
    const lunchStart = 12 * 60 + 5 * Math.floor(rng() * 4); // 12:00–12:15
    const lunchEnd = lunchStart + 30 + 5 * Math.floor(rng() * 3); // 30–40 Min. Pause
    const shortDay = rng() < 0.18;
    const plannedEnd = shortDay
      ? 15 * 60 + 5 * Math.floor(rng() * 7) // 15:00–15:30
      : 17 * 60 + 5 * Math.floor(rng() * 8); // 17:00–17:35

    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let endMinutes = plannedEnd;
    if (isToday) {
      const capped = Math.floor((nowMinutes - 5) / 5) * 5;
      if (capped < startMinutes + 20) continue;
      endMinutes = Math.min(plannedEnd, capped);
    }

    const notesFor = (projectIndex: number, part: number) => {
      const options = DEMO_NOTES[projectIndex] ?? ['Projektarbeit'];
      return options[(workDayIndex + part) % options.length];
    };

    if (endMinutes <= lunchStart) {
      addEntry(key, 'work', startMinutes, endMinutes, morningProject, notesFor(morningProject, 0), entryIndex++);
    } else if (endMinutes < lunchEnd + 20) {
      addEntry(key, 'work', startMinutes, lunchStart, morningProject, notesFor(morningProject, 0), entryIndex++);
      if (endMinutes - lunchStart >= 10) {
        addEntry(key, 'break', lunchStart, endMinutes, null, 'Mittagspause', entryIndex++);
      }
    } else {
      addEntry(key, 'work', startMinutes, lunchStart, morningProject, notesFor(morningProject, 0), entryIndex++);
      addEntry(key, 'break', lunchStart, lunchEnd, null, 'Mittagspause', entryIndex++);
      addEntry(key, 'work', lunchEnd, endMinutes, afternoonProject, notesFor(afternoonProject, 1), entryIndex++);
    }
  }

  return {
    version: APP_VERSION,
    isDemo: true,
    settings,
    projects,
    entries,
    absences,
  };
}
