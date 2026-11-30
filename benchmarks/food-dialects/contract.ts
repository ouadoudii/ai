export const dialects = ['moroccan', 'egyptian', 'gulf_saudi', 'levantine', 'msa', 'arabizi_mixed'] as const;
export const scenarios = ['extraction', 'quantity', 'correction', 'negation', 'confidence', 'integrity'] as const;
export const mealSlots = ['breakfast', 'lunch', 'dinner', 'snack', 'unspecified'] as const;
const intents = ['meal_log', 'no_meal', 'low_confidence', 'non_meal'] as const;
const confidenceValues = ['high', 'low', 'abstain'] as const;

export type Dialect = typeof dialects[number];
export type Scenario = typeof scenarios[number];
export type MealSlot = typeof mealSlots[number];
export type Intent = typeof intents[number];
export type Confidence = typeof confidenceValues[number];
export type Quantity = { value: number; unit: string };
export type Food = { food: string; quantity?: Quantity };
export type Slot = { slot: MealSlot; foods: Food[] };
export type Fixture = {
  id: string;
  dialect: Dialect;
  scenario: Scenario;
  text: string;
  expected: { intent: Intent; confidence: Confidence; slots: Slot[]; excludedFoods: string[] };
  provenance?: 'synthetic_author_unreviewed';
};
export type Prediction = {
  slots: Slot[];
  confidence?: Confidence;
  // Set only when actually observed in the extraction/transport.
  inputPreserved?: boolean;
};

const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const has = <T extends string>(list: readonly T[], x: unknown): x is T => typeof x === 'string' && list.includes(x as T);
const str = (x: unknown, max: number): x is string => typeof x === 'string' && x.trim() === x && x.length > 0 && x.length <= max;
export const normalize = (x: string) => x.normalize('NFKC').toLowerCase()
  .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/gu, '')
  .replace(/[أإآٱ]/gu, 'ا').replace(/ى/gu, 'ي')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const unique = (xs: string[]) => new Set(xs).size === xs.length;
const check = (ok: unknown, id: string, field: string): void => { if (!ok) throw new Error(id + ': invalid ' + field); };

export function validateDataset(input: unknown, expectedCount = 500): Fixture[] {
  if (!Array.isArray(input) || input.length !== expectedCount) throw new Error('Unexpected benchmark size');
  const ids = new Set<string>(), texts = new Set<string>(), coverage = new Map<string, number>();
  for (const [index, row] of input.entries()) {
    const at = 'row ' + (index + 1);
    if (!obj(row)) throw new Error(at + ': expected object');
    const { id, dialect, scenario, text, expected, provenance } = row;
    if (!str(id, 60) || !has(dialects, dialect) || !has(scenarios, scenario) || !str(text, 480) || !obj(expected)) {
      throw new Error(at + ': invalid identity, text or expected labels');
    }
    check(new RegExp('^' + dialect + '-[0-9]{3,}$').test(id) && !ids.has(id), at, 'case ID');
    check(provenance === undefined || provenance === 'synthetic_author_unreviewed', id, 'provenance');
    check(!/[\u0000-\u001f\u007f]|[\p{L}0-9._+-]+@[\p{L}0-9.-]+\.[\p{L}]{2,}|https?:\/\/|(?:\+?\p{Nd}[\s.()\u200e\u200f-]*){7,}/u.test(text), id, 'private identifier or control character');
    const textKey = normalize(text);
    check(textKey.length > 0 && !texts.has(textKey), id, 'duplicate text');
    const { intent, confidence, slots, excludedFoods } = expected;
    if (!has(intents, intent) || !has(confidenceValues, confidence) || !Array.isArray(slots) || !Array.isArray(excludedFoods)) {
      throw new Error(id + ': invalid label shape');
    }
    check((intent === 'meal_log' && slots.length > 0 && confidence !== 'abstain')
      || (intent === 'low_confidence' && confidence !== 'high' && (confidence !== 'abstain' || slots.length === 0))
      || ((intent === 'no_meal' || intent === 'non_meal') && slots.length === 0 && confidence !== 'high'), id, 'intent/slot consistency');
    check(excludedFoods.every(f => str(f, 75)), id, 'excluded foods');
    const excluded = excludedFoods.map(f => normalize(f));
    check(unique(excluded), id, 'excluded foods duplicated');
    const slotKeys: string[] = [];
    for (const slot of slots) {
      if (!obj(slot) || !has(mealSlots, slot.slot) || !Array.isArray(slot.foods) || !slot.foods.length) {
        throw new Error(id + ': invalid meal slot');
      }
      slotKeys.push(slot.slot);
      const foodKeys: string[] = [];
      for (const food of slot.foods) {
        if (!obj(food) || !str(food.food, 75) || !normalize(food.food)) throw new Error(id + ': invalid food');
        const foodKey = normalize(food.food);
        foodKeys.push(foodKey);
        check(!excluded.includes(foodKey), id, 'positive/excluded overlap');
        if (food.quantity !== undefined) {
          const q = food.quantity;
          check(obj(q) && typeof q.value === 'number' && Number.isFinite(q.value) && q.value > 0
            && str(q.unit, 30) && /^[a-z]+(?:_[a-z]+)*$/.test(q.unit), id, 'quantity');
        }
      }
      check(unique(foodKeys), id, 'duplicate food within slot');
    }
    check(unique(slotKeys), id, 'duplicate meal slot');
    ids.add(id);
    texts.add(textKey);
    const slice = dialect + '/' + scenario;
    coverage.set(slice, (coverage.get(slice) ?? 0) + 1);
  }
  if (expectedCount === 500) {
    for (const d of dialects) for (const s of scenarios) {
      check((coverage.get(d + '/' + s) ?? 0) >= 5, d + '/' + s, 'coverage (<5 cases)');
    }
  }
  return input as Fixture[];
}
