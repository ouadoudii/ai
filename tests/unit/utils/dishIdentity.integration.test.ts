import { describe, expect, it } from 'vitest';
import type { FoodMoment } from '../../../src/types';
import { deriveRecurringMealMemory } from '../../../src/recurringMealMemory';
import { derivePersonalMealRotation } from '../../../src/personalMealRotation';
import { derivePinnedMeals } from '../../../src/pinnedMeals';
import { deriveWeekdayMealShortcut } from '../../../src/weekdayMealShortcut';
import { getLatestRepeatMeal } from '../../../src/utils/latestRepeatMeal';
import { deriveMealFrequencyInsight } from '../../../src/utils/mealFrequencyInsight';
import { getMealVarietyInsight } from '../../../src/utils/mealVariety';
import { getRecurringMeals } from '../../../src/utils/recurringMeals';
import { getRepeatCandidates, getFavoriteRepeatCandidates, repeatMeal } from '../../../src/utils/repeatMeal';

const moment = (id: string, title: string, createdAt: number, fields: Partial<FoodMoment> = {}): FoodMoment => ({
  id, title, createdAt, category: 'lunch', label: '', date: '2026-11-29', time: '12:30',
  tags: [], location: '', imageUrl: '', isFavorite: true, ...fields,
});

const catalog = { kind: 'catalog', id: 'shakshuka' } as const;
const ar = moment('shakshuka-ar', 'شكشوكة', 1, { mealSelection: catalog });
const en = moment('shakshuka-en', 'Shakshuka', 2, { mealSelection: catalog, category: 'breakfast' });
const legacy = [moment('legacy-a', 'طاجين Alba café', 5), moment('legacy-b', 'طاجين ALBA café', 6)];
const neutral = (['own-photo', 'unlisted'] as const).flatMap((kind, index) => [0, 1, 2].map(number =>
  moment(`${kind}-${number}`, kind === 'own-photo' ? 'Meal with my photo' : 'وجبة أخرى', 12 + index * 3 + number, {
    mealSelection: { kind },
  })));
const unknown = moment('unknown', 'Shakshuka', 20, { mealSelection: { kind: 'catalog', id: 'not-in-current-catalog' } });

describe('dish identity consumers', () => {
  it('treats AR and EN Shakshuka as one known dish without merging it into user-typed legacy or generic titles', () => {
    const legacySameTitle = moment('legacy-shakshuka', 'Shakshuka', 8);
    const trace = [ar, en, ...legacy, ...neutral, unknown, legacySameTitle];
    expect(getRecurringMeals(trace)).toEqual([
      { title: 'طاجين ALBA café', count: 2, latestCreatedAt: 6 },
      { title: 'Shakshuka', count: 2, latestCreatedAt: 2 },
    ]);
    expect(deriveRecurringMealMemory(trace)).toMatchObject([
      { key: 'طاجين alba café', occurrenceCount: 2, displayTitle: 'طاجين ALBA café' },
      { key: 'catalog:shakshuka', occurrenceCount: 2, displayTitle: 'Shakshuka' },
    ]);
    expect(getMealVarietyInsight(trace, 10, 5)).toEqual({ mealCount: 5, distinctMealCount: 3, distinctRatio: 3 / 5 });
    expect(getMealVarietyInsight(trace)).toBeNull();
    expect(getMealVarietyInsight(trace, 2, 2)).toEqual({ mealCount: 2, distinctMealCount: 2, distinctRatio: 1 });
  });

  it('keeps clear unknown observations out of known shortcuts, but does not erase ordinary names that resemble placeholders', () => {
    const third = moment('third', 'شكشوكة', 3, { mealSelection: catalog });
    const legacyPlaceholderSpelling = moment('legacy-note', 'Another meal', 4);
    const trace = [ar, en, ...neutral, unknown];
    expect(deriveMealFrequencyInsight(trace, '2026-11-29')).toBeNull();
    expect(deriveMealFrequencyInsight([third, ...trace], '2026-11-29')).toMatchObject({ count: 3 });
    expect(getRepeatCandidates(trace).map(item => item.id)).toEqual([en.id]);
    expect(getFavoriteRepeatCandidates(trace).map(item => item.id)).toEqual([en.id]);
    expect(getLatestRepeatMeal(trace)?.id).toBe(en.id);
    expect(getLatestRepeatMeal([...trace, legacyPlaceholderSpelling])?.id).toBe(legacyPlaceholderSpelling.id);
    expect(derivePinnedMeals(trace, [unknown.id, neutral[0].id, en.id, ar.id]).map(item => item.id)).toEqual([en.id]);
    expect(derivePersonalMealRotation([ar, ...neutral, ...legacy], 'lunch')).toBeNull();
    const weekly = neutral.slice(0, 3).map((entry, index) => ({ ...entry, date: `2026-11-${String(1 + index * 7).padStart(2, '0')}` }));
    expect(deriveWeekdayMealShortcut(weekly, '2026-11-29', 'lunch')).toBeNull();
  });

  it('preserves provenance in low-level copies without persisting large bundled stock pixels', () => {
    const time = new Date(2026, 10, 30, 13, 10);
    const repeated = repeatMeal({ ...ar, imageUrl: 'data:image/webp;base64,stock', mealFullness: 'very-full' }, time);
    expect(repeated).toMatchObject({ mealSelection: catalog, imageUrl: '', time: '13:10', date: '2026-11-30' });
    expect(repeated.mealFullness).toBeUndefined();
    expect(getRecurringMeals([ar, repeated])).toMatchObject([{ count: 2 }]);
    const notListedCopy = repeatMeal(neutral[3], time);
    expect(notListedCopy.mealSelection).toEqual({ kind: 'unlisted' });
    expect(getRecurringMeals([neutral[3], notListedCopy])).toEqual([]);
    expect(repeatMeal(legacy[0], time)).not.toHaveProperty('mealSelection');
  });
});
