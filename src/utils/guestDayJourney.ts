import type { JourneyNamespace } from './journeyNamespace';
import type { DailyCheckIn, FoodMoment, TimeOfDayPhase } from '../types';
import { getGuestDayReviews, guestReviewTime } from './guestDayReview';
import { getCurrentPhase, isPhaseAvailable } from './phaseAvailability';
import { isJourneyObservationMoment, journeyMomentPhase, readJourneyObservation, type JourneyObservationMoment } from './journeyObservation';
import { visualSlot } from './visualObservation';
import { getVisualCheckInSession, type VisualCheckInSession } from './visualCheckIn';

export type JourneyMode = 'standard' | 'express';
export type JourneyStepId = 'sleep' | 'breakfast' | 'lunch' | 'midday' | 'dinner' | 'evening' | JourneyObservationMoment;
export type JourneyCheckInTarget = 'sleep' | 'midday' | 'evening';
export const isJourneyCheckInTarget = (id: JourneyStepId): id is JourneyCheckInTarget =>
  id === 'sleep' || id === 'midday' || id === 'evening';
export const canSelectJourneyStep = (id: JourneyStepId, session: VisualCheckInSession): boolean =>
  isJourneyObservationMoment(id) ? session.sleepAvailable && (journeyMomentPhase[id] === 'morning' || (journeyMomentPhase[id] === 'midday' ? session.energyPhase !== null : session.energyPhase === 'evening')) :
  !isJourneyCheckInTarget(id) || (id === 'sleep' ? session.sleepAvailable : session.energyPhase === id);

type JourneyStatus = 'recorded' | 'partial' | 'not-recorded' | 'later' | 'conflict';
const phases: ReadonlyArray<{ phase: TimeOfDayPhase; ids: readonly JourneyStepId[] }> = [
  { phase: 'morning', ids: ['sleep', 'breakfast', 'morning-focus'] },
  { phase: 'midday', ids: ['lunch', 'afternoon'] },
  { phase: 'evening', ids: ['homecoming', 'dinner', 'evening-routine', 'day-end'] },
];

const expressSteps: readonly JourneyStepId[] = ['sleep', 'afternoon', 'day-end'];

export function getGuestDayJourney(moments: readonly FoodMoment[], checkIns: readonly DailyCheckIn[], now: Date, mode: JourneyMode = 'standard', namespace: JourneyNamespace = 'guest') {
  const session = getVisualCheckInSession(now);
  const hour = now.getHours();
  const phase = getCurrentPhase(hour);
  // Use raw, deduplicated evidence, never localized fallback titles or demo rows.
  const review = getGuestDayReviews(moments, checkIns, now, namespace).find(day => day.date === session.date);
  const clock = `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const meals = (review?.meals ?? []).filter(meal =>
    Number.isSafeInteger(meal.createdAt) && meal.createdAt >= 0 && meal.createdAt <= now.getTime() &&
    (meal.time === '' || (guestReviewTime(meal.time) !== undefined && meal.time <= clock)));
  const mealCategories = new Set(meals.map(meal => meal.category));
  const sleepPartial = review?.duration !== undefined || review?.wake !== undefined;
  const hasObservation = (id: JourneyObservationMoment):JourneyStatus => namespace==='account'&&readJourneyObservation(checkIns,session.date,id,now,namespace).ambiguous?'conflict':review?.journey?.some(row => row.moment === id) ? 'recorded' : 'not-recorded';
  const visualConflict=(phase:TimeOfDayPhase)=>namespace==='account'&&visualSlot(checkIns,session.date,phase,namespace,now).ambiguous;
  const statuses: Record<JourneyStepId, JourneyStatus> = {
    sleep: visualConflict('morning') ? 'conflict' : review?.duration !== undefined && review.wake !== undefined ? 'recorded' : sleepPartial ? 'partial' : 'not-recorded',
    breakfast: mealCategories.has('breakfast') ? 'recorded' : 'not-recorded',
    lunch: mealCategories.has('lunch') ? 'recorded' : 'not-recorded',
    midday: visualConflict('midday') ? 'conflict' : review?.midday !== undefined ? 'recorded' : 'not-recorded',
    dinner: mealCategories.has('dinner') ? 'recorded' : 'not-recorded',
    evening: visualConflict('evening') ? 'conflict' : review?.evening !== undefined ? 'recorded' : 'not-recorded',
    'morning-focus': hasObservation('morning-focus'), afternoon: hasObservation('afternoon'),
    homecoming: hasObservation('homecoming'), 'evening-routine': hasObservation('evening-routine'), 'day-end': hasObservation('day-end'),
  };
  // An explicit meal already recorded is still real before its conventional
  // phase. No future meal or stale energy slot is suggested.
  const groups = phases.map(group => ({
    phase: group.phase,
    steps: group.ids.filter(id => mode === 'standard' || expressSteps.includes(id)).map(id => ({
      id,
      selectable: canSelectJourneyStep(id, session),
      status: !isPhaseAvailable(group.phase, hour) && statuses[id] === 'not-recorded' ? 'later' as const : statuses[id],
    })),
  }));
  const energySteps = (['midday','evening'] as const).map(id => ({ id, selectable: canSelectJourneyStep(id, session),
    status: !isPhaseAvailable(id, hour) && statuses[id] === 'not-recorded' ? 'later' as const : statuses[id] }));
  const current = groups.find(group => group.phase === phase);
  const available = isPhaseAvailable(phase, hour);
  const candidates = available ? current?.steps.filter(step => step.status === 'not-recorded' || step.status === 'partial') ?? [] : [];
  // A partial sleep answer is valid evidence and never blocks the next meal.
  const next = candidates.find(step => step.status === 'not-recorded')?.id ?? candidates[0]?.id;
  return {
    mode,
    date: session.date,
    session,
    phase,
    available,
    groups, energySteps,
    recordedCategories: mealCategories,
    next,
    started: mode === 'express'
      ? expressSteps.some(id => statuses[id] === 'recorded' || statuses[id] === 'partial')
      : Boolean(meals.length || sleepPartial || review?.midday !== undefined || review?.evening !== undefined || review?.journey?.length),
  };
}

// Re-evaluate the exact selected moment rather than silently redirecting to
// a different slot when the rendered date or availability window is stale.
export function getJourneySelection(
  id: JourneyStepId, rendered: ReturnType<typeof getGuestDayJourney>, now: Date, mode: JourneyMode = rendered.mode,
): 'refresh' | 'unavailable' | 'capture' | 'check-in' | 'observation' {
  const session = getVisualCheckInSession(now);
  if (mode !== rendered.mode || session.date !== rendered.session.date || session.sleepAvailable !== rendered.session.sleepAvailable ||
      session.energyPhase !== rendered.session.energyPhase) return 'refresh';
  if (![...rendered.groups.flatMap(group => group.steps), ...rendered.energySteps].some(step => step.id === id) || !canSelectJourneyStep(id, session)) return 'unavailable';
  return isJourneyObservationMoment(id) ? 'observation' : isJourneyCheckInTarget(id) ? 'check-in' : 'capture';
}
