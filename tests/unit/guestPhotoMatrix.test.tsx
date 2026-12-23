import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VisualMealDialog } from '../../src/components/VisualMealDialog';
import { LanguageProvider } from '../../src/i18n';
import type { FoodMoment } from '../../src/types';
import { dishPhotos } from '../../src/utils/visualMealCatalog';

const moment: FoodMoment = {
  id: 'matrix-edit', title: 'Existing meal', label: '', category: 'lunch',
  date: '2026-01-01', time: '13:20', location: '', imageUrl: '', tags: [], createdAt: 1,
};
const render = (locale: 'ar' | 'en', initialMoment: FoodMoment | null) => {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rhythm_ui_language_v2' ? locale : null });
  return renderToStaticMarkup(<LanguageProvider><VisualMealDialog initialMoment={initialMoment} onSave={() => true} onClose={() => undefined} /></LanguageProvider>);
};
const saveButton = (markup: string) => markup.match(/<button[^>]*>Save meal<\/button>/)?.[0] || '';
afterEach(() => vi.unstubAllGlobals());

describe('guest photo matrix', () => {
  it.each(['ar', 'en'] as const)('preserves all four real catalog IDs, localized names and explicit selection (%s)', locale => {
    const markup = render(locale, { ...moment, mealSelection: { kind: 'catalog', id: 'shakshuka' } });
    for (const dish of dishPhotos) {
      expect(markup).toContain(`data-testid="visual-dish-${dish.id}"`);
      expect(markup).toContain(dish[locale]);
      expect(markup).toContain(dish.imageUrl);
    }
    expect(markup).toContain('data-testid="visual-dish-shakshuka" aria-pressed="true"');
    expect(markup.match(/data-testid="visual-dish-selected"/g)).toHaveLength(1);
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('aspect-square');
    expect(markup).toContain('min-[360px]:grid-cols-3');
  });

  it('never enables save from merely plausible imported photo bytes before browser decoding', () => {
    const html = render('en', { ...moment, mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,AAAA' });
    expect(saveButton(html)).toContain('disabled=""');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('data-testid="visual-meal-photo-preview"');
  });

  it('requires an explicit valid choice instead of treating corrupted catalog or missing photo as a meal', () => {
    for (const initialMoment of [null, { ...moment, mealSelection: { kind: 'catalog', id: 'unknown' } as const }, {
      ...moment, mealSelection: { kind: 'own-photo' } as const, imageUrl: '',
    }, { ...moment, mealSelection: { kind: 'own-photo' } as const, imageUrl: 'https://example.invalid/fake.jpg' }]) {
      const html = render('en', initialMoment);
      expect(html).not.toContain('data-testid="visual-dish-selected"');
      expect(html).not.toContain('data-testid="visual-meal-photo-preview"');
      expect(saveButton(html)).toContain('disabled=""');
    }
    expect(saveButton(render('en', { ...moment, mealSelection: { kind: 'unlisted' } }))).not.toContain('disabled=""');
    expect(saveButton(render('en', { ...moment, mealSelection: { kind: 'catalog', id: 'shakshuka' } }))).not.toContain('disabled=""');
  });
});
