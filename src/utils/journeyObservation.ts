import type { DailyCheckIn, JourneyObservation, TimeOfDayPhase } from '../types';
import { getLocalDateKey } from './dateKey';
import { getCurrentPhase, isPhaseAvailable } from './phaseAvailability';
import { accountRevisionId, isAccountRevisionId, type JourneyNamespace } from './journeyNamespace';
import { isObservationDateKey } from './visualObservation';

export const journeyMomentChoices = {
  'morning-focus': ['focused', 'energy-dropping', 'distracted', 'pressured'],
  afternoon: ['pause', 'want-snack', 'want-coffee', 'continuing'],
  homecoming: ['relaxed', 'hungry', 'exhausted', 'pressured'],
  'evening-routine': ['unwind', 'phone', 'series', 'ate-snack'],
  'day-end': ['satisfied', 'okay', 'mind-active', 'exhausted'],
} as const;
export type JourneyObservationMoment = keyof typeof journeyMomentChoices;
export type JourneyObservationAnswer = JourneyObservation['answer'];
export const journeyObservationMoments = Object.keys(journeyMomentChoices) as JourneyObservationMoment[];
export const isJourneyObservationMoment = (value: unknown): value is JourneyObservationMoment => journeyObservationMoments.some(moment => moment === value);
export const journeyMomentPhase: Readonly<Record<JourneyObservationMoment, TimeOfDayPhase>> = {
  'morning-focus': 'morning', afternoon: 'midday', homecoming: 'evening', 'evening-routine': 'evening', 'day-end': 'evening',
};
export const journeyObservationId = (date: string, moment: JourneyObservationMoment) => `guest-journey:${date}:${moment}`;
export { isJourneyObservationRow } from './visualObservation';
export const isJourneyAnswer = (moment: JourneyObservationMoment, answer: unknown): answer is JourneyObservationAnswer => journeyMomentChoices[moment].some(value => value === answer);
export const journeyMomentAvailable = (moment: JourneyObservationMoment, now: Date) => isPhaseAvailable(journeyMomentPhase[moment], now.getHours());
const clock = (now: Date) => `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
const validStamp = (stamp: unknown, now: Date): stamp is number => typeof stamp === 'number' && Number.isSafeInteger(stamp) && stamp > 0 && stamp <= now.getTime();
const rowKeys = ['id','date','time','timeOfDay','wellbeing','createdAt','journeyObservation'];

const accountPrefix = (date: string, moment: JourneyObservationMoment) => `account-journey:${date}:${moment}`;
function validRow(row: DailyCheckIn, date: string, moment: JourneyObservationMoment, now: Date, namespace: JourneyNamespace): boolean {
  const observation = row.journeyObservation;
  if (!observation || typeof observation !== 'object' || Object.keys(observation).length !== 3 ||
    (namespace === 'account' ? !isAccountRevisionId(row.id, accountPrefix(date, moment)) : row.id !== journeyObservationId(date, moment)) || row.date !== date || row.timeOfDay !== journeyMomentPhase[moment] ||
    Object.keys(row).some(key => !rowKeys.includes(key)) || !row.wellbeing || typeof row.wellbeing !== 'object' ||
    Array.isArray(row.wellbeing) || Object.keys(row.wellbeing).length !== 0 || observation.moment !== moment || !isJourneyAnswer(moment, observation.answer) ||
    !isObservationDateKey(date) || date > getLocalDateKey(now) || !validStamp(observation.recordedAt, now) || row.createdAt !== observation.recordedAt ||
    typeof row.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time) ||
    !isPhaseAvailable(journeyMomentPhase[moment], Number(row.time.slice(0, 2)))) return false;
  // Date and clock reflect the local zone when answered. The timestamp must
  // be compatible with that clock in some real-world UTC offset; do not
  // reinterpret an old day in the viewer's new timezone.
  const offsetMinutes = (Date.parse(`${date}T${row.time}:00Z`) - Math.floor(observation.recordedAt / 60_000) * 60_000) / 60_000;
  if (!Number.isInteger(offsetMinutes) || offsetMinutes < -12 * 60 || offsetMinutes > 14 * 60) return false;
  return date !== getLocalDateKey(now) || (journeyMomentAvailable(moment, now) && row.time <= clock(now));
}

/** An ambiguous or malformed identity is not evidence and cannot be overwritten. */
export function readJourneyObservation(rows: readonly DailyCheckIn[], date: string, moment: JourneyObservationMoment, now: Date, namespace: JourneyNamespace = 'guest'): { row?: DailyCheckIn; ambiguous: boolean } {
  const matches = rows.filter(row => row?.id === journeyObservationId(date, moment) || row?.id?.startsWith(`${accountPrefix(date, moment)}:`) || row?.id === accountPrefix(date, moment) ||
    (row?.date === date && row.journeyObservation?.moment === moment));
  if (!matches.length) return { ambiguous: false };
  if (matches.length !== 1 || !validRow(matches[0], date, moment, now, namespace)) return { ambiguous: true };
  return { row: matches[0], ambiguous: false };
}

export type JourneyObservationSession = { date: string; moment: JourneyObservationMoment; phase: TimeOfDayPhase; baseline?: DailyCheckIn; ambiguous?: boolean; namespace?: JourneyNamespace };
export type JourneyObservationError = 'expired' | 'conflict' | 'invalid' | 'storage' | 'unknown';
type Result = { ok: true; rows: DailyCheckIn[] } | { ok: false; reason: JourneyObservationError };
export const JOURNEY_CHECK_INS_KEY = 'nimmapp_checkins_v2';
export function saveJourneyObservation(storage: Pick<Storage, 'getItem' | 'setItem'>, rows: DailyCheckIn[], session: JourneyObservationSession, answer: JourneyObservationAnswer | null, now: Date, assertCurrent: () => void): Result {
  const {date, moment, phase, baseline, ambiguous, namespace = 'guest'} = session;
  if(ambiguous)return {ok:false,reason:'conflict'};
  if (!isJourneyObservationMoment(moment) || date !== getLocalDateKey(now) || phase !== getCurrentPhase(now.getHours()) || !journeyMomentAvailable(moment, now)) return { ok:false, reason:'expired' };
  if (answer !== null && !isJourneyAnswer(moment, answer)) return { ok:false, reason:'invalid' };
  const current = readJourneyObservation(rows, date, moment, now, namespace);
  if (current.ambiguous || JSON.stringify(current.row) !== JSON.stringify(baseline)) return { ok:false, reason:'conflict' };
  if (answer === (current.row?.journeyObservation?.answer ?? null)) return { ok:true, rows };
  const stamp = now.getTime();
  if (!validStamp(stamp, now)) return { ok:false, reason:'invalid' };
  let id: string;
  try { id = namespace === 'account' && answer !== null ? accountRevisionId(accountPrefix(date, moment)) : journeyObservationId(date, moment); }
  catch { return { ok:false, reason:'invalid' }; }
  if (namespace === 'account' && answer !== null && rows.some(row => row.id === id)) return { ok:false, reason:'conflict' };
  const remaining = rows.filter(row => row.id !== (namespace === 'account' ? current.row?.id : id));
  const next = answer === null ? remaining : [...remaining, {
    id, date, time: clock(now), timeOfDay: journeyMomentPhase[moment], wellbeing: {}, createdAt: stamp,
    journeyObservation: { moment, answer, recordedAt: stamp } as JourneyObservation,
  }];
  let before: string | null;
  const intended = JSON.stringify(next);
  try {
    assertCurrent();
    before = storage.getItem(JOURNEY_CHECK_INS_KEY);
    if (JSON.stringify(JSON.parse(before ?? '[]')) !== JSON.stringify(rows)) return { ok:false, reason:'conflict' };
    assertCurrent();
  } catch { return { ok:false, reason:'unknown' }; }
  // Single key: no rollback or second write. An API may write and then throw;
  // classify solely from exact durable readback under the same scope lock.
  try { storage.setItem(JOURNEY_CHECK_INS_KEY, intended); } catch { /* classify below */ }
  try {
    assertCurrent();
    const observed = storage.getItem(JOURNEY_CHECK_INS_KEY);
    assertCurrent();
    if (observed === intended) return { ok:true, rows:next };
    if (observed === before) return { ok:false, reason:'storage' };
  } catch { /* outcome is unknown */ }
  return { ok:false, reason:'unknown' };
}
