import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment, MealSelection } from '../../src/types';
import { getGuestDayReviews, guestReviewCategory, guestReviewImage, guestReviewTime } from '../../src/utils/guestDayReview';

const now = new Date('2026-01-09T12:00:00Z');
const date = '2026-01-02';
const meal = (id: string, day = date, extra: Partial<FoodMoment> = {}): FoodMoment => ({ id, date: day, title: 'Harira', category: 'lunch', time: '', label: 'Meal', location: '', imageUrl: '', tags: [], createdAt: 1, ...extra });
const check = (day: string, phase: DailyCheckIn['timeOfDay'], extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({ id: `visual-checkin:${day}:${phase}`, date: day, timeOfDay: phase, time: '', createdAt: 1, wellbeing: {}, ...extra });

describe('guest review raw evidence', () => {
  it('returns no invented dates and includes sole real meal and check-in-only dates', () => {
    const rows = [meal('one'), meal('moment-1', '2026-01-03'), meal('blank', '2026-01-04', { title: ' ' }), meal('bad-date', '2026-02-30'), meal('bad-choice', '2026-01-05', { mealSelection: { kind: 'catalog', id: 'missing' } as MealSelection }), meal('duplicate', '2026-01-06'), meal('duplicate', '2026-01-07')];
    const checks = [check('2026-01-01', 'morning', { sleep: { durationHours: 6.5 }, visualObservedAt: { 'sleep.durationHours': 100 } })];
    const before = JSON.stringify([rows, checks]);
    expect(getGuestDayReviews([], [], now)).toEqual([]);
    expect(getGuestDayReviews(rows, checks, now).map(day => [day.date, day.meals.map(row => row.id), day.duration])).toEqual([[date, ['one'], undefined], ['2026-01-01', [], 6.5]]);
    expect(JSON.stringify([rows, checks])).toEqual(before);
  });
  it('keeps local calendar date instead of re-bucketing by UTC observation stamp and leaves unknown time and category unknown', () => {
    const stamp = Date.parse('2026-01-01T23:40:00Z');
    const raw = [meal('no-clock'), meal('clock', date, { time: '00:20' }), meal('invalid-clock', date, { time: '24:05' })];
    const rows = [check(date, 'morning', { sleep: { durationHours: 7, wakeFeeling: 'normal' }, visualObservedAt: { 'sleep.durationHours': stamp, 'sleep.wakeFeeling': stamp } })];
    const [day] = getGuestDayReviews(raw, rows, now);
    expect(day).toMatchObject({ date, duration: 7, wake: 'normal' });
    expect(day.meals.map(m => m.id)).toEqual(['clock', 'invalid-clock', 'no-clock']);
    expect(guestReviewTime('24:05')).toBeUndefined();
    expect(guestReviewTime('00:20')).toBe('00:20');
    expect(guestReviewCategory('meal')).toBeUndefined();
    expect(guestReviewCategory('coffee')).toBe('coffee');
  });
  it('omits conflicting newest equal stamps, rejects forged/missing/future visual stamps and never interprets legacy or voice values', () => {
    const morning = (duration: number, stamp: number) => check(date, 'morning', { sleep: { durationHours: duration, wakeFeeling: 'normal' }, visualObservedAt: { 'sleep.durationHours': stamp, 'sleep.wakeFeeling': stamp } });
    const checks = [morning(6, 10), morning(7, 20), morning(8, 20),
      check(date, 'morning', { id: 'voice-checkin-1', sleep: { durationHours: 9 }, voiceExplicitFields: ['sleep.durationHours'] }),
      check(date, 'morning', { id: 'malformed', sleep: { durationHours: 10 }, visualObservedAt: { 'sleep.durationHours': 40 } }),
      check(date, 'midday', { wellbeing: { energyLevel: 2 }, visualObservedAt: { 'wellbeing.energyLevel': 15 } }),
      check(date, 'midday', { wellbeing: { energyLevel: 3 } }),
      check(date, 'evening', { wellbeing: { energyLevel: 4 }, visualObservedAt: { 'wellbeing.energyLevel': now.valueOf() + 1 } }),
      check('2026-01-03', 'morning', { wellbeing: { energyLevel: 5 }, visualObservedAt: { 'wellbeing.energyLevel': 10 } }),
    ];
    expect(getGuestDayReviews([], checks, now)).toEqual([{ date, meals: [], duration: undefined, wake: 'normal', midday: 2, evening: undefined }]);
    expect(getGuestDayReviews([], [...checks, morning(5, 21)], now)[0].duration).toBe(5);
  });
  it('only references explicitly selected bundled or local raster photo bytes', () => {
    const base = meal('a');
    expect(guestReviewImage({ ...base, imageUrl: 'https://example.com/photo' })).toBeUndefined();
    expect(guestReviewImage({ ...base, imageUrl: 'data:image/svg+xml;base64,AAAA' })).toBeUndefined();
    expect(guestReviewImage({ ...base, imageUrl: 'data:image/jpeg;base64,AA A=' })).toBeUndefined();
    expect(guestReviewImage({ ...base, mealSelection: { kind: 'unlisted' }, imageUrl: 'data:image/jpeg;base64,AAAA' })).toBeUndefined();
    expect(guestReviewImage({ ...base, mealSelection: { kind: 'catalog', id: 'shakshuka' }, imageUrl: 'https://example.com/photo' })).toMatch(/^data:image\//);
  });
});
