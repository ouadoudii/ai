import { describe, expect, it } from 'vitest';
import { displayMealLocation, resolveMealCaptureLocation, summarizeMealLocations } from '../../../src/utils/mealLocation';

describe('meal location evidence', () => {
  it('does not serialize a synthetic category or persist a translated placeholder for unknown capture', () => {
    const saved = resolveMealCaptureLocation(undefined, null, 'ar');
    expect(JSON.parse(JSON.stringify(saved))).toEqual({ location: '' });
    expect(displayMealLocation(saved.location, 'ar')).toBe('غير محدد');
  });

  it('preserves explicit home and away choices, and does not classify a named shortcut without a choice', () => {
    expect(resolveMealCaptureLocation(null, { type: 'category', category: 'home' }, 'ar')).toEqual({ location: 'في المنزل', locationCategory: 'home' });
    expect(resolveMealCaptureLocation(null, { type: 'category', category: 'away' }, 'ar')).toEqual({ location: 'خارج المنزل', locationCategory: 'away' });
    expect(resolveMealCaptureLocation(null, { type: 'suggested', location: 'Café Atlas' }, 'ar')).toEqual({ location: 'Café Atlas' });
  });

  it('preserves original locations during unrelated edits, without rewriting historical placeholders', () => {
    const away = { location: 'Café Atlas', locationCategory: 'restaurant' as const };
    const legacy = { location: 'Non précisé', locationCategory: 'home' as const };
    expect(resolveMealCaptureLocation(away, null, 'ar')).toEqual(away);
    expect(resolveMealCaptureLocation(legacy, { type: 'category', category: 'away' }, 'ar')).toEqual(legacy);
    expect(displayMealLocation(legacy.location, 'ar')).toBe('غير محدد');
  });

  it('counts only observed categories and keeps missing and unclassified locations separate', () => {
    expect(summarizeMealLocations([
      { location: 'في المنزل', locationCategory: 'home' },
      { location: 'Café Atlas', locationCategory: 'cafe' },
      { location: 'خارج المنزل', locationCategory: 'away' },
      { location: '  غير   محدد ', locationCategory: 'home' },
      { location: '' },
      { location: 'المكتب' },
      { location: 'NOT SPECIFIED', locationCategory: 'restaurant' },
    ])).toEqual({ home: 1, away: 2, unknown: 4 });
  });
});
