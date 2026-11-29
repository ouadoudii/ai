import type { DailyCheckIn, VoiceExplicitField } from '../types';

type Reading = { value: number; recordedAt: number; ambiguous: boolean };
type DayReadings = Partial<Record<'morning' | 'midday' | 'evening', Reading>>;

const isDateKey = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
};

function confirmedVoiceValue(checkIn: DailyCheckIn, field: VoiceExplicitField) {
  // A voice-created observation must carry explicit provenance. Manual check-ins
  // store only touched measurements, even when edited after a voice capture.
  if (typeof checkIn.id !== 'string') return false;
  return !checkIn.id.startsWith('voice-checkin-') ||
    (Array.isArray(checkIn.voiceExplicitFields) && checkIn.voiceExplicitFields.includes(field));
}

/**
 * Count a date once, using the newest valid explicit record within each phase.
 * If equally recent records conflict, omit the affected day rather than guessing.
 * Prefer the evening value when both later phases are explicitly recorded.
 */
export function summarizeShortSleepEnergy(checkIns: DailyCheckIn[]) {
  const days = new Map<string, DayReadings>();
  for (const checkIn of checkIns) {
    if (!isDateKey(checkIn.date)) continue;
    const phase = checkIn.timeOfDay;
    if (phase !== 'morning' && phase !== 'midday' && phase !== 'evening') continue;
    const value = phase === 'morning' ? checkIn.sleep?.durationHours : checkIn.wellbeing?.energyLevel;
    const field = phase === 'morning' ? 'sleep.durationHours' : 'wellbeing.energyLevel';
    if (typeof value !== 'number' || !Number.isFinite(value) || !confirmedVoiceValue(checkIn, field)) continue;
    if (phase === 'morning' ? value <= 0 || value > 24 : value < 1 || value > 5) continue;
    const day = days.get(checkIn.date) ?? {};
    const last = day[phase];
    const recordedAt = Number.isFinite(checkIn.createdAt) ? checkIn.createdAt : -Infinity;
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
