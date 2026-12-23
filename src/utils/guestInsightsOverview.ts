import type { DailyCheckIn, FoodMoment } from '../types';
import { getLocalDateKey } from './dateKey';
import { getGuestDayReviews, guestReviewTime } from './guestDayReview';

/** A basis of observed calendar days, not a streak, estimate or pattern.
 * Start with the unlocalized, deduplicated day-review evidence. For counting
 * meals also exclude future dates/stamps and malformed or future local times.
 * A blank local time is a genuine meal with an unknown clock time. */
export function getGuestInsightsOverview(moments: readonly FoodMoment[], checkIns: readonly DailyCheckIn[], now: Date) {
  const today = getLocalDateKey(now);
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const days = getGuestDayReviews(moments, checkIns, now).filter(day => day.date <= today).map(day => ({
    date: day.date,
    meal: day.meals.some(meal => Number.isSafeInteger(meal.createdAt) && meal.createdAt >= 0 && meal.createdAt <= now.getTime() &&
      (meal.time === '' || (guestReviewTime(meal.time) !== undefined && (day.date !== today || meal.time <= clock)))),
    // A single explicitly observed sleep field is evidence, not a complete sleep diary.
    sleep: day.duration !== undefined || day.wake !== undefined,
    energy: day.midday !== undefined || day.evening !== undefined,
  })).filter(day => day.meal || day.sleep || day.energy);
  return {
    total: days.length,
    mealDays: days.filter(day => day.meal).length,
    sleepDays: days.filter(day => day.sleep).length,
    energyDays: days.filter(day => day.energy).length,
    latestDate: days[0]?.date ?? null,
  };
}
