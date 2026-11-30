import { dialects, normalize, scenarios, type Fixture, type Food, type Prediction, type Slot } from './contract';

export type Tally = { correct: number; total: number };
type Bucket = {
  cases: number;
  foodPrecision: Tally;
  foodRecall: Tally;
  mealDecision: Tally;
  preciseSlotAndFood: Tally;
  explicitQuantity: Tally;
  quantityClaimPrecision: Tally;
  excludedFoodAvoidance: Tally;
  intentSafeAbstention: Tally;
  confidence: Tally;
  inputPreservation: Tally;
  integrity: Tally;
};
const count = (): Tally => ({ correct: 0, total: 0 });
const bucket = (): Bucket => ({
  cases: 0, foodPrecision: count(), foodRecall: count(), mealDecision: count(),
  preciseSlotAndFood: count(), explicitQuantity: count(), quantityClaimPrecision: count(),
  excludedFoodAvoidance: count(), intentSafeAbstention: count(), confidence: count(),
  inputPreservation: count(), integrity: count(),
});
const add = (t: Tally, correct: boolean) => { t.total++; if (correct) t.correct++; };
const sameFood = (a: Food, b: Food) => normalize(a.food) === normalize(b.food);
const sameQuantity = (a: Food, b: Food) => a.quantity !== undefined && b.quantity !== undefined
  && a.quantity.unit === b.quantity.unit && Math.abs(a.quantity.value - b.quantity.value) < 0.00001;
const key = (s: Slot, f: Food) => s.slot + ':' + normalize(f.food);

function match<T, U>(left: T[], right: U[], equality: (a: T, b: U) => boolean): Array<U | undefined> {
  const used = new Set<number>();
  return left.map(a => {
    const i = right.findIndex((b, index) => !used.has(index) && equality(a, b));
    if (i === -1) return undefined;
    used.add(i);
    return right[i];
  });
}

export function mark(b: Bucket, sample: Fixture, prediction: Prediction) {
  const expected = sample.expected;
  const wanted = expected.slots.flatMap(slot => slot.foods.map(food => ({ slot, food })));
  const got = prediction.slots.flatMap(slot => slot.foods.map(food => ({ slot, food })));
  const w = wanted.map(x => x.food), g = got.map(x => x.food);
  const global = match(g, w, sameFood);
  const exact = match(got, wanted, (a, b) => key(a.slot, a.food) === key(b.slot, b.food));
  const pairedQuantities = match(wanted, got, (a, b) => key(a.slot, a.food) === key(b.slot, b.food));
  const distinctSlots = new Set(prediction.slots.map(s => s.slot)).size === prediction.slots.length;
  b.cases++;
  for (const hit of global) add(b.foodPrecision, Boolean(hit));
  for (const hit of match(w, g, sameFood)) add(b.foodRecall, Boolean(hit));
  add(b.mealDecision, (g.length > 0) === (w.length > 0));
  add(b.preciseSlotAndFood, distinctSlots && exact.every(Boolean) && got.length === wanted.length);
  for (const [i, item] of wanted.entries()) {
    if (item.food.quantity) {
      const hit = pairedQuantities[i];
      add(b.explicitQuantity, !!hit && sameQuantity(item.food, hit.food));
    }
  }
  for (const [i, item] of got.entries()) {
    if (item.food.quantity) {
      const hit = exact[i];
      // Tally success when a quantity claim is supported by the exact annotated slot/food/value/unit.
      add(b.quantityClaimPrecision, Boolean(hit && sameQuantity(hit.food, item.food)));
    }
  }
  if (expected.excludedFoods.length) {
    const denied = new Set(expected.excludedFoods.map(normalize));
    add(b.excludedFoodAvoidance, g.every(f => !denied.has(normalize(f.food))));
  }
  if (expected.intent !== 'meal_log' && !w.length) add(b.intentSafeAbstention, g.length === 0);
  if (prediction.confidence !== undefined) add(b.confidence, prediction.confidence === expected.confidence);
  if (prediction.inputPreserved !== undefined) add(b.inputPreservation, prediction.inputPreserved);
  if (sample.scenario === 'integrity') {
    const keys = got.map(x => key(x.slot, x.food));
    add(b.integrity, distinctSlots && new Set(keys).size === keys.length && exact.every(Boolean)
      && got.length === wanted.length && prediction.inputPreserved !== false);
  }
}

type Metric = Exclude<keyof Bucket, 'cases'>;
type MetricResult = Tally & { rate: number | null };

function display(b: Bucket): { cases: number } & Record<Metric, MetricResult> {
  const { cases, ...tallies } = b;
  const rates = Object.fromEntries(Object.entries(tallies).map(([name, t]) => [
    name,
    { ...t, rate: t.total ? Number((t.correct / t.total).toFixed(4)) : null },
  ])) as Record<Metric, MetricResult>;
  return { cases, ...rates };
}

export function scoreFixtures(cases: Fixture[], predict: (c: Fixture) => Prediction) {
  const overall = bucket();
  const byDialect = new Map(dialects.map(d => [d, bucket()]));
  const byScenario = new Map(scenarios.map(s => [s, bucket()]));
  const byDialectAndScenario = new Map(dialects.flatMap(d => scenarios.map(s => [d + '/' + s, bucket()] as const)));
  for (const sample of cases) {
    const p = predict(sample);
    mark(overall, sample, p);
    mark(byDialect.get(sample.dialect)!, sample, p);
    mark(byScenario.get(sample.scenario)!, sample, p);
    mark(byDialectAndScenario.get(sample.dialect + '/' + sample.scenario)!, sample, p);
  }
  const summarize = <K extends string>(b: Map<K, Bucket>) => Object.fromEntries(Array.from(b, ([k, v]) => [k, display(v)]));
  return { overall: display(overall), byDialect: summarize(byDialect), byScenario: summarize(byScenario),
    byDialectAndScenario: summarize(byDialectAndScenario) };
}
