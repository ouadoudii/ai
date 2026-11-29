import type { DailyCheckIn } from '../types';
import { isPhaseAvailable } from './phaseAvailability';
import { summarizeShortSleepEnergy } from './shortSleepEnergy';
import { getVisualCheckInSession } from './visualCheckIn';
import { getRecordedCheckInObservation, readVisualObservation } from './visualObservation';

export const SLEEP_ENERGY_SUGGESTION_KEY = 'rhythm_guest_sleep_energy_suggestion_v1';

export function readHiddenSleepEnergySuggestion(storage?: Pick<Storage, 'getItem'>): boolean {
  try { return (storage ?? localStorage).getItem(SLEEP_ENERGY_SUGGESTION_KEY) === 'hidden'; }
  catch { return false; }
}

export function setHiddenSleepEnergySuggestion(hidden: boolean, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    (storage ?? localStorage).setItem(SLEEP_ENERGY_SUGGESTION_KEY, hidden ? 'hidden' : 'shown');
    return true;
  } catch { return false; }
}

export function eligibleGuestSleepEnergyCheckIns(checkIns: DailyCheckIn[], now: Date): DailyCheckIn[] {
  const session = getVisualCheckInSession(now);
  const hour = now.getHours();
  const clock = `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return checkIns.filter(row => {
    if (row.date > session.date) return false;
    const phase = row.timeOfDay;
    if (phase !== 'morning' && phase !== 'midday' && phase !== 'evening') return false;
    const reading = getRecordedCheckInObservation(row, phase === 'morning' ? 'sleep.durationHours' : 'wellbeing.energyLevel');
    if (!reading || reading.stamp > now.getTime()) return false;
    if (!reading.isQuick && row.createdAt != null &&
        (!Number.isFinite(row.createdAt) || row.createdAt < 0)) return false;
    // Blank clocks are legitimate historical imports or visual sleep reports.
    // A supplied but invalid clock is not an observation we can place in time.
    if (row.time != null && row.time !== '') {
      if (typeof row.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time)) return false;
      if (row.date === session.date && row.time > clock) return false;
      if (phase !== 'morning' && !isPhaseAvailable(phase, Number(row.time.slice(0, 2)))) return false;
    }
    return row.date !== session.date || isPhaseAvailable(phase, hour);
  });
}

export function getGuestSleepEnergy(checkIns: DailyCheckIn[], now: Date) {
  const session = getVisualCheckInSession(now);
  const eligible = eligibleGuestSleepEnergyCheckIns(checkIns, now);
  const stats = summarizeShortSleepEnergy(eligible);
  const knownInCurrentPhase = session.energyPhase &&
    readVisualObservation(eligible, session.date, session.energyPhase, 'wellbeing.energyLevel');
  const energyAction = !session.energyPhase ? 'too-early' : knownInCurrentPhase ? 'recorded' : 'available';
  return { ...stats, energyAction } as const;
}
