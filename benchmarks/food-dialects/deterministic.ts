import { extractMealItemsDeterministic } from '../../api/meal-extractor';
import { mealSlots, normalize, type Fixture, type Food, type MealSlot, type Prediction } from './contract';

const leadingNumbers: Record<string, number> = {
  'واحد': 1, 'واحدة': 1, 'جوج': 2, 'اثنان': 2, 'اثنين': 2, 'اتنين': 2, 'زوج': 2,
  'ثلاث': 3, 'ثلاثة': 3, 'تلاتة': 3, 'ربع': 0.25, 'نصف': 0.5, 'نص': 0.5,
};
const unitAliases: Readonly<Record<string, string>> = {
  'غ': 'gram', 'غم': 'gram', 'جرام': 'gram', 'غرام': 'gram', g: 'gram',
  'كغ': 'kilogram', 'كيلو': 'kilogram', kg: 'kilogram',
  'مل': 'milliliter', ml: 'milliliter', 'لتر': 'liter', l: 'liter',
  'كاس': 'cup', 'كوب': 'cup', cup: 'cup', 'كاسين': 'cup', 'كوبين': 'cup',
  'ملعقة': 'spoon', 'معلقة': 'spoon',
  'صحن': 'plate', 'طبق': 'plate', plate: 'plate',
  'حبة': 'piece', 'حبات': 'piece', 'قطعة': 'piece', 'قطع': 'piece', piece: 'piece',
};
const dualUnitValues: Readonly<Record<string, number>> = { 'كاسين': 2, 'كوبين': 2 };
const expressedSingleContainers = new Set(['كاس', 'كوب', 'ملعقة', 'معلقة', 'cup']);
const discreteFoods = new Set(['بيض', 'تفاح', 'موز', 'تمر', 'برتقال', 'كمثرى', 'فراولة'].map(normalize));

function digitValue(x: string) {
  return x.replace(/[٠-٩۰-۹]/gu, d => {
    const ar = '٠١٢٣٤٥٦٧٨٩'.indexOf(d);
    return String(ar < 0 ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(d) : ar);
  }).replace(/[٫,]/gu, '.');
}

// Only decode what the returned label itself states. The input transcript and
// reference labels never supply an omitted quantity, food or preparation.
export function adaptDeterministicItem(item: string): Food {
  const parts = item.trim().split(/\s+/u);
  const first = normalize(parts[0] ?? '');
  const second = normalize(parts[1] ?? '');
  const n = digitValue(parts[0] ?? '');
  let value = /^\d+(?:\.\d+)?$/u.test(n) ? Number(n) : leadingNumbers[first];
  let unit: string | undefined;
  let consumed = 0;
  if (parts.length > 2 && value > 0 && unitAliases[second]) {
    unit = unitAliases[second];
    consumed = 2;
  } else if (parts.length > 1 && dualUnitValues[first]) {
    unit = unitAliases[first];
    value = dualUnitValues[first];
    consumed = 1;
  } else if (parts.length > 1 && expressedSingleContainers.has(first)) {
    unit = unitAliases[first];
    value = 1;
    consumed = 1;
  } else if (parts.length > 1 && value > 0) {
    // "2 eggs" is a count of pieces; "2 water" does not state a container.
    unit = discreteFoods.has(second) ? 'piece' : 'count';
    consumed = 1;
  }
  const food = parts.slice(consumed).join(' ');
  return unit && Number.isFinite(value) ? { food, quantity: { value, unit } } : { food };
}

export function deterministicPrediction(sample: Fixture): Prediction {
  // This adapter measures only the cost-free local extraction module. It is
  // not the product's provider cascade/ASR and never uses an API key.
  const result = extractMealItemsDeterministic(sample.text);
  const slot = mealSlots.includes(result.mealCategory as MealSlot) ? result.mealCategory as MealSlot : 'unspecified';
  return {
    slots: result.mealItems.length ? [{ slot, foods: result.mealItems.map(adaptDeterministicItem) }] : [],
    // The extractor has no confidence field. Report it as unmeasured, never infer it from a hit.
    ...(result.mealContext ? { inputPreserved: result.mealContext === sample.text } : {}),
  };
}
