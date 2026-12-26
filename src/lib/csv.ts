import { format } from 'date-fns';
import type { AppState, TimeEntry } from '../types';
import { downloadTextFile, formatDateNumeric, formatDecimalHours } from './format';
import { rawEntrySeconds, toDateKey, workEntrySeconds } from './time';

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[";\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(cells: Array<string | number>): string {
  return cells.map(csvCell).join(';');
}

/**
 * Erstellt einen Stundenzettel als CSV (Semikolon-getrennt, UTF-8 mit BOM),
 * der sich direkt in Excel, Numbers oder LibreOffice öffnen lässt.
 */
export function buildEntriesCsv(
  state: Pick<AppState, 'entries' | 'projects' | 'settings'>,
  startKey: string,
  endKey: string,
  nowMs: number = Date.now(),
): string {
  const projectMap = new Map(state.projects.map((project) => [project.id, project]));
  const rounding = state.settings.roundingMinutes;

  const entries = state.entries
    .filter((entry) => {
      const key = toDateKey(new Date(entry.start));
      return key >= startKey && key <= endKey;
    })
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  const header = csvRow([
    'Datum',
    'Typ',
    'Beginn',
    'Ende',
    'Dauer (Std.)',
    'Projekt',
    'Kunde',
    'Notiz',
    'Stundensatz (EUR)',
    'Betrag (EUR)',
  ]);

  const rows = entries.map((entry: TimeEntry) => {
    const start = new Date(entry.start);
    const end = entry.end ? new Date(entry.end) : null;
    const seconds =
      entry.type === 'work'
        ? workEntrySeconds(entry, state.entries, nowMs, rounding)
        : rawEntrySeconds(entry, nowMs);
    const project = entry.type === 'work' && entry.projectId ? projectMap.get(entry.projectId) : undefined;
    const rate = project?.hourlyRate ?? null;
    const amount = rate && rate > 0 ? (seconds / 3600) * rate : null;

    return csvRow([
      formatDateNumeric(toDateKey(start)),
      entry.type === 'work' ? 'Arbeit' : 'Pause',
      format(start, 'HH:mm'),
      end ? format(end, 'HH:mm') : 'läuft',
      formatDecimalHours(seconds),
      project?.name ?? '',
      project?.client ?? '',
      entry.note,
      rate !== null ? formatDecimalHours(rate * 3600) : '',
      amount !== null ? amount.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '',
    ]);
  });

  return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

export function downloadEntriesCsv(
  state: Pick<AppState, 'entries' | 'projects' | 'settings'>,
  startKey: string,
  endKey: string,
  nowMs: number = Date.now(),
): void {
  const csv = buildEntriesCsv(state, startKey, endKey, nowMs);
  downloadTextFile(`stempel-zeiten-${startKey}-bis-${endKey}.csv`, csv, 'text/csv;charset=utf-8');
}
