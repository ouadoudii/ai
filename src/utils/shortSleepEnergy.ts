import type { JourneyNamespace } from './journeyNamespace';
import type { DailyCheckIn } from '../types';
import { getRecordedCheckInObservation, isObservationDateKey, visualSlot } from './visualObservation';

type Reading = { value: number; recordedAt: number; ambiguous: boolean };
type DayReadings = Partial<Record<'morning' | 'midday' | 'evening', Reading>>;

/**
 * Count a date once, using the newest valid explicit record within each phase.
 * If equally recent records conflict, omit the affected day rather than guessing.
 * Prefer the evening value when both later phases are explicitly recorded.
 */
export function summarizeShortSleepEnergy(checkIns: DailyCheckIn[], namespace: JourneyNamespace = 'guest') {
  const days = new Map<string, DayReadings>();
  for (const checkIn of checkIns) {
    if (!isObservationDateKey(checkIn.date) || (namespace==='account' && visualSlot(checkIns,checkIn.date,checkIn.timeOfDay,namespace).ambiguous)) continue;
    const phase = checkIn.timeOfDay;
    if (phase !== 'morning' && phase !== 'midday' && phase !== 'evening') continue;
    const field = phase === 'morning' ? 'sleep.durationHours' : 'wellbeing.energyLevel';
    const reading = getRecordedCheckInObservation(checkIn, field, namespace);
    if (!reading) continue;
    const { value, stamp: recordedAt } = reading;
    const day = days.get(checkIn.date) ?? {};
    const last = day[phase];
    if (!last || recordedAt > last.recordedAt) day[phase] = { value, recordedAt, ambiguous: false };
    else if (recordedAt === last.recordedAt && value !== last.value) last.ambiguous = true;
    days.set(checkIn.date, day);
  }

  let pairedDays = 0;
  let lowEnergyDays = 0;
  for (const { morning, midday, evening } of days.values()) {
    const later = evening ?? midday;
    if (!morning || morning.ambiguous || morning.value >= 7 || !later || later.ambiguous) continue;
    pairedDays++;
    if (later.value <= 2) lowEnergyDays++;
  }
  return { pairedDays, lowEnergyDays };
}
