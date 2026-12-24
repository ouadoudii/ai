import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../../src/types';
import { analyzeNutritionType } from '../../../src/utils/nutritionTypeEngine';
import { buildPatternInsights } from '../../../src/utils/patternInsights';
import { summarizeShortSleepEnergy } from '../../../src/utils/shortSleepEnergy';
import { applyVisualCheckIn, getVisualCheckInSession, isPicturedGuestMeal, saveVisualCheckIn } from '../../../src/utils/visualCheckIn';
import { checkInsForEvidenceProgress, readVisualObservation, visualCheckInId } from '../../../src/utils/visualObservation';

const date = '2026-11-30';
const now = (hour: number, minute = 0) => new Date(2026, 10, 30, hour, minute);
const sourceRow = (other: Partial<DailyCheckIn> = {}): DailyCheckIn => ({
  id: 'manual-checkin', date, time: '07:00', timeOfDay: 'morning', wellbeing: {}, createdAt: +now(7), ...other,
});
const meal = (other: Partial<FoodMoment> = {}): FoodMoment => ({
  id: 'today', title: 'شكشوكة', label: '', category: 'meal', date, time: '', location: '', imageUrl: '', tags: [],
  mealSelection: { kind: 'catalog', id: 'shakshuka' }, createdAt: +now(8), ...other,
});
const data = (result: ReturnType<typeof applyVisualCheckIn>) => {
  if (result.ok === false) throw Error(result.reason);
  return result.data;
};

describe('visual guest check-in', () => {
  it('only offers energy from midday, never writes skipped values, or counts morning energy', () => {
    const source = { checkIns: [], moments: [] };
    expect(getVisualCheckInSession(now(4))).toEqual({ date, sleepAvailable: false, energyPhase: null });
    expect(getVisualCheckInSession(now(10, 59)).energyPhase).toBeNull();
    expect(getVisualCheckInSession(now(11)).energyPhase).toBe('midday');
    expect(getVisualCheckInSession(now(18)).energyPhase).toBe('evening');
    expect(applyVisualCheckIn(source, { date, energyPhase: null }, now(9))).toEqual({ ok: false, reason: 'empty' });
    expect(applyVisualCheckIn(source, { date, energyPhase: null, energy: 1 }, now(9))).toEqual({ ok: false, reason: 'changed' });
    const result = data(applyVisualCheckIn(source, { date, energyPhase: null, wakeFeeling: 'tired' }, now(9)));
    expect(result.checkIns[0].sleep).toEqual({ wakeFeeling: 'tired' });
    expect(result.checkIns[0].wellbeing).toEqual({});
    expect(summarizeShortSleepEnergy(result.checkIns)).toEqual({ pairedDays: 0, lowEnergyDays: 0 });
  });

  it('keeps independent field provenance with manual and explicit voice rows and counts at most one pair', () => {
    const voiceMorning = sourceRow({ id: 'voice-checkin-morning-a', sleep: { durationHours: 6.5, wakeFeeling: 'exhausted' }, voiceExplicitFields: ['sleep.durationHours'] });
    const voiceMidday = sourceRow({ id: 'voice-checkin-midday-a', timeOfDay: 'midday', wellbeing: { energyLevel: 1 }, voiceExplicitFields: [] });
    const legacyWake = sourceRow({ sleep: { wakeFeeling: 'refreshed' }, wellbeing: { note: 'keep me' } });
    const source = { checkIns: [voiceMorning, voiceMidday, legacyWake], moments: [] };
    expect(readVisualObservation(source.checkIns, date, 'morning', 'sleep.durationHours')).toEqual({ value: 6.5, isQuick: false });
    expect(readVisualObservation(source.checkIns, date, 'morning', 'sleep.wakeFeeling')).toEqual({ value: 'refreshed', isQuick: false });
    expect(readVisualObservation(source.checkIns, date, 'midday', 'wellbeing.energyLevel')).toBeUndefined();

    const morning = data(applyVisualCheckIn(source, { date, energyPhase: null, wakeFeeling: 'tired', sleepDuration: 6 }, now(8)));
    const combined = data(applyVisualCheckIn(morning, { date, energyPhase: 'midday', energy: 2 }, now(13)));
    expect(summarizeShortSleepEnergy(combined.checkIns)).toEqual({ pairedDays: 1, lowEnergyDays: 1 });
    const ownLaterSleep = sourceRow({ id: 'legacy-sleep-2', createdAt: +now(9), sleep: { durationHours: 8 } });
    const extraHistory = { ...combined, checkIns: [...combined.checkIns, ownLaterSleep] };
    const corrected = data(applyVisualCheckIn(extraHistory, { date, energyPhase: 'midday', wakeFeeling: 'normal', energy: 4 }, now(14)));
    expect(readVisualObservation(corrected.checkIns, date, 'morning', 'sleep.durationHours')).toEqual({ value: 8, isQuick: false });
    expect(readVisualObservation(corrected.checkIns, date, 'morning', 'sleep.wakeFeeling')).toEqual({ value: 'normal', isQuick: true });
    expect(readVisualObservation(corrected.checkIns, date, 'midday', 'wellbeing.energyLevel')).toEqual({ value: 4, isQuick: true });
    expect(summarizeShortSleepEnergy(corrected.checkIns)).toEqual({ pairedDays: 0, lowEnergyDays: 0 });
    expect(corrected.checkIns.filter(row => row.id === visualCheckInId(date, 'morning'))).toHaveLength(1);
    expect(corrected.checkIns.filter(row => row.id === visualCheckInId(date, 'midday'))).toHaveLength(1);
    expect(corrected.checkIns).toEqual(expect.arrayContaining([voiceMorning, voiceMidday, legacyWake, ownLaterSleep]));
    const removed = data(applyVisualCheckIn(corrected, { date, energyPhase: 'midday', wakeFeeling: null }, now(15)));
    expect(readVisualObservation(removed.checkIns, date, 'morning', 'sleep.wakeFeeling')).toEqual({ value: 'refreshed', isQuick: false });
    expect(removed.checkIns.find(row => row.id === visualCheckInId(date, 'morning'))?.sleep).toEqual({ durationHours: 6 });
  });

  it('updates a chosen same-day pictured entry only and preserves all unrelated fields', () => {
    const first = meal({ mealFullness: 'very-full', fullnessLevel: 4, notes: 'leave this' });
    const own = meal({ id: 'own', mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,valid-local' });
    const yesterday = meal({ id: 'previous', date: '2026-11-29' });
    const unlisted = meal({ id: 'not-listed', mealSelection: { kind: 'unlisted' } });
    const historical = meal({ id: 'historical', mealSelection: undefined });
    const source = { checkIns: [sourceRow()], moments: [first, own, yesterday, unlisted, historical] };
    expect(source.moments.filter(item => isPicturedGuestMeal(item, date)).map(item => item.id)).toEqual(['today', 'own']);
    expect(applyVisualCheckIn(source, { date, energyPhase: 'midday', meal: { id: unlisted.id, hunger: 2 } }, now(13))).toEqual({ ok: false, reason: 'changed' });
    const changed = data(applyVisualCheckIn(source, { date, energyPhase: 'midday', meal: { id: first.id, hunger: 3 } }, now(13)));
    expect(changed.checkIns).toBe(source.checkIns);
    expect(changed.moments[0]).toEqual({ ...first, hungerLevel: 3 });
    const removed = data(applyVisualCheckIn(changed, { date, energyPhase: 'midday', meal: { id: first.id, fullness: null } }, now(13)));
    expect(removed.moments[0].mealFullness).toBeUndefined();
    expect(removed.moments[0].fullnessLevel).toBe(4);
    expect(removed.moments.slice(1)).toEqual(source.moments.slice(1));
  });

  it('rejects stale time and rolls back a combined save if the second key fails', () => {
    const source = { checkIns: [], moments: [meal()] };
    const values = new Map([['nimmapp_moments_v2', JSON.stringify(source.moments)]]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { if (key.includes('checkins')) throw Error('unavailable'); values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    };
    const delta = { date, energyPhase: 'midday' as const, energy: 3, meal: { id: 'today', hunger: 3 } };
    expect(saveVisualCheckIn(storage, source, delta, now(18))).toEqual({ ok: false, reason: 'expired' });
    expect(saveVisualCheckIn(storage, source, delta, now(12))).toEqual({ ok: false, reason: 'storage' });
    expect(values.get('nimmapp_moments_v2')).toBe(JSON.stringify(source.moments));
    expect(values.has('nimmapp_checkins_v2')).toBe(false);
  });

  it('requires a positive finite timestamp for the visual field itself, even when another field and row are newer', () => {
    const legacy = sourceRow({ id: 'voice-checkin-long-sleep', sleep: { durationHours: 8 }, voiceExplicitFields: ['sleep.durationHours'] });
    const energy = sourceRow({ id: 'separate-energy', timeOfDay: 'midday', wellbeing: { energyLevel: 2 } });
    for (const malformed of [undefined, 0, -1, NaN, Infinity, '300']) {
      const visual = sourceRow({
        id: visualCheckInId(date, 'morning'), createdAt: +now(12), sleep: { durationHours: 5, wakeFeeling: 'tired' },
        visualObservedAt: { 'sleep.durationHours': malformed as number, 'sleep.wakeFeeling': +now(12) },
      });
      expect(readVisualObservation([visual, legacy], date, 'morning', 'sleep.durationHours')).toEqual({ value: 8, isQuick: false });
      expect(readVisualObservation([visual, legacy], date, 'morning', 'sleep.wakeFeeling')).toEqual({ value: 'tired', isQuick: true });
      expect(summarizeShortSleepEnergy([visual, legacy, energy])).toEqual({ pairedDays: 0, lowEnergyDays: 0 });
    }
    const visual = sourceRow({
      id: visualCheckInId(date, 'morning'), createdAt: +now(12), sleep: { durationHours: 5 },
      visualObservedAt: { 'sleep.durationHours': +now(8) },
    });
    expect(summarizeShortSleepEnergy([visual, legacy, energy])).toEqual({ pairedDays: 1, lowEnergyDays: 1 });
  });

  it('counts intentional legacy times, genuine new fields/phases, and never a correction or malformed row as additional evidence', () => {
    const legacy = sourceRow({ id: 'voice-checkin-sleep', sleep: { durationHours: 6 }, voiceExplicitFields: ['sleep.durationHours'] });
    const extraLegacy = sourceRow({ id: 'different-observation', time: '08:30', sleep: { durationHours: 6.5 } });
    const correction = sourceRow({
      id: visualCheckInId(date, 'morning'), createdAt: +now(12), sleep: { durationHours: 5 },
      visualObservedAt: { 'sleep.durationHours': +now(8) },
    });
    const corrupt = sourceRow({
      id: visualCheckInId(date, 'midday'), timeOfDay: 'midday', wellbeing: { energyLevel: 2 },
      visualObservedAt: { 'wellbeing.energyLevel': -1 },
    });
    const evening = sourceRow({
      id: visualCheckInId(date, 'evening'), timeOfDay: 'evening', wellbeing: { energyLevel: 2 },
      visualObservedAt: { 'wellbeing.energyLevel': +now(20) },
    });
    const union = [legacy, extraLegacy, correction, corrupt, evening];
    expect(checkInsForEvidenceProgress(union)).toEqual([legacy, extraLegacy, evening]);
    expect(analyzeNutritionType([], union).dataPointsCurrent).toBe(3);
    expect(buildPatternInsights([], union)).toMatchObject([{ id: 'learning', evidenceCount: 3 }]);
    const newField = { ...correction, sleep: { durationHours: 5, wakeFeeling: 'tired' as const },
      visualObservedAt: { ...correction.visualObservedAt, 'sleep.wakeFeeling': +now(8) } };
    expect(analyzeNutritionType([], [...union, newField]).dataPointsCurrent).toBe(4);
    expect(legacy.sleep).toEqual({ durationHours: 6 });
  });

});

describe('visual check-in verified storage transaction', () => {
  const delta = { date, energyPhase: 'midday' as const, energy: 3, meal: { id: 'today', fullness: 'comfortably-full' as const } };
  const keys = ['nimmapp_moments_v2', 'nimmapp_checkins_v2'];
  const fixture = () => {
    const source = { checkIns: [], moments: [meal()] };
    const original = JSON.stringify(source.moments);
    const values = new Map([[keys[0], original]]);
    const writes: string[] = [];
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { writes.push(key); values.set(key, value); },
      removeItem: (key: string) => { writes.push(key); values.delete(key); },
    };
    return { source, original, values, writes, storage };
  };

  it('verifies both candidate arrays on success and does not write unchanged keys', () => {
    const f = fixture();
    const result = saveVisualCheckIn(f.storage, f.source, delta, now(12));
    expect(result).toMatchObject({ ok: true, data: { moments: [{ mealFullness: 'comfortably-full' }], checkIns: [{ wellbeing: { energyLevel: 3 } }] } });
    expect(f.writes).toEqual(keys);
    const single = fixture();
    expect(saveVisualCheckIn(single.storage, single.source, { ...delta, energy: undefined }, now(12))).toMatchObject({ ok: true });
    expect(single.writes).toEqual([keys[0]]);
  });

  it('returns verified partial when both the second write and first rollback throw', () => {
    const f = fixture();
    const set = f.storage.setItem;
    f.storage.setItem = (key, value) => {
      if (key === keys[1] || value === f.original) throw Error('denied');
      set(key, value);
    };
    expect(saveVisualCheckIn(f.storage, f.source, delta, now(12))).toMatchObject({
      ok: false, reason: 'partial', data: { moments: [{ mealFullness: 'comfortably-full' }], checkIns: [] },
      raw: [expect.any(String), null],
    });
    expect(f.values.has(keys[1])).toBe(false);
  });

  it('rolls back even when write mutates before throwing, and verifies unchanged', () => {
    const f = fixture();
    const set = f.storage.setItem;
    f.storage.setItem = (key, value) => { set(key, value); if (key === keys[1]) throw Error('after write'); };
    expect(saveVisualCheckIn(f.storage, f.source, delta, now(12))).toEqual({ ok: false, reason: 'storage' });
    expect(f.values.get(keys[0])).toBe(f.original);
    expect(f.values.has(keys[1])).toBe(false);
    expect(f.writes).toEqual([keys[0], keys[1], keys[1], keys[0]]);
  });

  it('refuses silent no-op and never claims unrelated or unreadable bytes are unchanged', () => {
    const silent = fixture();
    silent.storage.setItem = () => undefined;
    expect(saveVisualCheckIn(silent.storage, silent.source, delta, now(12))).toEqual({ ok: false, reason: 'storage' });
    const different = fixture();
    different.storage.setItem = (key) => { different.values.set(key, '[]'); };
    expect(saveVisualCheckIn(different.storage, different.source, delta, now(12))).toEqual({ ok: false, reason: 'unknown' });
    expect(different.values.get(keys[0])).toBe('[]');
    const unreadable = fixture();
    const get = unreadable.storage.getItem;
    unreadable.storage.getItem = key => { if (unreadable.writes.length) throw Error('read denied'); return get(key); };
    expect(saveVisualCheckIn(unreadable.storage, unreadable.source, delta, now(12))).toEqual({ ok: false, reason: 'unknown' });
  });

  it('performs no write on malformed/read denied preimage, mismatched source, or invalid delta', () => {
    for (const invalid of ['malformed', '[]', '[{}]']) {
      const f = fixture();
      f.values.set(keys[1], invalid);
      if (invalid === '[]') f.values.set(keys[0], '[]');
      expect(saveVisualCheckIn(f.storage, f.source, delta, now(12))).toEqual({ ok: false, reason: 'unknown' });
      expect(f.writes).toEqual([]);
    }
    const denied = fixture();
    denied.storage.getItem = () => { throw Error('denied'); };
    expect(saveVisualCheckIn(denied.storage, denied.source, delta, now(12))).toEqual({ ok: false, reason: 'unknown' });
    expect(denied.writes).toEqual([]);
    const invalid = fixture();
    expect(saveVisualCheckIn(invalid.storage, invalid.source, delta, now(18))).toEqual({ ok: false, reason: 'expired' });
    expect(invalid.writes).toEqual([]);
  });

  it('never rolls back or writes another key after scope invalidation', () => {
    const f = fixture();
    expect(saveVisualCheckIn(f.storage, f.source, delta, now(12), {}, () => {
      if (f.writes.length) throw Error('scope invalidated');
    })).toEqual({ ok: false, reason: 'unknown' });
    expect(f.writes).toEqual([keys[0]]);
  });
});
