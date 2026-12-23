import type { FoodMoment } from '../types';
import { isSeedDemoMoment } from './nutritionTypeEngine';
import { getCatalogDish } from './visualMealCatalog';
import { isObservationDateKey } from './visualObservation';

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

// Every save path records a nonblank title, including the visual meal editor.
// Recognize only supported choices and never invent a meal from a display
// fallback title or the bytes of an optional image.
function hasRecordedMeal(moment: FoodMoment): boolean {
  if (!isText(moment.title)) return false;
  const selection = moment.mealSelection;
  if (selection === undefined) return true;
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return false;
  if (selection.kind === 'catalog') return Boolean(getCatalogDish(selection));
  return selection.kind === 'unlisted' || selection.kind === 'own-photo';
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
