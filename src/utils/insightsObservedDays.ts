import type { DailyCheckIn, FoodMoment, VoiceExplicitField } from '../types';
import { isSeedDemoCheckIn, isSeedDemoMoment } from './nutritionTypeEngine';
import { getRecordedCheckInObservation, isObservationDateKey, isSleepDuration, isWakeFeeling } from './visualObservation';

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const inRange = (value: unknown, min: number, max: number): boolean =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const isClockTime = (value: unknown): boolean =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const moods = ['energized', 'satisfied', 'light', 'indulgent', 'comfort', 'joyful'];

// Keep this deliberately separate from the nutrition type confidence calculation.
// An empty legacy or inferred check-in is not, by itself, an observed day.
function hasRecordedCheckInFact(row: DailyCheckIn): boolean {
  if (row.id.startsWith('visual-checkin:')) {
    return Boolean(getRecordedCheckInObservation(row, 'sleep.durationHours')
      || getRecordedCheckInObservation(row, 'sleep.wakeFeeling')
      || getRecordedCheckInObservation(row, 'wellbeing.energyLevel'));
  }
  const voice = row.id.startsWith('voice-checkin-');
  const explicit = (field: VoiceExplicitField) =>
    !voice || (Array.isArray(row.voiceExplicitFields) && row.voiceExplicitFields.includes(field));

  // Manual forms save touched answers only. Voice fields must also have explicit
  // provenance; a generated summary/transcription alone does not count.
  const sleep = row.sleep;
  const wellbeing = row.wellbeing;
  return (explicit('sleep.durationHours') && isSleepDuration(sleep?.durationHours))
    || (explicit('sleep.wakeFeeling') && isWakeFeeling(sleep?.wakeFeeling))
    || (explicit('sleep.quality') && inRange(sleep?.quality, 1, 5))
    || (explicit('sleep.wakeCount') && inRange(sleep?.wakeCount, 0, 30))
    || (explicit('sleep.awakeMinutes') && inRange(sleep?.awakeMinutes, 0, 1440))
    || (explicit('wellbeing.energyLevel') && inRange(wellbeing?.energyLevel, 1, 5))
    || (explicit('wellbeing.mood') && isText(wellbeing?.mood) && moods.includes(wellbeing.mood))
    || (explicit('wellbeing.stressLevel') && inRange(wellbeing?.stressLevel, 1, 5))
    || (explicit('wellbeing.waterGlasses') && inRange(wellbeing?.waterGlasses, 0, 30))
    || (!voice && (isClockTime(sleep?.bedtime) || isClockTime(sleep?.wakeTime)
      || isText(row.food?.mealTitle)));
}

/** Counts only distinct recorded calendar dates, never a date range or confidence score. */
export function countInsightsObservedDays(moments: readonly FoodMoment[], checkIns: readonly DailyCheckIn[]): number {
  const days = new Set<string>();
  for (const moment of moments) {
    if (isText(moment.id) && !isSeedDemoMoment(moment)
      && (isText(moment.title) || moment.mealSelection)
      && isObservationDateKey(moment.date)) days.add(moment.date);
  }
  for (const checkIn of checkIns) {
    if (isText(checkIn.id) && !isSeedDemoCheckIn(checkIn)
      && isObservationDateKey(checkIn.date) && hasRecordedCheckInFact(checkIn)) days.add(checkIn.date);
  }
  return days.size;
}
