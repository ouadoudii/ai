import type { DailyCheckIn, FoodMoment, MealFullness, TimeOfDayPhase, VisualObservationField } from '../types';
import { getLocalDateKey } from './dateKey';
import { getCurrentPhase, isPhaseAvailable } from './phaseAvailability';
import { getCatalogDish, mealFullnessLabels } from './visualMealCatalog';
import { isLevelChoice, isSleepDuration, isWakeFeeling, visualCheckInId, type WakeFeeling } from './visualObservation';

export const VISUAL_CHECK_INS_STORAGE_KEY = 'nimmapp_checkins_v1';
export const VISUAL_MEALS_STORAGE_KEY = 'nimmapp_moments_v1';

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
type SaveOptions = { refreshEnergyClock?: boolean };
type VisualResult = { ok: true; data: Update } | { ok: false; reason: 'expired' | 'changed' | 'empty' | 'storage' };

export function applyVisualCheckIn(
  source: Update, delta: VisualCheckInDelta, now: Date, options: SaveOptions = {},
): VisualResult {
  const session = getVisualCheckInSession(now);
  if (session.date !== delta.date || (delta.energy !== undefined && session.energyPhase !== delta.energyPhase)) return { ok: false, reason: 'expired' };
  if ((delta.sleepDuration !== undefined && (!session.sleepAvailable || (delta.sleepDuration !== null && !isSleepDuration(delta.sleepDuration)))) ||
      (delta.wakeFeeling !== undefined && (!session.sleepAvailable || (delta.wakeFeeling !== null && !isWakeFeeling(delta.wakeFeeling)))) ||
      (delta.energy !== undefined && (!session.energyPhase || (delta.energy !== null && !isLevelChoice(delta.energy)))) ||
      (delta.meal?.hunger != null && !isLevelChoice(delta.meal.hunger)) ||
      (delta.meal?.fullness != null && !isMealFullness(delta.meal.fullness))) return { ok: false, reason: 'changed' };

  let { checkIns, moments } = source;
  const nowMs = now.getTime();
  const updatePhase = (
    phase: TimeOfDayPhase, edit: (row: DailyCheckIn, setStamp: (field: VisualObservationField, present: boolean) => void) => boolean,
  ) => {
    const id = visualCheckInId(delta.date, phase);
    const old = checkIns.find(item => item.id === id);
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
    const remaining = checkIns.filter(item => item.id !== id);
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
        if (options.refreshEnergyClock) row.time = recordedClock(now);
      }
      stamp('wellbeing.energyLevel', delta.energy !== null);
      return true;
    });
  }
  const meal = delta.meal;
  if (meal && (meal.hunger !== undefined || meal.fullness !== undefined)) {
    const subject = moments.find(item => item.id === meal.id && isPicturedGuestMeal(item, delta.date));
    if (!subject) return { ok: false, reason: 'changed' };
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

export function saveVisualCheckIn(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  source: Update, delta: VisualCheckInDelta, now: Date, options?: SaveOptions,
): VisualResult {
  const result = applyVisualCheckIn(source, delta, now, options);
  if (!result.ok) return result;
  const changes: Array<[string, DailyCheckIn[] | FoodMoment[]]> = [];
  if (source.moments !== result.data.moments) changes.push([VISUAL_MEALS_STORAGE_KEY, result.data.moments]);
  if (source.checkIns !== result.data.checkIns) changes.push([VISUAL_CHECK_INS_STORAGE_KEY, result.data.checkIns]);
  const previous: Array<[string, string | null]> = [];
  try {
    for (const [key, values] of changes) {
      const old = storage.getItem(key);
      storage.setItem(key, JSON.stringify(values));
      previous.push([key, old]);
    }
  } catch {
    for (const [key, old] of previous.reverse()) {
      try { if (old === null) storage.removeItem(key); else storage.setItem(key, old); } catch { /* Local storage itself became unavailable. */ }
    }
    return { ok: false, reason: 'storage' };
  }
  return result;
}
