export type BundeslandCode =
  | 'BW'
  | 'BY'
  | 'BE'
  | 'BB'
  | 'HB'
  | 'HH'
  | 'HE'
  | 'MV'
  | 'NI'
  | 'NW'
  | 'RP'
  | 'SL'
  | 'SN'
  | 'ST'
  | 'SH'
  | 'TH';

export type HolidayStateFilter = BundeslandCode | 'ALL';

export interface BundeslandInfo {
  code: BundeslandCode;
  name: string;
}

/** Alle 16 deutschen Bundesländer (ISO-3166-2-Kürzel), alphabetisch nach Name. */
export const BUNDESLAENDER: BundeslandInfo[] = [
  { code: 'BW', name: 'Baden-Württemberg' },
  { code: 'BY', name: 'Bayern' },
  { code: 'BE', name: 'Berlin' },
  { code: 'BB', name: 'Brandenburg' },
  { code: 'HB', name: 'Bremen' },
  { code: 'HH', name: 'Hamburg' },
  { code: 'HE', name: 'Hessen' },
  { code: 'MV', name: 'Mecklenburg-Vorpommern' },
  { code: 'NI', name: 'Niedersachsen' },
  { code: 'NW', name: 'Nordrhein-Westfalen' },
  { code: 'RP', name: 'Rheinland-Pfalz' },
  { code: 'SL', name: 'Saarland' },
  { code: 'SN', name: 'Sachsen' },
  { code: 'ST', name: 'Sachsen-Anhalt' },
  { code: 'SH', name: 'Schleswig-Holstein' },
  { code: 'TH', name: 'Thüringen' },
];

export const BUNDESLAND_NAMES: Record<BundeslandCode, string> = Object.fromEntries(
  BUNDESLAENDER.map((state) => [state.code, state.name]),
) as Record<BundeslandCode, string>;

const ALL_CODES: BundeslandCode[] = BUNDESLAENDER.map((b) => b.code);

export interface StatutoryHoliday {
  id: string;
  /** Datum im Format YYYY-MM-DD. */
  date: string;
  name: string;
  /** Kurzform für das Kalenderraster. */
  shortName: string;
  /** Bundesländer, in denen der Feiertag flächendeckend gilt (bei bundesweit alle 16). */
  states: BundeslandCode[];
  /** true = gilt in allen 16 Bundesländern („Bundesweit“). */
  national: boolean;
  /** Regional begrenzte Geltung: Bundesland → genaue Beschreibung der örtlichen Einschränkung. */
  partial?: Partial<Record<BundeslandCode, string>>;
  /** Zusatzhinweis (z. B. wenn ein Feiertag immer auf einen Sonntag fällt oder einmalig gilt). */
  note?: string;
  /** true = fällt kalendarisch immer auf einen Sonntag (Ostersonntag / Pfingstsonntag). */
  alwaysSunday?: boolean;
}

interface HolidayOptions {
  minYear?: number;
  minYearByState?: Partial<Record<BundeslandCode, number>>;
  partial?: Partial<Record<BundeslandCode, string>>;
  national?: boolean;
  note?: string;
  alwaysSunday?: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function makeIso(year: number, month: number, day: number): string {
  // Lokaler Zeitpunkt um 12 Uhr vermeidet Zeitumstellungs-/UTC-Verschiebungen.
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function shiftIso(dateKey: string, offsetDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return makeIso(y, m, d + offsetDays);
}

/** Gauss'sche / gregorianische Osterformel: liefert Ostersonntag des Jahres. */
export function easterSundayKey(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return makeIso(year, month, day);
}

/** Buß- und Bettag: der Mittwoch zwischen dem 16. und dem 22. November. */
export function repentanceDayKey(year: number): string {
  let day = 22;
  while (new Date(year, 10, day, 12).getDay() !== 3) day -= 1;
  return makeIso(year, 11, day);
}

/**
 * Berechnet alle gesetzlichen Feiertage eines Jahres für alle 16 Bundesländer
 * (Stand der Feiertagsgesetze ab 2023; auch historische Jahre seit 1990 werden
 * über `minYear` / `minYearByState` berücksichtigt).
 */
export function computeStatutoryHolidays(year: number): StatutoryHoliday[] {
  const easter = easterSundayKey(year);
  const result: StatutoryHoliday[] = [];

  const add = (
    key: string,
    name: string,
    shortName: string,
    date: string,
    rawStates: BundeslandCode[],
    options: HolidayOptions = {},
  ) => {
    const states = rawStates.filter(
      (code) => year >= (options.minYearByState?.[code] ?? options.minYear ?? 1900),
    );
    const partial = options.partial;
    if (states.length === 0 && (!partial || Object.keys(partial).length === 0)) return;
    result.push({
      id: `${year}-${key}`,
      date,
      name,
      shortName,
      states,
      national: Boolean(options.national && states.length === 16),
      ...(partial && Object.keys(partial).length > 0 ? { partial } : {}),
      ...(options.note ? { note: options.note } : {}),
      ...(options.alwaysSunday ? { alwaysSunday: true } : {}),
    });
  };

  // 9 bundesweit geltende Feiertage
  add('neujahr', 'Neujahr', 'Neujahr', makeIso(year, 1, 1), ALL_CODES, { national: true });
  add('karfreitag', 'Karfreitag', 'Karfreitag', shiftIso(easter, -2), ALL_CODES, { national: true });
  add('ostermontag', 'Ostermontag', 'Ostermontag', shiftIso(easter, 1), ALL_CODES, { national: true });
  add('tag-der-arbeit', 'Tag der Arbeit', 'Tag d. Arbeit', makeIso(year, 5, 1), ALL_CODES, { national: true });
  add(
    'himmelfahrt',
    'Christi Himmelfahrt',
    'Himmelfahrt',
    shiftIso(easter, 39),
    ALL_CODES,
    { national: true },
  );
  add('pfingstmontag', 'Pfingstmontag', 'Pfingstmontag', shiftIso(easter, 50), ALL_CODES, {
    national: true,
  });
  add(
    'tag-der-deutschen-einheit',
    'Tag der Deutschen Einheit',
    'Dt. Einheit',
    makeIso(year, 10, 3),
    ALL_CODES,
    { national: true },
  );
  add('weihnachten-1', '1. Weihnachtsfeiertag', '1. Weihnachtstag', makeIso(year, 12, 25), ALL_CODES, {
    national: true,
  });
  add('weihnachten-2', '2. Weihnachtsfeiertag', '2. Weihnachtstag', makeIso(year, 12, 26), ALL_CODES, {
    national: true,
  });

  // Landes- und regionale Feiertage
  add('drei-koenige', 'Heilige Drei Könige', 'Drei Könige', makeIso(year, 1, 6), ['BW', 'BY', 'ST']);
  add('frauentag', 'Internationaler Frauentag', 'Frauentag', makeIso(year, 3, 8), ['BE', 'MV'], {
    minYearByState: { BE: 2019, MV: 2023 },
  });

  const sundayHolidayNote =
    'Fällt immer auf einen Sonntag – im Landesfeiertagsgesetz zusätzlich als Feiertag genannt (an Sonn- und Feiertagen gilt ohnehin Ruhetag).';
  add('ostersonntag', 'Ostersonntag', 'Ostersonntag', easter, ['BB', 'HE'], { note: sundayHolidayNote, alwaysSunday: true });
  add('pfingstsonntag', 'Pfingstsonntag', 'Pfingstsonntag', shiftIso(easter, 49), ['BB', 'HE'], {
    note: sundayHolidayNote,
    alwaysSunday: true,
  });

  add(
    'fronleichnam',
    'Fronleichnam',
    'Fronleichnam',
    shiftIso(easter, 60),
    ['BW', 'BY', 'HE', 'NW', 'RP', 'SL'],
    {
      partial: {
        SN: 'regional: nur in den Gemeinden der Fronleichnamsverordnung',
        TH: 'regional: nur in den im Landesrecht bestimmten Gemeinden',
      },
    },
  );

  add(
    'friedensfest-augsburg',
    'Augsburger Hohes Friedensfest',
    'Friedensfest',
    makeIso(year, 8, 8),
    [],
    { partial: { BY: 'nur im Stadtgebiet Augsburg (nicht im Umland)' } },
  );

  add('mariae-himmelfahrt', 'Mariä Himmelfahrt', 'Mariä Himmelfahrt', makeIso(year, 8, 15), ['SL'], {
    partial: {
      BY: 'nur in Gemeinden mit überwiegend katholischer Bevölkerung',
    },
  });

  add('weltkindertag', 'Weltkindertag', 'Weltkindertag', makeIso(year, 9, 20), ['TH'], { minYear: 2019 });

  add(
    'reformationstag',
    'Reformationstag',
    'Reformationstag',
    makeIso(year, 10, 31),
    ['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH'],
    {
      minYearByState: {
        BB: 1990,
        HB: 2017,
        HH: 2017,
        MV: 1990,
        NI: 2017,
        SN: 1990,
        ST: 1990,
        SH: 2017,
        TH: 1990,
      },
    },
  );

  add('allerheiligen', 'Allerheiligen', 'Allerheiligen', makeIso(year, 11, 1), [
    'BW',
    'BY',
    'NW',
    'RP',
    'SL',
  ]);

  add('buss-und-bettag', 'Buß- und Bettag', 'Buß- u. Bettag', repentanceDayKey(year), ['SN']);

  // Einmalige gesetzliche Feiertage in bestimmten Jahren (Berlin)
  if (year === 2020) {
    add(
      'tag-der-befreiung-2020',
      'Tag der Befreiung (75. Jahrestag)',
      'Tag d. Befreiung',
      makeIso(year, 5, 8),
      ['BE'],
      { note: 'Einmalig 2020 in Berlin (75. Jahrestag der Befreiung vom Nationalsozialismus).' },
    );
  }
  if (year === 2025) {
    add(
      'tag-der-befreiung-2025',
      'Tag der Befreiung (80. Jahrestag)',
      'Tag d. Befreiung',
      makeIso(year, 5, 8),
      ['BE'],
      { note: 'Einmalig 2025 in Berlin (80. Jahrestag der Befreiung vom Nationalsozialismus).' },
    );
  }
  if (year === 2028) {
    add(
      'aufstand-17-juni-2028',
      '75. Jahrestag des Aufstands vom 17. Juni 1953',
      'Aufstand 17. Juni',
      makeIso(year, 6, 17),
      ['BE'],
      { note: 'Einmalig 2028 in Berlin.' },
    );
  }

  return result.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'de'));
}

const holidayMapCache = new Map<number, Map<string, StatutoryHoliday[]>>();

/** Gecachte Zuordnung Datum → Feiertage eines Jahres (für die schnelle Tagesberechnung). */
export function getHolidayMapForYear(year: number): Map<string, StatutoryHoliday[]> {
  const cached = holidayMapCache.get(year);
  if (cached) return cached;
  const map = new Map<string, StatutoryHoliday[]>();
  for (const holiday of computeStatutoryHolidays(year)) {
    const list = map.get(holiday.date);
    if (list) list.push(holiday);
    else map.set(holiday.date, [holiday]);
  }
  if (holidayMapCache.size > 8) {
    const oldest = holidayMapCache.keys().next().value;
    if (oldest !== undefined) holidayMapCache.delete(oldest);
  }
  holidayMapCache.set(year, map);
  return map;
}

/** Prüft, ob ein Feiertag in einem konkreten Bundesland gilt (flächendeckend oder regional). */
export function holidayAppliesToState(holiday: StatutoryHoliday, code: BundeslandCode): boolean {
  return holiday.states.includes(code) || Boolean(holiday.partial && code in holiday.partial);
}

/** Prüft, ob ein Feiertag zum aktuellen Filter passt („ALL“ zeigt alle). */
export function holidayAppliesToFilter(holiday: StatutoryHoliday, filter: HolidayStateFilter): boolean {
  if (filter === 'ALL') return true;
  return holidayAppliesToState(holiday, filter);
}

/** Kompakte Kürzel für das Kalenderraster (z. B. „BW BY ST“ oder „Bundesweit“). */
export function compactCodesLabel(holiday: StatutoryHoliday, filter: HolidayStateFilter = 'ALL'): string {
  if (holiday.national) return 'Bundesweit';
  if (filter !== 'ALL' && holidayAppliesToState(holiday, filter)) {
    return `${filter}${holiday.partial && filter in holiday.partial ? ' (reg.)' : ''}`;
  }
  const parts: string[] = [...holiday.states];
  for (const code of Object.keys(holiday.partial ?? {}) as BundeslandCode[]) {
    parts.push(`${code}*`);
  }
  return parts.join(' ');
}

/** Verständliche Beschreibung mit ausgeschriebenen Bundesland-Namen für Details und Jahresliste. */
export function describeHolidayScope(holiday: StatutoryHoliday): string {
  const parts: string[] = [];
  if (holiday.national) {
    parts.push('Bundesweit – gilt in allen 16 Bundesländern');
  } else if (holiday.states.length > 0) {
    parts.push(holiday.states.map((code) => BUNDESLAND_NAMES[code]).join(', '));
  }
  if (holiday.partial) {
    for (const [code, text] of Object.entries(holiday.partial) as [BundeslandCode, string][]) {
      parts.push(`${BUNDESLAND_NAMES[code]} (${text})`);
    }
  }
  let text = parts.join(' · ');
  if (holiday.note) text += ` (${holiday.note})`;
  return text;
}

/** Kurzform der Gültigkeit für die Tagesdetails-Ausweisung. */
export function stateListForHoliday(holiday: StatutoryHoliday): { code: BundeslandCode; regional: boolean; note?: string }[] {
  const out: { code: BundeslandCode; regional: boolean; note?: string }[] = holiday.states.map((code) => ({
    code,
    regional: false,
  }));
  if (holiday.partial) {
    for (const [code, note] of Object.entries(holiday.partial) as [BundeslandCode, string][]) {
      if (!out.some((item) => item.code === code)) out.push({ code, regional: true, note });
    }
  }
  return out;
}
