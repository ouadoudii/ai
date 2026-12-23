import type { FoodMoment } from '../types';
import { isSeedDemoMoment } from './nutritionTypeEngine';
import { getCatalogDish } from './visualMealCatalog';
import { isObservationDateKey } from './visualObservation';

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

// Storage accepts older rows without deeply validating mealSelection. Do not
// treat an arbitrary truthy object, unknown catalog ID or generated photo title
// as evidence. Explicit unlisted meals still count as recorded meals.
function hasRecordedMeal(moment: FoodMoment): boolean {
  const selection = moment.mealSelection;
  if (selection === undefined) return isText(moment.title);
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return false;
  if (selection.kind === 'catalog') return Boolean(getCatalogDish(selection));
  if (selection.kind === 'unlisted') return true;
  // The local photo editor always encodes a JPEG data URL before saving.
  // Check the format and JPEG markers without decoding the full stored image.
  if (selection.kind === 'own-photo') {
    const image = moment.imageUrl;
    if (typeof image !== 'string' || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image)) return false;
    const payload = image.slice('data:image/jpeg;base64,'.length);
    return payload.length >= 8 && payload.length % 4 === 0
      && atob(payload.slice(-8)).endsWith('\xFF\xD9');
  }
  return false;
}

/** Counts distinct recorded meal dates, never a date span or check-in confidence.
 * Check-in provenance is not sufficient to distinguish manual edits from
 * voice-inferred fields; the UI explicitly labels this as meal days only. */
export function countInsightsObservedDays(moments: readonly FoodMoment[]): number {
  const days = new Set<string>();
  for (const moment of moments) {
    if (isText(moment.id) && !isSeedDemoMoment(moment)
      && hasRecordedMeal(moment) && isObservationDateKey(moment.date)) days.add(moment.date);
  }
  return days.size;
}
