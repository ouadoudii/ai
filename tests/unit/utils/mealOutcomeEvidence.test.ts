import { describe, expect, it } from 'vitest';
import type { FoodMoment } from '../../../src/types';
import { localizeMealOutcome, summarizeMealOutcome } from '../../../src/utils/mealOutcomeEvidence';
import { buildPatternInsights } from '../../../src/utils/patternInsights';
import { localizePatternInsight } from '../../../src/utils/patternInsightLocalization';
import { buildTodayPriorities } from '../../../src/utils/todayPriorities';

const meal = (id: string, extra: Partial<FoodMoment> = {}): FoodMoment => ({
  id, title: 'وجبة', label: '', category: 'snack', date: '2026-11-30', time: '', location: '', imageUrl: '', tags: [],
  createdAt: 100, ...extra,
});
const pace = (id: string, energyAfter?: FoodMoment['energyAfter']) => meal(id, { eatingPace: 'rushed', energyAfter });
const context = (id: string, fullnessLevel?: number, distraction: FoodMoment['distraction'] = 'screen') => meal(id, { distraction, fullnessLevel });

describe('same-meal paired outcome evidence', () => {
  it('retains only known rushed outcomes and counts sluggish, not heavy, as the target', () => {
    const records = [
      pace('sluggish', 'sluggish'), pace('heavy', 'heavy'), pace('neutral', 'neutral'), pace('energized', 'energized'),
      pace('missing'), pace('unknown', 'unrecognized' as FoodMoment['energyAfter']),
      meal('mood-only', { eatingPace: 'rushed', mood: 'energized' }),
      meal('outcome-only', { energyAfter: 'sluggish' }),
      meal('different-pace', { eatingPace: 'moderate', energyAfter: 'sluggish' }),
      pace('moment-1', 'sluggish'), { ...pace('seeded', 'sluggish'), tags: ['sample'] },
    ];
    const before = structuredClone(records);
    expect(summarizeMealOutcome(records, 'pace-energy')).toEqual({ pairedMeals: 4, targetMeals: 1 });
    expect(records).toEqual(before);
  });

  it('requires a known context and a finite fullness score of 1–5 without guessing from other fields', () => {
    const records = [
      context('screen', 4, 'screen'), context('work', 1, 'work'), context('social', 3.5, 'social'),
      context('mindful', 5, 'mindful'), context('unknown-context', 5, 'unrecognized' as FoodMoment['distraction']),
      context('zero', 0), context('negative', -1), context('impossible', 6), context('nan', NaN),
      context('infinite', Infinity), context('string-number', '4' as unknown as number),
      { ...context('category-is-not-numeric'), mealFullness: 'very-full' as const, hungerLevel: 4 },
      context('missing'),
    ];
    expect(summarizeMealOutcome(records, 'distraction-fullness')).toEqual({ pairedMeals: 3, targetMeals: 1 });
  });

  it('does not combine partial entries or count duplicate or conflicting meal IDs', () => {
    const same = pace('duplicate', 'sluggish');
    const records = [
      same, { ...same, createdAt: 900 },
      pace('split'), meal('split', { energyAfter: 'sluggish' }),
      pace('conflicting-outcome', 'heavy'), pace('conflicting-outcome', 'sluggish'),
      pace('conflicting-context', 'sluggish'), meal('conflicting-context', { eatingPace: 'slow', energyAfter: 'sluggish' }),
      pace(' ', 'sluggish'),
    ];
    expect(summarizeMealOutcome(records, 'pace-energy')).toEqual({ pairedMeals: 1, targetMeals: 1 });
    expect(summarizeMealOutcome([...records].reverse(), 'pace-energy')).toEqual({ pairedMeals: 1, targetMeals: 1 });
  });

  it('needs two pairs and shares honest AR/EN text and exact counts when a valid zero or nonzero is shown', () => {
    const onePair = [pace('known', 'sluggish'), pace('unknown'), context('known-context', 2), context('unknown-context')];
    expect(buildPatternInsights(onePair, [])).toMatchObject([{ id: 'learning', waitingForMealPairs: true }]);
    expect(buildTodayPriorities(onePair, [], 'ar')).toEqual([]);
    const enough = [...onePair, pace('second', 'neutral'), context('second-context', 3, 'social')];
    const insights = buildPatternInsights(enough, []);
    expect(insights.map(item => [item.id, item.evidenceCount, item.mealOutcome?.targetMeals])).toEqual([
      ['pace-energy', 2, 1], ['distraction-fullness', 2, 0],
    ]);
    for (const language of ['ar', 'en'] as const) {
      const priorities = buildTodayPriorities(enough, [], language);
      expect(priorities.map(item => item.body)).toEqual(insights.map(item => localizePatternInsight(item, language).observation));
      expect(priorities[1].body).toContain(language === 'ar' ? '0 من أصل 2' : '0 of 2');
      expect(priorities[0].body).toContain(language === 'ar' ? '1 من أصل 2' : '1 of 2');
      expect(priorities[0].evidence).not.toMatch(/pattern|نمط/);
      expect(priorities[0].body).toContain(language === 'ar' ? 'لا تثبت علاقة سببية' : 'do not establish cause and effect');
    }
    expect(localizeMealOutcome('pace-energy', { pairedMeals: 2, targetMeals: 0 }, 'en').observation).toContain('0 of 2');
  });

  it('never says meals occurred across days merely because several valid meals were on one date', () => {
    const meals = Array.from({ length: 7 }, (_value, index) => pace(`single-date-${index}`, 'neutral'));
    const priorities = buildTodayPriorities(meals, [], 'en');
    expect(priorities[0]).toMatchObject({ evidence: 'Meals with both answers' });
    expect(priorities[0].body).toContain('0 of 7');
    expect(priorities[0].evidence).not.toMatch(/pattern|days/);
  });

});
