import { describe, expect, it } from 'vitest';
import type { DailyCheckIn } from '../../../src/types';
import { buildPatternInsights } from '../../../src/utils/patternInsights';
import { summarizeShortSleepEnergy } from '../../../src/utils/shortSleepEnergy';

const reading = (
  date: string, timeOfDay: DailyCheckIn['timeOfDay'], value: number | undefined, data: Partial<DailyCheckIn> = {},
): DailyCheckIn => ({
  id: `user-${date}-${timeOfDay}`,
  date, timeOfDay, time: '', createdAt: 100, wellbeing: {},
  ...(timeOfDay === 'morning' ? { sleep: { durationHours: value } } : { wellbeing: { energyLevel: value } }),
  ...data,
});
const dates = Array.from({ length: 7 }, (_, i) => `2026-10-0${i + 1}`);
const [d1, d2, d3, d4, d5, d6] = dates;
const shortNights = dates.map(date => reading(date, 'morning', 6));
const card = (checks: DailyCheckIn[]) => buildPatternInsights([], checks).find(insight => insight.id === 'sleep-energy');

describe('paired short-sleep and later energy evidence', () => {
  it('keeps seven unpaired nights in learning, including morning-only and next-day energy', () => {
    const checks = [...shortNights,
      reading(d1, 'morning', 6, { wellbeing: { energyLevel: 1 } }),
      reading(d2, 'midday', undefined),
      reading('2026-10-08', 'evening', 1),
    ];
    expect(card(checks)).toBeUndefined();
    expect(buildPatternInsights([], checks).map(insight => insight.id)).toEqual(['learning']);
  });

  it('counts only the two distinct paired dates, not seven nights or repeated later observations', () => {
    const checks = [...shortNights, reading(d1, 'midday', 1), reading(d1, 'evening', 4), reading(d2, 'midday', 2)];
    expect(card(checks)).toMatchObject({ evidenceCount: 2, lowEnergyDays: 1, confidence: 'Signal' });
    expect(card(checks)?.observation).toContain('1 of 2 days');
    expect(card(checks)?.observation).not.toMatch(/compared to|than after|because/);
  });

  it('ignores missing, invalid and seed/demo evidence, and rejects duration recorded outside morning', () => {
    const impossibleDate = '2026-02-30';
    const checks = [
      ...shortNights, reading(d1, 'midday', 0), reading(d2, 'midday', 6),
      reading(d3, 'midday', Number.NaN), reading(d4, 'midday', Number.POSITIVE_INFINITY),
      reading(d5, 'midday', 2, { id: 'checkin-11' }),
      reading(d6, 'midday', 2, { date: '2026-10-8' }),
      reading(impossibleDate, 'morning', 6), reading(impossibleDate, 'midday', 2),
      reading('2026-10-11', 'evening', 2, { sleep: { durationHours: 6 } }),
      reading('2026-10-12', 'morning', 6, { id: 'checkin-14' }), reading('2026-10-12', 'evening', 1),
      reading('2026-10-13', 'morning', -2), reading('2026-10-13', 'midday', 2),
      reading('2026-10-14', 'morning', 0), reading('2026-10-14', 'midday', 2),
      reading('2026-10-15', 'morning', Number.NEGATIVE_INFINITY), reading('2026-10-15', 'midday', 2),
      reading('2026-10-16', 'morning', 25), reading('2026-10-16', 'midday', 2),
      reading('2026-10-17', 'morning', 7), reading('2026-10-17', 'midday', 2),
    ];
    expect(card(checks)).toBeUndefined();
  });

  it('uses latest valid values despite insertion order and never counts a date twice', () => {
    const checks = [
      reading(d1, 'morning', 6), reading(d1, 'morning', 8, { createdAt: 101 }), reading(d1, 'midday', 1),
      reading(d2, 'morning', 6), reading(d2, 'midday', 1), reading(d2, 'midday', 4, { createdAt: 105 }),
      reading(d3, 'morning', 6), reading(d3, 'midday', 2), reading(d3, 'midday', 2),
    ];
    expect(summarizeShortSleepEnergy(checks)).toEqual({ pairedDays: 2, lowEnergyDays: 1 });
    expect(summarizeShortSleepEnergy([...checks].reverse())).toEqual({ pairedDays: 2, lowEnergyDays: 1 });
  });

  it('omits conflicting values with identical freshness instead of cherry-picking one', () => {
    const checks = [reading(d1, 'morning', 6), reading(d1, 'morning', 8), reading(d1, 'midday', 1),
      reading(d2, 'morning', 6), reading(d2, 'midday', 2), reading(d2, 'evening', 3), reading(d2, 'evening', 1)];
    expect(summarizeShortSleepEnergy(checks)).toEqual({ pairedDays: 0, lowEnergyDays: 0 });
    expect(summarizeShortSleepEnergy([...checks].reverse())).toEqual({ pairedDays: 0, lowEnergyDays: 0 });
  });

  it('only uses raw voice-created values when the field was marked explicit', () => {
    const unconfirmed = [reading(d1, 'morning', 6, { id: 'voice-checkin-1', voiceExplicitFields: [] }),
      reading(d1, 'midday', 2),
      reading(d2, 'morning', 6),
      reading(d2, 'evening', 2, { id: 'voice-checkin-2', voiceExplicitFields: ['wellbeing.mood'] })];
    expect(summarizeShortSleepEnergy(unconfirmed)).toEqual({ pairedDays: 0, lowEnergyDays: 0 });
    const confirmed = unconfirmed.map(check => check.id.startsWith('voice-checkin-')
      ? { ...check, voiceExplicitFields: ['sleep.durationHours', 'wellbeing.energyLevel'] as const }
      : check
    ).map(check => ({ ...check, voiceExplicitFields: check.voiceExplicitFields ? [...check.voiceExplicitFields] : undefined }));
    expect(summarizeShortSleepEnergy(confirmed)).toEqual({ pairedDays: 2, lowEnergyDays: 2 });
  });
});
