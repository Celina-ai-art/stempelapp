import { describe, expect, it } from 'vitest';
import {
  DHBW_CATEGORY,
  DHBW_SECONDS,
  getCategoryCreditLabel,
  getCategoryCreditSeconds,
} from '../lib/categories';
import { workEntrySeconds } from '../lib/time';
import {
  BREAK_REMINDER_MINUTES,
  findCurrentPlanBlock,
  findNextPlanBlock,
  isBreakReminderDue,
  sortPlanBlocksForDate,
  timeToMinutes,
  validatePlanBlock,
  type ProjectPlanBlock,
} from '../lib/time-plan';
import type { TimeEntry } from '../types';

function block(id: string, startTime: string, endTime: string, dateKey = '2026-12-28', projectId: string | null = 'p1'): ProjectPlanBlock {
  return { id, dateKey, startTime, endTime, projectId, note: '', createdAt: '2026-12-20T10:00:00.000Z' };
}

function entry(type: 'work' | 'break', startIso: string, endIso: string | null = null): TimeEntry {
  return {
    id: 'e-' + startIso,
    type,
    start: startIso,
    end: endIso,
    projectId: type === 'work' ? 'p-dhbw' : null,
    note: '',
    createdAt: startIso,
    updatedAt: startIso,
  };
}

describe('DHBW-Kategorie mit 8 Stunden Gutschrift (wie Azubispot mit 12 Std.)', () => {
  it('erkennt DHBW unabhängig von Groß-/Kleinschreibung und Leerzeichen', () => {
    expect(DHBW_SECONDS).toBe(8 * 3600);
    for (const name of ['DHBW', 'dhbw', ' DHBW ', 'dhbw ']) {
      expect(getCategoryCreditSeconds(name)).toBe(DHBW_SECONDS);
      expect(getCategoryCreditLabel(name)).toBe(DHBW_CATEGORY);
    }
    expect(getCategoryCreditSeconds('DHBW Studium')).toBeNull();
    expect(getCategoryCreditSeconds('Azubispot')).toBe(12 * 3600);
  });

  it('rechnet einen DHBW-Eintrag mit 8 Stunden an – auch bei kürzerer oder laufender Dauer', () => {
    const projects = [{ id: 'p-dhbw', name: 'DHBW' } as never];
    const closed = entry('work', '2026-12-28T08:00:00.000Z', '2026-12-28T09:30:00.000Z');
    // 1,5 Std. gestempelt → 8 Std. angerechnet
    expect(workEntrySeconds(closed, [closed], Date.parse('2026-12-28T10:00:00Z'), 0, projects)).toBe(8 * 3600);
    // Laufender Eintrag → ebenfalls 8 Std.
    const running = entry('work', '2026-12-28T08:00:00.000Z', null);
    expect(workEntrySeconds(running, [running], Date.parse('2026-12-28T10:00:00Z'), 0, projects)).toBe(8 * 3600);
  });
});

describe('Projektplan nach Uhrzeit', () => {
  it('parst und prüft Uhrzeiten', () => {
    expect(timeToMinutes('09:30')).toBe(570);
    expect(timeToMinutes('23:59')).toBe(1439);
    expect(timeToMinutes('24:00')).toBeNull();
    expect(timeToMinutes('9:30')).toBeNull();
  });

  it('validiert Blöcke auf gültige Zeiten und verhindert Überschneidungen', () => {
    const existing = [block('a', '09:00', '10:30')];
    expect(validatePlanBlock({ dateKey: '2026-12-28', startTime: '10:30', endTime: '12:00', projectId: 'p1', note: '' }, existing)).toBeNull();
    expect(validatePlanBlock({ dateKey: '2026-12-28', startTime: '10:00', endTime: '11:00', projectId: 'p1', note: '' }, existing)).toMatch(/überschneidet/);
    // Beim Bearbeiten ignoriert er sich selbst
    expect(validatePlanBlock({ dateKey: '2026-12-28', startTime: '09:00', endTime: '11:00', projectId: 'p1', note: '' }, existing, 'a')).toBeNull();
    expect(validatePlanBlock({ dateKey: '2026-12-28', startTime: '12:00', endTime: '11:00', projectId: 'p1', note: '' }, existing)).toMatch(/Ende/);
    expect(validatePlanBlock({ dateKey: '2026-02-30', startTime: '09:00', endTime: '10:00', projectId: 'p1', note: '' }, [])).toMatch(/Datum/);
  });

  it('sortiert Blöcke nach Uhrzeit und findet aktuellen/nächsten Block', () => {
    const list = [block('b', '11:00', '12:30'), block('a', '08:30', '09:45'), block('c', '14:00', '15:00')];
    const sorted = sortPlanBlocksForDate(list, '2026-12-28');
    expect(sorted.map((item) => item.id)).toEqual(['a', 'b', 'c']);

    const nowMid = new Date(2026, 11, 28, 11, 15);
    expect(findCurrentPlanBlock(list, '2026-12-28', nowMid)?.id).toBe('b');
    expect(findNextPlanBlock(list, '2026-12-28', nowMid)?.id).toBe('c');

    const nowGap = new Date(2026, 11, 28, 10, 0);
    expect(findCurrentPlanBlock(list, '2026-12-28', nowGap)).toBeNull();
    expect(findNextPlanBlock(list, '2026-12-28', nowGap)?.id).toBe('b');
  });

  it('löst den Pausenhinweis erst nach 25 Minuten Pause aus', () => {
    expect(BREAK_REMINDER_MINUTES).toBe(25);
    const startMs = Date.parse('2026-12-28T10:00:00.000Z');
    const pause = entry('break', new Date(startMs).toISOString());
    expect(isBreakReminderDue(pause, startMs + 24 * 60_000 + 59_000)).toBe(false);
    expect(isBreakReminderDue(pause, startMs + 25 * 60_000)).toBe(true);
    // Arbeitseinträge lösen keinen Pausenhinweis aus
    const work = entry('work', new Date(startMs).toISOString());
    expect(isBreakReminderDue(work, startMs + 40 * 60_000)).toBe(false);
  });
});
