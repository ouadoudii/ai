import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../src/types';
import { getLocalDateKey } from '../../src/utils/dateKey';
import { getGuestInsightsOverview } from '../../src/utils/guestInsightsOverview';

const now = new Date(2026, 0, 9, 14);
const date = getLocalDateKey(now);
const meal = (id: string, day: string, extra: Partial<FoodMoment> = {}): FoodMoment => ({ id, date: day, title: 'Meal', category: 'lunch', time: '', label: '', location: '', imageUrl: '', tags: [], createdAt: 1, ...extra });
const check = (day: string, phase: DailyCheckIn['timeOfDay'], extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({ id: `visual-checkin:${day}:${phase}`, date: day, timeOfDay: phase, time: '', createdAt: 1, wellbeing: {}, ...extra });
const sleep = (day: string) => check(day, 'morning', { sleep: { wakeFeeling: 'normal' }, visualObservedAt: { 'sleep.wakeFeeling': 10 } });
const energy = (day: string, extra: Partial<DailyCheckIn> = {}) => check(day, 'midday', { time: '12:00', wellbeing: { energyLevel: 3 }, visualObservedAt: { 'wellbeing.energyLevel': 20 }, ...extra });

describe('guest recorded-day insights', () => {
  it('counts unique observed days, not date spans, rows or category sums, with partial sleep', () => {
    const meals = [meal('a', '2026-01-03'), meal('b', date), meal('c', date)];
    const checks = [sleep(date), sleep('2026-01-02'), energy(date), energy('2026-01-03')];
    const before = JSON.stringify([meals, checks]);
    expect(getGuestInsightsOverview(meals, checks, now)).toEqual({ total: 3, mealDays: 2, sleepDays: 2, energyDays: 2, latestDate: date });
    expect(JSON.stringify([meals, checks])).toBe(before);
  });
  it('rejects future dates/stamps and times, malformed fields, demo, duplicate identities and legacy check-in provenance', () => {
    const meals = [meal('moment-1', date), meal('blank', date, { title: '' }), meal('future', '2026-01-10'), meal('invalid-date', '2026-02-30'),
      meal('future-stamp', date, { createdAt: now.valueOf()+1 }), meal('invalid-stamp', date, { createdAt: -1 }), meal('future-clock', date, { time: '14:01' }), meal('invalid-clock', '2026-01-02', { time: '99:99' }),
      meal('dup', date), meal('dup', '2026-01-01'), meal('bad-catalog', date, { mealSelection: { kind: 'catalog', id: 'bogus' } })];
    const checks = [sleep('2026-01-10'), energy(date, { time: '15:00' }), energy('2026-01-06', { time: '03:00' }), energy('2026-01-05', { visualObservedAt: { 'wellbeing.energyLevel': now.valueOf()+1 } }), energy('2026-01-04', { id: 'legacy' }), energy('2026-01-03'), energy('2026-01-03', { wellbeing: { energyLevel: 4 } })];
    expect(getGuestInsightsOverview(meals, checks, now)).toEqual({ total: 0, mealDays: 0, sleepDays: 0, energyDays: 0, latestDate: null });
  });
  it('recomputes at local time/date boundaries and after edits or removals, without persisting', () => {
    const rows = [meal('a', date, { time: '14:01' }), meal('b', '2026-01-08')];
    expect(getGuestInsightsOverview(rows, [], now)).toMatchObject({ total: 1, latestDate: '2026-01-08' });
    const later = new Date(2026, 0, 9, 14, 1);
    expect(getGuestInsightsOverview(rows, [], later)).toMatchObject({ total: 2, latestDate: date });
    expect(getGuestInsightsOverview([rows[1]], [], later)).toMatchObject({ total: 1, latestDate: '2026-01-08' });
    expect(getGuestInsightsOverview([{ ...rows[0], date: '2026-01-10' }], [], later)).toMatchObject({ total: 0, latestDate: null });
    expect(getGuestInsightsOverview([{ ...rows[0], date: '2026-01-10' }], [], new Date(2026, 0, 10, 15))).toMatchObject({ total: 1, latestDate: '2026-01-10' });
  });
});
