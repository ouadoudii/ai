import { hasAmbiguousMomentIdentity, hasMalformedVisualMealHunger } from "./momentTags";
import type { DailyCheckIn, FoodMoment, MealFullness, TimeOfDayPhase, VisualObservationField } from '../types';
import { validCheckIn, validMoment } from '../storageMigration';
import { getLocalDateKey } from './dateKey';
import { getCurrentPhase, isPhaseAvailable } from './phaseAvailability';
import { getCatalogDish, mealFullnessLabels } from './visualMealCatalog';
import { accountRevisionId, type JourneyNamespace } from './journeyNamespace';
import { accountVisualPrefix, visualSlot, isJourneyObservationRow, isLevelChoice, isSleepDuration, isWakeFeeling, visualCheckInId, type WakeFeeling } from './visualObservation';

export const VISUAL_CHECK_INS_STORAGE_KEY = 'nimmapp_checkins_v2';
export const VISUAL_MEALS_STORAGE_KEY = 'nimmapp_moments_v2';

export type VisualCheckInDelta = {
  date: string;
  energyPhase: 'midday' | 'evening' | null;
  sleepDuration?: number | null;
  wakeFeeling?: WakeFeeling | null;
  energy?: number | null;
  meal?: { id: string; hunger?: number | null; fullness?: MealFullness | null };
};

export type VisualCheckInSession = { date: string; sleepAvailable: boolean; energyPhase: VisualCheckInDelta['energyPhase'] };
export const getVisualCheckInSession = (now: Date): VisualCheckInSession => {
  const phase = getCurrentPhase(now.getHours());
  return {
    date: getLocalDateKey(now),
    sleepAvailable: isPhaseAvailable('morning', now.getHours()),
    energyPhase: phase === 'morning' ? null : phase,
  };
};

export const isPicturedGuestMeal = (moment: FoodMoment, date: string): boolean =>
  moment.date === date && (Boolean(getCatalogDish(moment.mealSelection)) ||
    (moment.mealSelection?.kind === 'own-photo' && /^data:image\/jpeg;base64,/.test(moment.imageUrl)));

export const visualMealFullnessChoices = Object.keys(mealFullnessLabels.en) as MealFullness[];
const isMealFullness = (value: unknown): value is MealFullness =>
  visualMealFullnessChoices.some(choice => value === choice);
const recordedClock = (now: Date) => `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

type Update = { checkIns: DailyCheckIn[]; moments: FoodMoment[] };
type SaveOptions = { refreshEnergyClock?: boolean; namespace?: JourneyNamespace };
type VisualResult = { ok: true; data: Update } | { ok: false; reason: 'expired' | 'changed' | 'empty' | 'storage' };

export function applyVisualCheckIn(
  source: Update, delta: VisualCheckInDelta, now: Date, options: SaveOptions = {},
): VisualResult {
  const namespace = options.namespace ?? 'guest';
  const session = getVisualCheckInSession(now);
  if (session.date !== delta.date || (delta.energy !== undefined && session.energyPhase !== delta.energyPhase)) return { ok: false, reason: 'expired' };
  if ((delta.sleepDuration !== undefined && (!session.sleepAvailable || (delta.sleepDuration !== null && !isSleepDuration(delta.sleepDuration)))) ||
      (delta.wakeFeeling !== undefined && (!session.sleepAvailable || (delta.wakeFeeling !== null && !isWakeFeeling(delta.wakeFeeling)))) ||
      (delta.energy !== undefined && (!session.energyPhase || (delta.energy !== null && !isLevelChoice(delta.energy)))) ||
      (delta.meal?.hunger != null && !isLevelChoice(delta.meal.hunger)) ||
      (delta.meal?.fullness != null && !isMealFullness(delta.meal.fullness))) return { ok: false, reason: 'changed' };

  // A malformed journey row may alias a visual slot. Do not repair, overwrite
  // or remove it as part of a combined check-in; no other field may be saved
  // from that transaction either.
  const touched = new Set<string>();
  if (delta.sleepDuration !== undefined || delta.wakeFeeling !== undefined) touched.add(visualCheckInId(delta.date, 'morning'));
  if (delta.energy !== undefined && session.energyPhase) touched.add(visualCheckInId(delta.date, session.energyPhase));
  if (source.checkIns.some(row => touched.has(row.id) && isJourneyObservationRow(row))) return { ok: false, reason: 'changed' };

  if (namespace === 'guest' && source.checkIns.some(row=>row.id.startsWith('account-visual-checkin:') && (touched.has(visualCheckInId(row.date,row.timeOfDay)) || [...touched].some(id=>row.id.startsWith(`account-${id}:`))))) return {ok:false,reason:'changed'};
  if (namespace === 'account' && (['morning','midday','evening'] as const).some(phase=>{
    if(!touched.has(visualCheckInId(delta.date,phase)))return false;
    const slot=visualSlot(source.checkIns,delta.date,phase,namespace,now);
    return slot.ambiguous || Boolean(slot.row && (slot.row.createdAt>now.getTime() || Object.values(slot.row.visualObservedAt??{}).some(stamp=>stamp>now.getTime())));
  })) return { ok:false, reason:'changed' };
  let { checkIns, moments } = source;
  let revisionFailed = false;
  const nowMs = now.getTime();
  const updatePhase = (
    phase: TimeOfDayPhase, edit: (row: DailyCheckIn, setStamp: (field: VisualObservationField, present: boolean) => void) => boolean,
  ) => {
    const id = visualCheckInId(delta.date, phase);
    const old = namespace === 'account' ? visualSlot(checkIns,delta.date,phase,namespace,now).row : checkIns.find(item => item.id === id);
    const row: DailyCheckIn = {
      id, date: delta.date, timeOfDay: phase,
      // The report's creation time is known; waking time is not.
      time: phase === 'morning' ? '' : recordedClock(now),
      createdAt: nowMs, ...old,
      sleep: old?.sleep ? { ...old.sleep } : undefined,
      wellbeing: { ...old?.wellbeing },
      visualObservedAt: { ...old?.visualObservedAt },
    };
    if (!edit(row, (field, present) => {
      if (present) row.visualObservedAt![field] = nowMs;
      else delete row.visualObservedAt![field];
    })) return;
    if (row.sleep && Object.keys(row.sleep).length === 0) delete row.sleep;
    // Erase only our emptied quick row, not prior history or unrelated values.
    const remaining = checkIns.filter(item => item.id !== (namespace === 'account' ? old?.id : id));
    if (namespace === 'account' && (row.sleep || row.food || row.coachSummary || Object.keys(row.wellbeing).length)) {
      try { row.id = accountRevisionId(accountVisualPrefix(delta.date,phase)); } catch {revisionFailed=true;return;}
      if(checkIns.some(item=>item.id===row.id)){revisionFailed=true;return;}
    }
    checkIns = row.sleep || row.food || row.coachSummary || Object.keys(row.wellbeing).length ? [row, ...remaining] : remaining;
  };

  if (delta.sleepDuration !== undefined || delta.wakeFeeling !== undefined) {
    updatePhase('morning', (row, stamp) => {
      row.sleep ??= {};
      let changed = false;
      if (delta.sleepDuration !== undefined && (delta.sleepDuration !== null || row.sleep.durationHours !== undefined)) {
        if (delta.sleepDuration === null) delete row.sleep.durationHours;
        else row.sleep.durationHours = delta.sleepDuration;
        stamp('sleep.durationHours', delta.sleepDuration !== null);
        changed = true;
      }
      if (delta.wakeFeeling !== undefined && (delta.wakeFeeling !== null || row.sleep.wakeFeeling !== undefined)) {
        if (delta.wakeFeeling === null) delete row.sleep.wakeFeeling;
        else row.sleep.wakeFeeling = delta.wakeFeeling;
        stamp('sleep.wakeFeeling', delta.wakeFeeling !== null);
        changed = true;
      }
      return changed;
    });
  }
  if (delta.energy !== undefined && session.energyPhase) {
    updatePhase(session.energyPhase, (row, stamp) => {
      if (delta.energy === null && row.wellbeing.energyLevel === undefined) return false;
      if (delta.energy === null) delete row.wellbeing.energyLevel;
      else {
        row.wellbeing.energyLevel = delta.energy;
        // The Discoveries action records energy now; a malformed/future clock
        // on a stale visual row must not invalidate today's new explicit answer.
        if (options.refreshEnergyClock || namespace==='account') row.time = recordedClock(now);
      }
      stamp('wellbeing.energyLevel', delta.energy !== null);
      return true;
    });
  }
  if (revisionFailed) return {ok:false,reason:'changed'};
  const meal = delta.meal;
  if (meal && (meal.hunger !== undefined || meal.fullness !== undefined)) {
    const subject = moments.find(item => item.id === meal.id && isPicturedGuestMeal(item, delta.date));
    if (!subject || hasAmbiguousMomentIdentity(moments, meal.id) ||
        (meal.hunger !== undefined && hasMalformedVisualMealHunger(subject))) return { ok: false, reason: 'changed' };
    const next = { ...subject };
    if (meal.hunger === null) delete next.hungerLevel;
    else if (meal.hunger !== undefined) next.hungerLevel = meal.hunger;
    if (meal.fullness === null) delete next.mealFullness;
    else if (meal.fullness !== undefined) next.mealFullness = meal.fullness;
    if (next.hungerLevel !== subject.hungerLevel || next.mealFullness !== subject.mealFullness) {
      moments = moments.map(item => item.id === subject.id ? next : item);
    }
  }
  return checkIns === source.checkIns && moments === source.moments
    ? { ok: false, reason: 'empty' } : { ok: true, data: { checkIns, moments } };
}

export type VisualJournalRaw = readonly [string | null, string | null];
const journalKeys = [VISUAL_MEALS_STORAGE_KEY, VISUAL_CHECK_INS_STORAGE_KEY] as const;
export const readVisualJournalRaw = (storage: Pick<Storage, 'getItem'>): VisualJournalRaw =>
  [storage.getItem(journalKeys[0]), storage.getItem(journalKeys[1])];
export const equalVisualJournalRaw = (a: VisualJournalRaw, b: VisualJournalRaw) =>
  a[0] === b[0] && a[1] === b[1];

function decodeVisualJournal(raw: VisualJournalRaw): Update {
  const moments: unknown = JSON.parse(raw[0] ?? '[]');
  const checkIns: unknown = JSON.parse(raw[1] ?? '[]');
  if (!Array.isArray(moments) || !moments.every(validMoment) ||
      !Array.isArray(checkIns) || !checkIns.every(validCheckIn)) throw Error('Invalid journal');
  return { moments, checkIns };
}
type SaveResult = { ok: true; raw: VisualJournalRaw; data: Update } | Extract<VisualResult, { ok: false }> |
  { ok: false; reason: 'partial'; raw: VisualJournalRaw; data: Update } |
  { ok: false; reason: 'unknown' };

export function saveVisualCheckIn(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  source: Update, delta: VisualCheckInDelta, now: Date, options?: SaveOptions,
  assertCurrent: () => void = () => undefined, expectedRaw?: VisualJournalRaw,
): SaveResult {
  const result = applyVisualCheckIn(source, delta, now, options);
  if (result.ok === false) return result;
  let before: VisualJournalRaw;
  let intended: VisualJournalRaw;
  try {
    assertCurrent();
    before = readVisualJournalRaw(storage);
    if (expectedRaw && !equalVisualJournalRaw(before, expectedRaw)) return { ok: false, reason: 'unknown' };
    const decoded = decodeVisualJournal(before);
    if (JSON.stringify(decoded.moments) !== JSON.stringify(source.moments) ||
        JSON.stringify(decoded.checkIns) !== JSON.stringify(source.checkIns)) return { ok: false, reason: 'unknown' };
    intended = [
      source.moments !== result.data.moments ? JSON.stringify(result.data.moments) : before[0],
      source.checkIns !== result.data.checkIns ? JSON.stringify(result.data.checkIns) : before[1],
    ];
    decodeVisualJournal(intended);
    assertCurrent();
  } catch { return { ok: false, reason: 'unknown' }; }

  const attempted: number[] = [];
  try {
    for (const index of [0, 1] as const) {
      if (before[index] === intended[index]) continue;
      assertCurrent();
      // A Storage implementation can mutate and then throw.
      attempted.push(index);
      storage.setItem(journalKeys[index], intended[index]!);
      if (storage.getItem(journalKeys[index]) !== intended[index]) throw Error('Write not confirmed');
    }
  } catch {
    for (const index of attempted.reverse()) {
      try {
        assertCurrent();
        const current = storage.getItem(journalKeys[index]);
        // Never overwrite unrecognized data. Only restore our own attempted write.
        if (current !== intended[index] || current === before[index]) continue;
        const old = before[index];
        if (old === null) storage.removeItem(journalKeys[index]);
        else storage.setItem(journalKeys[index], old);
      } catch { /* Classification depends on verified readback, not rollback success claims. */ }
    }
  }

  try {
    assertCurrent();
    const raw = readVisualJournalRaw(storage);
    const data = decodeVisualJournal(raw);
    assertCurrent();
    if (equalVisualJournalRaw(raw, intended)) return { ok: true, raw, data };
    if (equalVisualJournalRaw(raw, before)) return { ok: false, reason: 'storage' };
    if (raw.every((value, index) => value === before[index] || value === intended[index]))
      return { ok: false, reason: 'partial', raw, data };
  } catch { /* Cannot attest which changes came to rest. */ }
  return { ok: false, reason: 'unknown' };
}
