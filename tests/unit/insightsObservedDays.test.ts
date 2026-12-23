import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../src/types';
import { countInsightsObservedDays } from '../../src/utils/insightsObservedDays';

const meal = (id: string, date: string, title = 'Harira'): FoodMoment => ({
  id, date, title, time: '23:59', label: 'Meal', category: 'dinner',
  location: '', imageUrl: '', tags: [], createdAt: 1,
});
const check = (id: string, date: string, data: Partial<DailyCheckIn> = {}): DailyCheckIn => ({
  id, date, time: '12:00', timeOfDay: 'midday', wellbeing: {}, createdAt: 1, ...data,
});

describe('distinct observed calendar days in discoveries', () => {
  it('returns zero for no observations rather than a synthetic day', () => {
    expect(countInsightsObservedDays([], [])).toBe(0);
  });

  it('deduplicates meal and check-in dates, excludes demo entries and uses calendar keys without date rollover', () => {
    const meals = [
      meal('real-1', '2024-02-29'), meal('real-2', '2024-02-29'),
      meal('real-3', '2024-03-02'), meal('moment-2', '2024-03-04'),
      meal('real-4', '2023-02-29'), meal('real-5', '2024-2-29'),
      meal('real-6', '2024-03-03T23:00:00Z'), meal('empty', '2024-03-09', ' '),
    ];
    const checks = [
      check('real-check-1', '2024-02-29', { wellbeing: { energyLevel: 3 } }),
      check('real-check-2', '2024-03-01', { timeOfDay: 'morning', sleep: { durationHours: 7 } }),
      check('checkin-2', '2024-03-05', { wellbeing: { energyLevel: 5 } }),
      check('bad-date', '2024-04-31', { wellbeing: { energyLevel: 5 } }),
      check('empty', '2024-03-08', { coachSummary: 'Generated' }),
    ];
    const before = JSON.stringify([meals, checks]);
    expect(countInsightsObservedDays(meals, checks)).toBe(3);
    expect(JSON.stringify([meals, checks])).toBe(before);
  });

  it('counts explicit quick observations only and rejects mistyped keys or absent timestamps', () => {
    expect(countInsightsObservedDays([], [
      check('visual-checkin:2026-03-01:midday', '2026-03-01', { wellbeing: { energyLevel: 4 }, visualObservedAt: { 'wellbeing.energyLevel': 2 } }),
      check('visual-checkin:2026-03-02:midday', '2026-03-02', { wellbeing: { energyLevel: 4 } }),
      check('visual-checkin:2026-03-03:evening', '2026-03-03', { wellbeing: { energyLevel: 4 }, visualObservedAt: { 'wellbeing.energyLevel': 2 } }),
      check('visual-checkin:2026-03-04:midday', '2026-03-04', { wellbeing: { energyLevel: 9 }, visualObservedAt: { 'wellbeing.energyLevel': 2 } }),
    ])).toBe(1);
  });

  it('ignores voice-inferred or empty facts and accepts explicitly reported valid facts', () => {
    expect(countInsightsObservedDays([], [
      check('voice-checkin-1-0', '2026-03-01', { wellbeing: { energyLevel: 4, voiceTranscription: 'note' } }),
      check('voice-checkin-2-0', '2026-03-02', { wellbeing: { energyLevel: 4 }, voiceExplicitFields: ['wellbeing.energyLevel'] }),
      check('voice-checkin-3-0', '2026-03-03', { wellbeing: { note: 'inferred summary' }, voiceExplicitFields: ['wellbeing.energyLevel'] }),
      check('voice-checkin-4-0', '2026-03-04', { wellbeing: { waterGlasses: 0 }, voiceExplicitFields: ['wellbeing.waterGlasses'] }),
      check('voice-checkin-5-0', '2026-03-05', { wellbeing: { energyLevel: NaN }, voiceExplicitFields: ['wellbeing.energyLevel'] }),
    ])).toBe(2);
  });

  it('derives the count anew upon changes and keeps a day with other observations', () => {
    const meals = [meal('a', '2026-03-01'), meal('b', '2026-03-01'), meal('c', '2026-03-02')];
    expect(countInsightsObservedDays(meals, [])).toBe(2);
    expect(countInsightsObservedDays(meals.slice(1), [])).toBe(2);
    expect(countInsightsObservedDays(meals.slice(2), [])).toBe(1);
    expect(countInsightsObservedDays([], [check('manual', '2026-03-02', { food: { mealTitle: 'Lunch', category: 'lunch' } })])).toBe(1);
    expect(countInsightsObservedDays([], [check('manual', '2026-03-02', { food: { mealTitle: ' ', category: 'lunch' } })])).toBe(0);
  });
});
