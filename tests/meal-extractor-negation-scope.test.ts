import { describe, expect, it } from 'vitest';
import { extractMealItemsDeterministic, withoutPlannedMeals } from '../api/meal-extractor';
import { mealIntentCases } from './support/meal-intent-cases';

describe('multilingual negation clause scope', () => {
  it.each([
    ['I did not eat eggs but bread', ['خبز'], ['بيض']],
    ["je n'ai pas mangé des oeufs mais pain", ['خبز'], ['بيض']],
    ['ما كليتش بيض ولكن خبز', ['خبز'], ['بيض']],
    ['ما كليتش بيض بس شربت شاي', ['شاي'], ['بيض']],
  ])('stops negation at a contrast boundary: %s', (speech, included, excluded) => {
    const result = extractMealItemsDeterministic(speech);
    expect(result.mealDetected).toBe(true);
    for (const item of included) expect(result.mealItems).toContain(item);
    for (const item of excluded) expect(result.mealItems).not.toContain(item);
  });

  it('keeps coordinated foods inside the same negated clause excluded', () => {
    const result = extractMealItemsDeterministic('I did not eat eggs or bread but tea');
    expect(result.mealItems).toContain('شاي');
    expect(result.mealItems).not.toContain('بيض');
    expect(result.mealItems).not.toContain('خبز');
  });

  it('recognizes attached wa-lam denial and retains a subsequent positive drink', () => {
    const result = extractMealItemsDeterministic('أكلت خبز ولم أشرب قهوة وشربت شاي');
    expect(result.mealDetected).toBe(true);
    expect(result.mealItems).toContain('خبز');
    expect(result.mealItems).toContain('شاي');
    expect(result.mealItems).not.toContain('قهوة');
  });

  it('preserves existing positive-verb recovery after a negated clause', () => {
    const result = extractMealItemsDeterministic('ما كليتش خبز وشربت قهوة');
    expect(result.mealItems).toContain('قهوة');
    expect(result.mealItems).not.toContain('خبز');
  });
});

describe('deterministic meal capture intent', () => {
  it('excludes attached Egyptian and Levantine future markers while retaining actual consumption', () => {
    expect(withoutPlannedMeals('هاكل خبز')).toBe('');
    expect(withoutPlannedMeals('هشرب قهوة')).toBe('');
    expect(withoutPlannedMeals('حآكل كبسة دجاج')).toBe('');
    expect(withoutPlannedMeals('الفطور أكلت بيض وهشرب قهوة').trim()).toBe('الفطور أكلت بيض');
    expect(extractMealItemsDeterministic('أكلت خبز').mealItems).toEqual(['خبز']);
  });
  it('recognizes normalized first-person Arabic future eating without discarding real consumption', () => {
    expect(withoutPlannedMeals('راح آكل خبز')).toBe('');
    expect(withoutPlannedMeals('سوف آكل بيض')).toBe('');
    expect(withoutPlannedMeals('رح آكل كبسة دجاج')).toBe('');
    expect(withoutPlannedMeals('رح أشرب قهوة')).toBe('');
    expect(withoutPlannedMeals('غادي ناكل خبز')).toBe('');
    expect(withoutPlannedMeals('فالفطور كليت جوج بيض وراح آكل خبز').trim()).toBe('فالفطور كليت جوج بيض');
    expect(extractMealItemsDeterministic('أكلت خبز').mealItems).toEqual(['خبز']);
  });
  it('does not restart capture at a French verb preceded by pas', () => {
    expect(withoutPlannedMeals("je vais manger du pain mais je n'ai pas mangé des oeufs")).toBe('');
    expect(withoutPlannedMeals("je vais boire du thé mais je n'ai pas bu de café")).toBe('');
    expect(withoutPlannedMeals("je vais manger du pain mais j'ai mangé des oeufs")).toContain('mangé des oeufs');
  });
  it.each(mealIntentCases)('handles $name', ({ transcript, items, category }) => {
    const result = extractMealItemsDeterministic(transcript);
    expect(result.mealDetected).toBe(items.length > 0);
    expect(result.mealItems).toEqual(items);
    expect(result.mealContext).toBe(items.length ? transcript : '');
    if (category) expect(result.mealCategory).toBe(category);
  });
});
