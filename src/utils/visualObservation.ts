import { getCurrentPhase } from './phaseAvailability';
import { isAccountRevisionId, type JourneyNamespace } from './journeyNamespace';
import type { DailyCheckIn, TimeOfDayPhase, VisualObservationField } from '../types';

export const wakeFeelings = ['refreshed', 'normal', 'tired', 'exhausted'] as const;
export type WakeFeeling = (typeof wakeFeelings)[number];
const observationFields = ['sleep.durationHours', 'sleep.wakeFeeling', 'wellbeing.energyLevel'] as const;

export const visualCheckInId = (date: string, phase: TimeOfDayPhase) => `visual-checkin:${date}:${phase}`;
export const accountVisualPrefix = (date: string, phase: TimeOfDayPhase) => `account-visual-checkin:${date}:${phase}`;
export const isVisualCheckIn = (row: DailyCheckIn) => typeof row.id === 'string' && (row.id.startsWith('visual-checkin:') || row.id.startsWith('account-visual-checkin:'));
export const validVisualIdentity = (row: DailyCheckIn, namespace: JourneyNamespace) => namespace === 'account' ? isAccountRevisionId(row.id, accountVisualPrefix(row.date, row.timeOfDay)) && validAccountVisualRow(row) : row.id === visualCheckInId(row.date, row.timeOfDay);
export function visualSlot(rows: readonly DailyCheckIn[], date: string, phase: TimeOfDayPhase, namespace: JourneyNamespace, now=new Date()) {
  const prefix=accountVisualPrefix(date,phase);
  const matches=rows.filter(row=>row.id===visualCheckInId(date,phase)||row.id===prefix||row.id.startsWith(`${prefix}:`)||(isVisualCheckIn(row)&&row.date===date&&row.timeOfDay===phase));
  if (!matches.length) return { ambiguous:false };
  if (matches.length!==1||!validVisualIdentity(matches[0],namespace)||matches[0].date!==date||matches[0].timeOfDay!==phase||isJourneyObservationRow(matches[0])||(namespace==='account'&&(matches[0].createdAt>now.getTime()||Object.values(matches[0].visualObservedAt??{}).some(stamp=>stamp>now.getTime())))) return { ambiguous:true };
  return { ambiguous:false,row:matches[0] };
}
const isDemoCheckInId = (id: string) => /^checkin-\d{1,2}$/.test(id);
/** A reserved identity or marker (even malformed) cannot be interpreted as legacy evidence. */
export const isJourneyObservationRow = (row: DailyCheckIn) =>
  (typeof row.id === 'string' && (row.id.startsWith('guest-journey:') || row.id.startsWith('account-journey:'))) || 'journeyObservation' in row;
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

const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
function validAccountVisualRow(row: DailyCheckIn): boolean {
  const allowed = ['id','date','time','timeOfDay','createdAt','sleep','wellbeing','visualObservedAt'];
  if (!isObservationDateKey(row.date) || Object.keys(row).some(key=>!allowed.includes(key)) ||
      !Number.isSafeInteger(row.createdAt) || row.createdAt<=0 || !object(row.wellbeing) || !object(row.visualObservedAt)) return false;
  const fields: VisualObservationField[]=[];
  if (row.timeOfDay==='morning') {
    if(row.time!=='' || Object.keys(row.wellbeing).length || !object(row.sleep) || Object.keys(row.sleep).some(key=>!['durationHours','wakeFeeling'].includes(key)))return false;
    if('durationHours' in row.sleep){if(!isSleepDuration(row.sleep.durationHours))return false;fields.push('sleep.durationHours');}
    if('wakeFeeling' in row.sleep){if(!isWakeFeeling(row.sleep.wakeFeeling))return false;fields.push('sleep.wakeFeeling');}
  } else {
    if((row.timeOfDay!=='midday'&&row.timeOfDay!=='evening') || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time) || getCurrentPhase(Number(row.time.slice(0,2)))!==row.timeOfDay || row.sleep!==undefined || Object.keys(row.wellbeing).length!==1 || !isLevelChoice(row.wellbeing.energyLevel))return false;
    fields.push('wellbeing.energyLevel');
  }
  return fields.length>0 && Object.keys(row.visualObservedAt).length===fields.length && fields.every(field=>{
    const stamp=row.visualObservedAt?.[field];
    if(typeof stamp!=='number'||!Number.isSafeInteger(stamp)||stamp<row.createdAt)return false;
    const localStart=Date.parse(`${row.date}T00:00:00Z`);
    if(stamp<localStart-14*3600_000||stamp>=localStart+36*3600_000)return false;
    if(field==='wellbeing.energyLevel'){
      const offset=(Date.parse(`${row.date}T${row.time}:00Z`)-Math.floor(stamp/60_000)*60_000)/60_000;
      if(!Number.isInteger(offset)||offset< -12*60||offset>14*60)return false;
    }
    return true;
  });
}
type ObservationFields = {
  'sleep.durationHours': number;
  'sleep.wakeFeeling': WakeFeeling;
  'wellbeing.energyLevel': number;
};

export function getRecordedCheckInObservation<K extends VisualObservationField>(checkIn: DailyCheckIn, field: K, namespace: JourneyNamespace = 'guest') {
  if (typeof checkIn.id !== 'string' || isDemoCheckInId(checkIn.id) || isJourneyObservationRow(checkIn)) return;
  const phase = checkIn.timeOfDay;
  if (field.startsWith('sleep.') ? phase !== 'morning' : phase !== 'midday' && phase !== 'evening') return;
  if (checkIn.id.startsWith('voice-checkin-') && !(Array.isArray(checkIn.voiceExplicitFields) && checkIn.voiceExplicitFields.includes(field))) return;
  const isQuick = isVisualCheckIn(checkIn);
  if (isQuick && (!validVisualIdentity(checkIn, namespace) || !isObservationDateKey(checkIn.date))) return;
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
  checkIns: DailyCheckIn[], date: string, phase: TimeOfDayPhase, field: K, namespace: JourneyNamespace = 'guest',
): { value: ObservationFields[K]; isQuick: boolean } | undefined {
  if (namespace === 'account' && visualSlot(checkIns, date, phase, namespace).ambiguous) return undefined;
  let best: ReturnType<typeof getRecordedCheckInObservation<K>>;
  let conflict = false;
  for (const checkIn of checkIns) {
    if (checkIn.date !== date || checkIn.timeOfDay !== phase) continue;
    const reading = getRecordedCheckInObservation(checkIn, field, namespace);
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
export function checkInsForEvidenceProgress(checkIns: DailyCheckIn[], namespace: JourneyNamespace = 'guest'): DailyCheckIn[] {
  // Journey answers are categorical facts, not sleep/energy or nutrition evidence.
  checkIns = checkIns.filter(row => !isJourneyObservationRow(row) && (!isVisualCheckIn(row) || (validVisualIdentity(row, namespace) && (namespace !== 'account' || !visualSlot(checkIns,row.date,row.timeOfDay,namespace).ambiguous))));
  if (!checkIns.some(isVisualCheckIn)) return checkIns;
  const slot = (row: DailyCheckIn) => `${row.date}:${row.timeOfDay}`;
  const legacy = checkIns.filter(row => !isVisualCheckIn(row));
  const existing = new Set<string>();
  for (const row of legacy) {
    for (const field of observationFields) {
      if (getRecordedCheckInObservation(row, field, namespace)) existing.add(`${slot(row)}:${field}`);
    }
  }
  const countedVisualSlots = new Set<string>();
  const visual = checkIns.filter(row => {
    if (!isVisualCheckIn(row) || countedVisualSlots.has(slot(row))) return false;
    const newField = observationFields.some(field => getRecordedCheckInObservation(row, field, namespace) && !existing.has(`${slot(row)}:${field}`));
    if (newField) countedVisualSlots.add(slot(row));
    return newField;
  });
  return [...legacy, ...visual];
}
