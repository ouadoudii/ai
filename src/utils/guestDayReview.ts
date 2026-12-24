import type { DailyCheckIn, FoodMoment, TimeOfDayPhase, VisualObservationField } from '../types';
import { countInsightsObservedDays } from './insightsObservedDays';
import { getCatalogDish } from './visualMealCatalog';
import { getRecordedCheckInObservation, isObservationDateKey, readVisualObservation, visualCheckInId } from './visualObservation';
import { getLocalDateKey } from './dateKey';
import { journeyObservationMoments, readJourneyObservation } from './journeyObservation';
import type { JourneyObservation } from '../types';
import { guestCheckInClockEligibility } from './guestSleepEnergy';

const knownCategories = ['breakfast', 'lunch', 'dinner', 'snack', 'coffee', 'dessert', 'drinks', 'travel'] as const;
export const guestReviewCategory = (value: unknown) => knownCategories.find(category => category === value);
export const guestReviewTime = (value: unknown): string | undefined =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;

// The report never loads a remote picture or manufactures a photo from a label.
export function guestReviewImage(meal: FoodMoment): string | undefined {
  const catalog = getCatalogDish(meal.mealSelection);
  if (catalog) return catalog.imageUrl;
  if (meal.mealSelection && meal.mealSelection.kind !== 'own-photo') return;
  return typeof meal.imageUrl === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(meal.imageUrl)
    ? meal.imageUrl : undefined;
}

const visualReading = <K extends VisualObservationField>(rows: DailyCheckIn[], date: string, phase: TimeOfDayPhase, field: K, now: Date) => {
  const explicit = rows.filter(row => {
    if (!row || row.date !== date || row.timeOfDay !== phase || row.id !== visualCheckInId(date, phase)) return false;
    const reading = getRecordedCheckInObservation(row, field);
    return Boolean(reading?.isQuick && Number.isSafeInteger(reading.stamp) && reading.stamp <= now.getTime());
  });
  return readVisualObservation(explicit, date, phase, field)?.value;
};

export interface GuestDayReview {
  date: string;
  meals: FoodMoment[];
  duration?: number;
  wake?: 'refreshed' | 'normal' | 'tired' | 'exhausted';
  midday?: number;
  evening?: number;
  journey?: JourneyObservation[];
}

/** Derive from recorded raw rows only. Duplicate meal identities are ambiguous;
 * duplicate observation slots are resolved by explicit timestamps, not row order.
 * The stored local date is authoritative even when its UTC offset has changed. */
export function getGuestDayReviews(moments: readonly FoodMoment[], checkIns: readonly DailyCheckIn[], now = new Date()): GuestDayReview[] {
  const today = getLocalDateKey(now);
  const occurrences = new Map<string, number>();
  for (const meal of moments) if (meal && typeof meal.id === 'string') occurrences.set(meal.id, (occurrences.get(meal.id) ?? 0) + 1);
  const meals = moments.filter(meal => meal && typeof meal.date === 'string' && occurrences.get(meal.id) === 1 && countInsightsObservedDays([meal]) > 0);
  const hasEligibleClock = guestCheckInClockEligibility(now);
  const rows = checkIns.filter(row => row && typeof row.date === 'string' && isObservationDateKey(row.date) && row.date <= today &&
    (row.timeOfDay === 'morning' || row.timeOfDay === 'midday' || row.timeOfDay === 'evening') && row.id === visualCheckInId(row.date, row.timeOfDay) && hasEligibleClock(row));
  const candidateJourneyDates = checkIns.filter(row => row?.journeyObservation && isObservationDateKey(row.date) && row.date <= today).map(row => row.date);
  const dates = new Set([...meals.map(meal => meal.date), ...rows.map(row => row.date), ...candidateJourneyDates]);
  return [...dates].sort((a, b) => b.localeCompare(a)).map(date => {
    const day: GuestDayReview = {
      date,
      meals: meals.filter(meal => meal.date === date).sort((a, b) => {
        const at = guestReviewTime(a.time), bt = guestReviewTime(b.time);
        if (at && bt) return at.localeCompare(bt) || a.id.localeCompare(b.id);
        if (at || bt) return at ? -1 : 1;
        return a.id.localeCompare(b.id);
      }),
      duration: visualReading(rows, date, 'morning', 'sleep.durationHours', now),
      wake: visualReading(rows, date, 'morning', 'sleep.wakeFeeling', now),
      midday: visualReading(rows, date, 'midday', 'wellbeing.energyLevel', now),
      evening: visualReading(rows, date, 'evening', 'wellbeing.energyLevel', now),
    };
    const observations = journeyObservationMoments.flatMap(moment => {
      const answer = readJourneyObservation(checkIns, date, moment, now).row?.journeyObservation;
      return answer ? [answer] : [];
    });
    if (observations.length) day.journey = observations;
    return day;
  }).filter(day => day.meals.length || day.duration !== undefined || day.wake !== undefined || day.midday !== undefined || day.evening !== undefined || Boolean(day.journey?.length));
}

/** Today's shortcut and its click boundary share exactly the existing review
 * evidence rules. Never select the most recent date as a substitute for today. */
export function getGuestTodayReview(moments: readonly FoodMoment[], checkIns: readonly DailyCheckIn[], now = new Date()): GuestDayReview | undefined {
  return getGuestDayReviews(moments, checkIns, now).find(day => day.date === getLocalDateKey(now));
}
