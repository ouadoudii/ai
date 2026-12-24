import type { DailyCheckIn, TimeOfDayPhase, VisualObservationField } from '../types';

export const wakeFeelings = ['refreshed', 'normal', 'tired', 'exhausted'] as const;
export type WakeFeeling = (typeof wakeFeelings)[number];
const observationFields = ['sleep.durationHours', 'sleep.wakeFeeling', 'wellbeing.energyLevel'] as const;

export const visualCheckInId = (date: string, phase: TimeOfDayPhase) => `visual-checkin:${date}:${phase}`;
const isVisualCheckIn = (row: DailyCheckIn) => typeof row.id === 'string' && row.id.startsWith('visual-checkin:');
const isDemoCheckInId = (id: string) => /^checkin-\d{1,2}$/.test(id);
/** A reserved identity or marker (even malformed) cannot be interpreted as legacy evidence. */
export const isJourneyObservationRow = (row: DailyCheckIn) =>
  (typeof row.id === 'string' && row.id.startsWith('guest-journey:')) || 'journeyObservation' in row;
export const isObservationDateKey = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
};

export const isSleepDuration = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 24;
export const isLevelChoice = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
export const isWakeFeeling = (value: unknown): value is WakeFeeling =>
  wakeFeelings.some(feeling => feeling === value);

type ObservationFields = {
  'sleep.durationHours': number;
  'sleep.wakeFeeling': WakeFeeling;
  'wellbeing.energyLevel': number;
};

export function getRecordedCheckInObservation<K extends VisualObservationField>(checkIn: DailyCheckIn, field: K) {
  if (typeof checkIn.id !== 'string' || isDemoCheckInId(checkIn.id) || isJourneyObservationRow(checkIn)) return;
  const phase = checkIn.timeOfDay;
  if (field.startsWith('sleep.') ? phase !== 'morning' : phase !== 'midday' && phase !== 'evening') return;
  if (checkIn.id.startsWith('voice-checkin-') && !(Array.isArray(checkIn.voiceExplicitFields) && checkIn.voiceExplicitFields.includes(field))) return;
  const isQuick = isVisualCheckIn(checkIn);
  if (isQuick && (checkIn.id !== visualCheckInId(checkIn.date, phase) || !isObservationDateKey(checkIn.date))) return;
  const raw = field === 'sleep.durationHours' ? checkIn.sleep?.durationHours
    : field === 'sleep.wakeFeeling' ? checkIn.sleep?.wakeFeeling : checkIn.wellbeing?.energyLevel;
  // Old scores may be fractional; new answers are discrete buttons.
  const valid = field === 'sleep.durationHours' ? isSleepDuration(raw)
    : field === 'sleep.wakeFeeling' ? isWakeFeeling(raw)
      : isQuick ? isLevelChoice(raw) : typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 5;
  if (!valid) return;
  let stamp = Number.isFinite(checkIn.createdAt) ? checkIn.createdAt : -Infinity;
  if (isQuick) {
    const explicitTime = checkIn.visualObservedAt?.[field];
    if (typeof explicitTime !== 'number' || !Number.isFinite(explicitTime) || explicitTime <= 0) return;
    stamp = explicitTime;
  }
  return { value: raw as ObservationFields[K], isQuick, stamp };
}


export function readVisualObservation<K extends VisualObservationField>(
  checkIns: DailyCheckIn[], date: string, phase: TimeOfDayPhase, field: K,
): { value: ObservationFields[K]; isQuick: boolean } | undefined {
  let best: ReturnType<typeof getRecordedCheckInObservation<K>>;
  let conflict = false;
  for (const checkIn of checkIns) {
    if (checkIn.date !== date || checkIn.timeOfDay !== phase) continue;
    const reading = getRecordedCheckInObservation(checkIn, field);
    if (!reading) continue;
    if (!best || reading.stamp > best.stamp) {
      best = reading;
      conflict = false;
    } else if (reading.stamp === best.stamp) {
      if (reading.value !== best.value) conflict = true;
      else if (reading.isQuick) best.isQuick = true;
    }
  }
  return best && !conflict ? { value: best.value, isQuick: best.isQuick } : undefined;
}

/** Count a visual correction without inventing a new observation for an already
 * recorded day/phase/field. Preserve all legacy events, even multiple explicit
 * times in the same phase, and leave the source arrays untouched. */
export function checkInsForEvidenceProgress(checkIns: DailyCheckIn[]): DailyCheckIn[] {
  // Journey answers are categorical facts, not sleep/energy or nutrition evidence.
  checkIns = checkIns.filter(row => !isJourneyObservationRow(row));
  if (!checkIns.some(isVisualCheckIn)) return checkIns;
  const slot = (row: DailyCheckIn) => `${row.date}:${row.timeOfDay}`;
  const legacy = checkIns.filter(row => !isVisualCheckIn(row));
  const existing = new Set<string>();
  for (const row of legacy) {
    for (const field of observationFields) {
      if (getRecordedCheckInObservation(row, field)) existing.add(`${slot(row)}:${field}`);
    }
  }
  const countedVisualSlots = new Set<string>();
  const visual = checkIns.filter(row => {
    if (!isVisualCheckIn(row) || countedVisualSlots.has(slot(row))) return false;
    const newField = observationFields.some(field => getRecordedCheckInObservation(row, field) && !existing.has(`${slot(row)}:${field}`));
    if (newField) countedVisualSlots.add(slot(row));
    return newField;
  });
  return [...legacy, ...visual];
}
