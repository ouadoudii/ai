import { describe, expect, it } from 'vitest';
import { extractMealItemsDeterministic } from '../../api/meal-extractor';
import {
  getSingleRegionalMeal, identifyRegionalMeals, materialPortionQuestion, regionalExtractionInput,
} from '../../src/domain/regional-meal-knowledge';

describe('grounded regional dish names and portions', () => {
  it.each([
    ['تغديت نص طبق طاجين دجاج بالزيتون مع خبز', 'tajine', 'طاجين دجاج بالزيتون', 'نص طبق', .5, 'plate'],
    ['أكلت ١٥٠ غرام من كسكس بالخضار', 'couscous', 'كسكس بالخضار', '١٥٠ غرام', 150, 'gram'],
    ['أكلت نص طبق كبسة دجاج', 'kabsa', 'كبسة دجاج', 'نص طبق', .5, 'plate'],
    ['j ai mangé un demi plat de koshary بلا شطة', 'koshari', 'كشري', 'un demi plat', .5, 'plate'],
    ['أكلت نصف طبق منسف بالجميد', 'mansaf', 'منسف بالجميد', 'نصف طبق', .5, 'plate'],
  ])('uses an explicit attached portion in %s', (text, id, label, source, value, unit) => {
    const meal = getSingleRegionalMeal(text);
    expect(meal).toMatchObject({ id, label, portion: { status: 'explicit', text: source, value, unit } });
    expect(meal && materialPortionQuestion(meal, text, 'ar')).toBe('');
    const extracted = extractMealItemsDeterministic(text);
    expect(extracted.mealItems[0]).toBe(source + ' ' + label);
    expect(extracted.mealContext).toBe(text);
    expect(JSON.stringify(meal)).not.toMatch(/calorie|proteinGrams|estimatedGrams/iu);
  });

  it('does not copy a dish amount or component to a second item', () => {
    const text = 'تغديت نص طبق طاجين دجاج بالزيتون مع خبز';
    const result = extractMealItemsDeterministic(text);
    expect(result.mealItems).toEqual(['نص طبق طاجين دجاج بالزيتون', 'خبز']);
    expect(regionalExtractionInput(text).unclaimed).not.toContain('نص');
  });

  it('does not infer oil, bread, rice, or a household vessel from the dish name or neighboring number', () => {
    const text = 'أكلت كبسة دجاج، الخبز كان قطعتين بلا زيت';
    const meal = getSingleRegionalMeal(text);
    expect(meal).toMatchObject({ label: 'كبسة دجاج', portion: { status: 'missing' } });
    expect(extractMealItemsDeterministic(text).mealItems).toEqual(['كبسة دجاج', 'خبز']);
    const q = meal && materialPortionQuestion(meal, text, 'ar');
    expect(q).toMatch(/شحال/u);
    expect(q).not.toMatch(/خبز|زيت|دجاج/u);
    expect(q?.match(/؟/gu)).toHaveLength(1);
  });

  it('uses reviewed variants only when explicitly stated, including mixed script', () => {
    const text = 'كليت tajine djaj avec citron confit';
    expect(getSingleRegionalMeal(text)).toMatchObject({
      label: 'طاجين دجاج بالليمون المصير', originalDish: 'tajine djaj avec citron confit', portion: { status: 'missing' },
    });
    expect(extractMealItemsDeterministic('أكلت طاجين').mealItems).toEqual(['طاجين']);
    expect(extractMealItemsDeterministic('أكلت منسف').mealItems).toEqual(['منسف']);
  });

  it.each(['أكلت كشري بس مش فاكر الكمية', 'أكلت كشري، بس مش فاكر الكمية', 'أكلت كشري شوية'])('keeps uncertain amounts uncertain without asking again: %s', text => {
    const m = getSingleRegionalMeal(text);
    expect(m?.portion).toMatchObject({ status: 'uncertain' });
    expect(m?.portion).not.toHaveProperty('value');
    expect(m && materialPortionQuestion(m, text, 'ar')).toBe('');
  });

  it('does not log rejected or planned regional dishes', () => {
    for (const text of ['ما أكلت كبسة ولا منسف', 'بغيت طاجين غدا', 'غادي ناكل كسكس', 'ماشي كشري']) {
      expect(identifyRegionalMeals(text)).toEqual([]);
      expect(extractMealItemsDeterministic(text).mealItems).toEqual([]);
    }
    const correction = 'ماشي كبسة دجاج، أكلت كبسة لحم';
    expect(extractMealItemsDeterministic(correction).mealItems).toEqual(['كبسة لحم']);
  });

  it('does not treat a future, shared, hearsay, recipe, uncertain intake or rejected food as this user’s meal', () => {
    for (const text of ['أمي أكلت نص طبق كشري وأنا ما كلتش حاجة', 'I will eat two plates of kabsa',
      'غدا سأكل طبق منسف', 'مش فاكر إذا أكلت نص طبق كشري', 'عايز وصفة كشري', 'شاركنا طبق كبسة',
      'شنو الوصفة ديال طاجين الدجاج والزيتون؟', 'قلت كبسة لحم، أقصد كبسة دجاج، هذا غداي']) {
      if (text.startsWith('قلت')) expect(extractMealItemsDeterministic(text).mealItems).toEqual(['كبسة دجاج']);
      else expect(identifyRegionalMeals(text)).toEqual([]);
    }
    expect(extractMealItemsDeterministic('اليوم مش أكلت كشري، أكلت خبز وجبن').mealItems).toEqual(['خبز', 'جبن']);
    expect(extractMealItemsDeterministic('Lunch كان tajine djaj, pas tajine l7em.').mealItems).toEqual(['طاجين دجاج']);
  });

  it('does not cross punctuation into a second food and respects corrected or unknown servings', () => {
    expect(extractMealItemsDeterministic('أكلت كبسة، دجاج على العشا').mealItems).toEqual(['كبسة', 'دجاج']);
    expect(getSingleRegionalMeal('أكلت صحن كشري، لا نص صحن')?.portion).toMatchObject({ status: 'explicit', value: .5, unit: 'plate' });
    expect(getSingleRegionalMeal('أكلت كشري، نص طبق')?.portion).toMatchObject({ status: 'explicit', value: .5, unit: 'plate' });
    for (const text of ['أكلت كشري، الكمية مجهولة', 'أكلت كشري، ما وزنتش']) {
      const m = getSingleRegionalMeal(text);
      expect(m?.portion.status).toBe('uncertain');
      expect(m && materialPortionQuestion(m, text, 'ar')).toBe('');
    }
  });

  it('does not redirect a whole day or multi-meal voice note into single-meal review', () => {
    const day = 'أكلت منسف ونمت 7 ساعات';
    const meal = getSingleRegionalMeal(day);
    expect(meal?.portion.status).toBe('missing');
    expect(meal && materialPortionQuestion(meal, day, 'ar')).toBe('');
    expect(getSingleRegionalMeal('تغديت منسف وتعشيت كشري')).toBeNull();
    for (const text of ['I had couscous for lunch and ate bread for dinner', 'تغديت كسكس والعشاء خبز', 'أكلت منسف وصحيت تعبان']) {
      const m = getSingleRegionalMeal(text);
      expect(m && materialPortionQuestion(m, text, 'ar')).toBe('');
    }
  });
});
