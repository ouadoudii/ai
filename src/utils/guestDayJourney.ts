import type { DailyCheckIn, FoodMoment, TimeOfDayPhase } from '../types';
import { getGuestDayReviews, guestReviewTime } from './guestDayReview';
import { getCurrentPhase, isPhaseAvailable } from './phaseAvailability';
import { getVisualCheckInSession } from './visualCheckIn';

export type JourneyStepId = 'sleep' | 'breakfast' | 'lunch' | 'midday' | 'dinner' | 'evening';
type JourneyStatus = 'recorded' | 'partial' | 'not-recorded' | 'later';
const phases: ReadonlyArray<{ phase: TimeOfDayPhase; ids: readonly JourneyStepId[] }> = [
  { phase: 'morning', ids: ['sleep', 'breakfast'] },
  { phase: 'midday', ids: ['lunch', 'midday'] },
  { phase: 'evening', ids: ['dinner', 'evening'] },
];

export function getGuestDayJourney(moments: readonly FoodMoment[], checkIns: readonly DailyCheckIn[], now: Date) {
  const session = getVisualCheckInSession(now);
  const hour = now.getHours();
  const phase = getCurrentPhase(hour);
  // Use raw, deduplicated evidence, never localized fallback titles or demo rows.
  const review = getGuestDayReviews(moments, checkIns, now).find(day => day.date === session.date);
  const clock = `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const meals = (review?.meals ?? []).filter(meal =>
    Number.isSafeInteger(meal.createdAt) && meal.createdAt >= 0 && meal.createdAt <= now.getTime() &&
    (meal.time === '' || (guestReviewTime(meal.time) !== undefined && meal.time <= clock)));
  const mealCategories = new Set(meals.map(meal => meal.category));
  const sleepPartial = review?.duration !== undefined || review?.wake !== undefined;
  const statuses: Record<JourneyStepId, JourneyStatus> = {
    sleep: review?.duration !== undefined && review.wake !== undefined ? 'recorded' : sleepPartial ? 'partial' : 'not-recorded',
    breakfast: mealCategories.has('breakfast') ? 'recorded' : 'not-recorded',
    lunch: mealCategories.has('lunch') ? 'recorded' : 'not-recorded',
    midday: review?.midday !== undefined ? 'recorded' : 'not-recorded',
    dinner: mealCategories.has('dinner') ? 'recorded' : 'not-recorded',
    evening: review?.evening !== undefined ? 'recorded' : 'not-recorded',
  };
  // An explicit meal already recorded is still real before its conventional
  // phase. No future meal or stale energy slot is suggested.
  const groups = phases.map(group => ({
    phase: group.phase,
    steps: group.ids.map(id => ({
      id,
      status: !isPhaseAvailable(group.phase, hour) && statuses[id] === 'not-recorded' ? 'later' as const : statuses[id],
    })),
  }));
  const current = groups.find(group => group.phase === phase);
  const available = isPhaseAvailable(phase, hour);
  const candidates = available ? current?.steps.filter(step => step.status === 'not-recorded' || step.status === 'partial') ?? [] : [];
  // A partial sleep answer is valid evidence and never blocks the next meal.
  const next = candidates.find(step => step.status === 'not-recorded')?.id ?? candidates[0]?.id;
  return {
    date: session.date,
    phase,
    available,
    groups,
    recordedCategories: mealCategories,
    next,
    started: Boolean(meals.length || sleepPartial || review?.midday !== undefined || review?.evening !== undefined),
  };
}
