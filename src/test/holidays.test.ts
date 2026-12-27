import { describe, expect, it } from 'vitest';
import {
  BUNDESLAENDER,
  computeStatutoryHolidays,
  compactCodesLabel,
  describeHolidayScope,
  easterSundayKey,
  holidayAppliesToFilter,
  holidayAppliesToState,
  repentanceDayKey,
} from '../lib/holidays';

describe('Gesetzliche Feiertage – alle 16 Bundesländer', () => {
  it('berechnet das Osterdatum und Buß- und Bettag korrekt', () => {
    expect(easterSundayKey(2025)).toBe('2025-04-20');
    expect(easterSundayKey(2026)).toBe('2026-04-05');
    expect(easterSundayKey(2027)).toBe('2027-03-28');
    expect(easterSundayKey(2028)).toBe('2028-04-16');

    expect(repentanceDayKey(2025)).toBe('2025-11-19');
    expect(repentanceDayKey(2026)).toBe('2026-11-18');
    expect(repentanceDayKey(2027)).toBe('2027-11-17');
  });

  it('führt genau 16 Bundesländer mit Kürzeln', () => {
    expect(BUNDESLAENDER).toHaveLength(16);
    expect(new Set(BUNDESLAENDER.map((b) => b.code)).size).toBe(16);
  });

  it('kennt genau 9 bundesweite Feiertage mit allen 16 Bundesländern', () => {
    const h = computeStatutoryHolidays(2026);
    const national = h.filter((item) => item.national);
    expect(national).toHaveLength(9);
    for (const n of national) {
      expect(n.states).toHaveLength(16);
      expect(compactCodesLabel(n)).toBe('Bundesweit');
      expect(describeHolidayScope(n)).toContain('allen 16 Bundesländern');
    }
    // Bewegliche Termine im Jahr 2026
    const byName = (name: string) => national.find((item) => item.name === name)?.date;
    expect(byName('Karfreitag')).toBe('2026-04-03');
    expect(byName('Ostermontag')).toBe('2026-04-06');
    expect(byName('Christi Himmelfahrt')).toBe('2026-05-14');
    expect(byName('Pfingstmontag')).toBe('2026-05-25');
  });

  it('trifft die amtlichen Jahres-Gesamtzahlen je Bundesland (Werktags-Feiertage 2026)', () => {
    const h = computeStatutoryHolidays(2026);
    // Referenz: Gesamtzahl der gesetzlichen Feiertage (nicht stets auf einen Sonntag fallend)
    const reference: Record<string, number> = {
      BW: 12,
      BY: 13, // BY zählt Mariä Himmelfahrt im Großteil Bayerns mit -> unten separat geprüft
      BE: 10,
      BB: 10,
      HB: 10,
      HH: 10,
      HE: 10,
      MV: 11,
      NI: 10,
      NW: 11,
      RP: 11,
      SL: 12,
      SN: 11,
      ST: 11,
      SH: 10,
      TH: 11,
    };
    for (const state of BUNDESLAENDER) {
      if (state.code === 'BY') continue;
      const full = h.filter((item) => !item.alwaysSunday && item.states.includes(state.code));
      expect(full.length, state.name).toBe(reference[state.code]);
    }
    // Bayern: 12 flächendeckend + Mariä Himmelfahrt in katholisch geprägten Gemeinden = 13 im Großteil
    const byFull = h.filter((item) => !item.alwaysSunday && item.states.includes('BY'));
    const byMary = h.find((item) => item.name === 'Mariä Himmelfahrt');
    expect(byFull).toHaveLength(12);
    expect(byMary?.partial?.BY).toBeTruthy();
    expect(holidayAppliesToState(byMary!, 'BY')).toBe(true);
    expect(holidayAppliesToState(byMary!, 'BW')).toBe(false);
  });

  it('weist jedes Bundesland konkret am Feiertag aus und filtert korrekt', () => {
    const h = computeStatutoryHolidays(2026);
    const dreiKoenige = h.find((item) => item.name === 'Heilige Drei Könige');
    expect(dreiKoenige?.states).toEqual(['BW', 'BY', 'ST']);
    expect(compactCodesLabel(dreiKoenige!)).toBe('BW BY ST');
    expect(describeHolidayScope(dreiKoenige!)).toBe('Baden-Württemberg, Bayern, Sachsen-Anhalt');
    expect(holidayAppliesToFilter(dreiKoenige!, 'BY')).toBe(true);
    expect(holidayAppliesToFilter(dreiKoenige!, 'BE')).toBe(false);

    // Reformationstag in 9 Ländern, nicht in Berlin oder NRW
    const ref = h.find((item) => item.name === 'Reformationstag');
    expect(ref?.states).toHaveLength(9);
    expect(holidayAppliesToState(ref!, 'BB')).toBe(true);
    expect(holidayAppliesToState(ref!, 'BE')).toBe(false);
    expect(holidayAppliesToState(ref!, 'NW')).toBe(false);

    // Fronleichnam: voll in 6 Ländern + regional in SN und TH
    const fron = h.find((item) => item.name === 'Fronleichnam');
    expect(fron?.date).toBe('2026-06-04');
    expect(holidayAppliesToState(fron!, 'SN')).toBe(true);
    expect(holidayAppliesToState(fron!, 'TH')).toBe(true);
    expect(describeHolidayScope(fron!)).toContain('Sachsen (regional:');

    // Buß- und Bettag nur Sachsen
    const bb = h.find((item) => item.name === 'Buß- und Bettag');
    expect(bb?.states).toEqual(['SN']);
    expect(bb?.date).toBe('2026-11-18');

    // Berlin hat 2026 weder 8. Mai noch 17. Juni als Feiertag, wohl aber 8. März
    const beAll = h.filter((item) => holidayAppliesToFilter(item, 'BE'));
    expect(beAll.some((item) => item.date.endsWith('-03-08'))).toBe(true);
    expect(beAll.some((item) => item.date.endsWith('-05-08'))).toBe(false);
  });

  it('berücksichtigt Jahresgrenzen und Berliner Sonderjahre sowie Startjahre neuer Feiertage', () => {
    const be2025 = computeStatutoryHolidays(2025).filter((item) => holidayAppliesToFilter(item, 'BE'));
    expect(be2025.some((item) => item.date === '2025-05-08')).toBe(true);

    const be2024 = computeStatutoryHolidays(2024).filter((item) => holidayAppliesToFilter(item, 'BE'));
    expect(be2024.some((item) => item.date.endsWith('-05-08'))).toBe(false);

    // Weltkindertag in Thüringen erst ab 2019, Frauentag MV ab 2023
    expect(computeStatutoryHolidays(2018).some((item) => item.name === 'Weltkindertag')).toBe(false);
    expect(computeStatutoryHolidays(2022).some((item) => item.name === 'Internationaler Frauentag' && item.states.includes('MV'))).toBe(false);
    expect(computeStatutoryHolidays(2023).some((item) => item.name === 'Internationaler Frauentag' && item.states.includes('MV'))).toBe(true);
  });
});
