import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_TEXT_MAX,
  FEEDBACK_TITLE_MAX,
  feedbackCategoryInfo,
  feedbackDisplayTitle,
  feedbackStatusLabel,
  validateFeedbackDraft,
} from '../lib/feedback';

describe('Ideen & Feedback', () => {
  it('kennt vier Kategorien mit eigenen Badges', () => {
    expect(FEEDBACK_CATEGORIES.map((item) => item.id)).toEqual(['idee', 'verbesserung', 'erfahrung', 'fehler']);
    expect(feedbackCategoryInfo('idee').label).toBe('Idee');
    expect(feedbackCategoryInfo('fehler').className).toBe('badge--coral');
    // Unbekannte Kategorie fällt sicher auf „Idee“ zurück.
    expect(feedbackCategoryInfo('unbekannt' as never).id).toBe('idee');
  });

  it('beschriftet die Bearbeitungsstände', () => {
    expect(feedbackStatusLabel('open')).toBe('Offen');
    expect(feedbackStatusLabel('done')).toBe('Umgesetzt');
  });

  it('prüft und normalisiert neue Einträge', () => {
    expect(validateFeedbackDraft({ category: 'unbekannt', title: '', text: 'Eine gute Idee' })).toEqual({
      ok: false,
      error: 'Bitte wähle eine Kategorie aus.',
    });
    expect(validateFeedbackDraft({ category: 'idee', title: '', text: '  hi  ' })).toEqual({
      ok: false,
      error: 'Bitte beschreibe deine Idee oder Erfahrung mit mindestens 5 Zeichen.',
    });
    expect(
      validateFeedbackDraft({ category: 'idee', title: 'x'.repeat(FEEDBACK_TITLE_MAX + 1), text: 'Eine gute Idee' }),
    ).toEqual({
      ok: false,
      error: `Der Titel darf höchstens ${FEEDBACK_TITLE_MAX} Zeichen lang sein.`,
    });
    expect(
      validateFeedbackDraft({ category: 'idee', title: '', text: 'x'.repeat(FEEDBACK_TEXT_MAX + 1) }),
    ).toEqual({
      ok: false,
      error: 'Dein Feedback darf höchstens 2.000 Zeichen lang sein.',
    });

    expect(
      validateFeedbackDraft({
        category: 'verbesserung',
        title: '  Pausen-Erinnerung   am Nachmittag ',
        text: '  Bitte erinnert mich nach 6 Stunden an die Pause.  ',
      }),
    ).toEqual({
      ok: true,
      data: {
        category: 'verbesserung',
        title: 'Pausen-Erinnerung am Nachmittag',
        text: 'Bitte erinnert mich nach 6 Stunden an die Pause.',
      },
    });
    expect(validateFeedbackDraft({ category: 'erfahrung', text: 'Läuft super im Alltag.' })).toEqual({
      ok: true,
      data: { category: 'erfahrung', title: '', text: 'Läuft super im Alltag.' },
    });
  });

  it('leitet den Anzeigetitel aus Titel oder erster Textzeile ab', () => {
    expect(feedbackDisplayTitle({ title: 'Eigener Titel', text: 'Text' })).toBe('Eigener Titel');
    expect(feedbackDisplayTitle({ title: '   ', text: 'Erste Zeile\nZweite Zeile' })).toBe('Erste Zeile');

    const longLine = 'Eine sehr lange erste Zeile ohne expliziten Titel, die in der Übersicht gekürzt werden muss';
    const title = feedbackDisplayTitle({ title: '', text: `${longLine}\nMehr Text` });
    expect(title.length).toBeLessThanOrEqual(72);
    expect(title.endsWith('…')).toBe(true);
    expect(title).not.toContain('Mehr Text');
    expect(title.startsWith('Eine sehr lange erste Zeile')).toBe(true);
  });
});
