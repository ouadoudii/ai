import { describe, expect, it } from 'vitest';
import { loadFoodDialectDataset } from '../benchmarks/food-dialects/dataset';
import { validateDataset, type Fixture, type Prediction } from '../benchmarks/food-dialects/contract';
import { adaptDeterministicItem, deterministicPrediction } from '../benchmarks/food-dialects/deterministic';
import { readPredictionSnapshot } from '../benchmarks/food-dialects/predictions';
import { scoreFixtures } from '../benchmarks/food-dialects/score';

const sample: Fixture = {
  id: 'moroccan-001', dialect: 'moroccan', scenario: 'correction', text: 'كلّيت جوج بيضات، ماشي خبز',
  expected: { intent: 'meal_log', confidence: 'high',
    slots: [{ slot: 'breakfast', foods: [{ food: 'بيض', quantity: { value: 2, unit: 'piece' } }] }],
    excludedFoods: ['خبز'] },
};
const abstain: Fixture = {
  id: 'moroccan-002', dialect: 'moroccan', scenario: 'confidence', text: 'ما متأكدش واش كلّيت',
  expected: { intent: 'low_confidence', confidence: 'abstain', slots: [], excludedFoods: [] },
};

describe('food dialect benchmark data contract', () => {
  it('loads the versioned synthetic set and enforces coverage by dialect and scenario', () => {
    const { fixtures } = loadFoodDialectDataset();
    const report = scoreFixtures(fixtures, deterministicPrediction);
    expect(fixtures).toHaveLength(500);
    expect(Object.values(report.byDialectAndScenario)).toHaveLength(36);
    for (const group of Object.values(report.byDialectAndScenario)) expect(group.cases).toBeGreaterThanOrEqual(5);
    expect(report.overall.foodRecall.total).toBeGreaterThan(0);
    expect(report.overall.mealDecision.total).toBe(500);
    expect(report.overall.confidence).toEqual({ correct: 0, total: 0, rate: null });
  });

  it('rejects repeated prompts, PII-like identifiers and incoherent intent labels', () => {
    expect(() => validateDataset([sample, { ...sample, id: 'moroccan-003', text: 'كليت جوج بيضات ماشي خبز!' }], 2)).toThrow(/duplicate text/u);
    expect(() => validateDataset([{ ...sample, text: 'رسالة إلى person@example.com' }], 1)).toThrow(/private identifier/u);
    expect(() => validateDataset([{ ...sample, text: 'رقم ٠٧١٢٣٤٥٦٧٨' }], 1)).toThrow(/private identifier/u);
    expect(() => validateDataset([{ ...sample, expected: { ...sample.expected, intent: 'no_meal' } }], 1)).toThrow(/intent\/slot/u);
    expect(() => validateDataset([{ ...sample, expected: { ...sample.expected, excludedFoods: ['بيض'] } }], 1)).toThrow(/overlap/u);
  });
});

describe('food dialect benchmark scoring', () => {
  it('keeps precision, recall, quantity, denied foods and confidence independently measurable', () => {
    const p: Prediction = {
      slots: [{ slot: 'breakfast', foods: [{ food: 'بيض', quantity: { value: 1, unit: 'piece' } }, { food: 'خبز' }] }],
      confidence: 'high', inputPreserved: false,
    };
    const result = scoreFixtures([sample, abstain], c => c.id === sample.id ? p : { slots: [] }).overall;
    expect(result.foodPrecision).toMatchObject({ correct: 1, total: 2, rate: 0.5 });
    expect(result.foodRecall).toMatchObject({ correct: 1, total: 1, rate: 1 });
    expect(result.explicitQuantity).toMatchObject({ correct: 0, total: 1, rate: 0 });
    expect(result.quantityClaimPrecision).toMatchObject({ correct: 0, total: 1, rate: 0 });
    expect(result.excludedFoodAvoidance).toMatchObject({ correct: 0, total: 1, rate: 0 });
    expect(result.mealDecision).toMatchObject({ correct: 2, total: 2, rate: 1 });
    expect(result.intentSafeAbstention).toMatchObject({ correct: 1, total: 1 });
    expect(result.confidence).toMatchObject({ correct: 1, total: 1 });
    expect(result.inputPreservation).toMatchObject({ correct: 0, total: 1 });
  });

  it('does not give repeated guesses or swapped slots extra credit', () => {
    const x: Fixture = { ...sample, scenario: 'integrity', expected: { ...sample.expected,
      slots: [{ slot: 'breakfast', foods: [{ food: 'بيض' }] }, { slot: 'lunch', foods: [{ food: 'خبز' }] }],
      excludedFoods: [],
    } };
    const r = scoreFixtures([x], () => ({ slots: [{ slot: 'dinner', foods: [{ food: 'بيض' }, { food: 'بيض' }, { food: 'خبز' }] }] })).overall;
    expect(r.foodPrecision).toMatchObject({ correct: 2, total: 3 });
    expect(r.foodRecall).toMatchObject({ correct: 2, total: 2 });
    expect(r.preciseSlotAndFood).toMatchObject({ correct: 0, total: 1 });
    expect(r.integrity).toMatchObject({ correct: 0, total: 1 });
  });

  it('does not accept a split duplicate meal as one correct slot', () => {
    const x: Fixture = { ...sample, scenario: 'integrity', expected: { ...sample.expected,
      slots: [{ slot: 'lunch', foods: [{ food: 'بيض' }, { food: 'خبز' }] }], excludedFoods: [],
    } };
    const r = scoreFixtures([x], () => ({ slots: [
      { slot: 'lunch', foods: [{ food: 'بيض' }] }, { slot: 'lunch', foods: [{ food: 'خبز' }] },
    ] })).overall;
    expect(r.foodRecall).toMatchObject({ correct: 2, total: 2 });
    expect(r.preciseSlotAndFood.correct).toBe(0);
    expect(r.integrity.correct).toBe(0);
  });

  it('rejects cherry-picked, renamed or wrong-version predictions and measures supplied confidence', () => {
    const raw = { version: 'rhythm-food-dialects-v1', fixtureSha256: 'test-digest', evaluator: 'snapshot-1',
      predictions: [{ id: sample.id, slots: sample.expected.slots, confidence: 'high' },
        { id: abstain.id, slots: [], confidence: 'abstain' }] };
    const snap = readPredictionSnapshot(raw, 'test-digest', [sample, abstain]);
    expect(scoreFixtures([sample, abstain], c => snap.predictions.get(c.id)!).overall.confidence).toEqual({
      correct: 2, total: 2, rate: 1,
    });
    expect(() => readPredictionSnapshot(raw, 'other-digest', [sample, abstain])).toThrow(/metadata/u);
    expect(() => readPredictionSnapshot({ ...raw, predictions: [raw.predictions[0]] }, 'test-digest', [sample, abstain])).toThrow(/count/u);
    expect(() => readPredictionSnapshot({ ...raw, predictions: [raw.predictions[0], raw.predictions[0]] },
      'test-digest', [sample, abstain])).toThrow(/ID/u);
  });

  it('adapts emitted quantities only, with no guessed exact weights', () => {
    expect(adaptDeterministicItem('جوج بيض مسلوق')).toEqual({ food: 'بيض مسلوق', quantity: { value: 2, unit: 'piece' } });
    expect(adaptDeterministicItem('١٥٠ غرام أرز')).toEqual({ food: 'أرز', quantity: { value: 150, unit: 'gram' } });
    expect(adaptDeterministicItem('كوب ماء')).toEqual({ food: 'ماء', quantity: { value: 1, unit: 'cup' } });
    expect(adaptDeterministicItem('2 ماء')).toEqual({ food: 'ماء', quantity: { value: 2, unit: 'count' } });
    expect(adaptDeterministicItem('طبق فواكه')).toEqual({ food: 'طبق فواكه' });
    expect(adaptDeterministicItem('دجاج مشوي')).toEqual({ food: 'دجاج مشوي' });
    expect(adaptDeterministicItem('خبز بالجبن')).toEqual({ food: 'خبز بالجبن' });
  });
});
