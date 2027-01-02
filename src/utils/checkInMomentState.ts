import { AmbiguousMomentTags, assertMomentIdentityWritable, hasMalformedMomentNote, hasMalformedMomentTags, hasMalformedVisualMealHunger, readMomentTags } from "./momentTags";
import { isJourneyObservationRow, isVisualCheckIn } from './visualObservation';
import { DailyCheckIn, FoodMoment, TimeOfDayPhase } from '../types';

const CHECKIN_SOURCE_TAG = 'source-checkin:';

export function getCheckInSourceId(moment: FoodMoment): string | undefined {
  return readMomentTags(moment.tags).find(tag => tag.startsWith(CHECKIN_SOURCE_TAG))?.slice(CHECKIN_SOURCE_TAG.length);
}

function couldOwnMoment(checkIn: DailyCheckIn, moment: FoodMoment): boolean {
  // A genuine source marker is evidence. For malformed tags only, consider
  // plausible same-day legacy competitors, but never invent a source link.
  const sourceTags = readMomentTags(moment.tags);
  if (sourceTags.includes(`${CHECKIN_SOURCE_TAG}${checkIn.id}`)) return true;
  if (moment.date !== checkIn.date || isJourneyObservationRow(checkIn) || isVisualCheckIn(checkIn) ||
      /^checkin-[123]$/.test(checkIn.id)) return false;
  const sameCapture = Number.isFinite(moment.createdAt) && moment.createdAt > 0 && moment.createdAt === checkIn.createdAt;
  const sameTime = Boolean(moment.time && checkIn.time === moment.time);
  return sameCapture || Boolean(checkIn.food && (sameTime || checkIn.food.category === moment.category));
}

/** Used before source-dependent changes; unrelated standalone rows remain
 * editable/deletable and unrelated valid rows are unaffected by old tags. */
export function assertMomentSourceWritable(moment: FoodMoment, checkIns: DailyCheckIn[]): void {
  if (hasMalformedMomentTags(moment.tags) &&
      (readMomentTags(moment.tags).some(tag => tag.startsWith(CHECKIN_SOURCE_TAG)) ||
       checkIns.some(checkIn => couldOwnMoment(checkIn, moment)))) {
    throw new AmbiguousMomentTags();
  }
}

export function reconcileCheckInMoments(
  moments: FoodMoment[],
  checkIns: DailyCheckIn[],
  date: string,
  timeOfDay: TimeOfDayPhase,
  replacement?: FoodMoment,
): FoodMoment[] {
  const replacedCheckIns = checkIns.filter(checkIn => checkIn.date === date && checkIn.timeOfDay === timeOfDay);
  const replacedIds = new Set(replacedCheckIns.map(checkIn => checkIn.id));
  const retained = moments.filter(moment => {
    if (hasMalformedMomentTags(moment.tags) && replacedCheckIns.some(checkIn => couldOwnMoment(checkIn, moment))) throw new AmbiguousMomentTags();
    const sourceId = getCheckInSourceId(moment);
    if (!sourceId || !replacedIds.has(sourceId)) return true;
    assertMomentIdentityWritable(moments, moment.id);
    return false;
  });
  if (!replacement) return retained;
  const { rating: _syntheticRating, ...unratedReplacement } = replacement;
  return [unratedReplacement, ...retained];
}

export function reconcileCheckInFromMomentEdit(
  checkIns: DailyCheckIn[],
  previousMoment: FoodMoment,
  editedMoment: FoodMoment,
): DailyCheckIn[] {
  assertMomentSourceWritable(previousMoment, checkIns);
  const sourceId = getCheckInSourceId(previousMoment);
  if (!sourceId) return checkIns;

  return checkIns.map(checkIn => {
    if (checkIn.id !== sourceId || isJourneyObservationRow(checkIn) || isVisualCheckIn(checkIn)) return checkIn;
    return {
      ...checkIn,
      date: editedMoment.date,
      time: editedMoment.time,
      food: {
        ...(checkIn.food || {}),
        mealTitle: editedMoment.title,
        category: editedMoment.category,
        ...(!hasMalformedVisualMealHunger(editedMoment) ? { hungerBefore: editedMoment.hungerLevel } : {}),
        fullnessAfter: editedMoment.fullnessLevel,
        eatingPace: editedMoment.eatingPace,
        distraction: editedMoment.distraction,
      },
      wellbeing: {
        ...checkIn.wellbeing,
        mood: editedMoment.mood,
        ...(!hasMalformedMomentNote(editedMoment.notes) ? { note: editedMoment.notes } : {}),
      },
    };
  });
}

export { CHECKIN_SOURCE_TAG };
