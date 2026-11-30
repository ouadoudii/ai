import { describe, expect, it } from 'vitest';
import type { DailyCheckIn } from '../../../src/types';
import { eligibleGuestSleepEnergyCheckIns, getGuestSleepEnergy, readHiddenSleepEnergySuggestion, setHiddenSleepEnergySuggestion, SLEEP_ENERGY_SUGGESTION_KEY } from '../../../src/utils/guestSleepEnergy';
import { applyVisualCheckIn } from '../../../src/utils/visualCheckIn';
import { summarizeShortSleepEnergy } from '../../../src/utils/shortSleepEnergy';

const date = '2026-11-30';
const now = (hour: number, minute = 0) => new Date(2026, 10, 30, hour, minute);
const row = (day: string, phase: DailyCheckIn['timeOfDay'], value: number, extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({
  id: `report:${day}:${phase}`, date: day, timeOfDay: phase, time: phase === 'morning' ? '' : phase === 'midday' ? '12:30' : '19:00',
  createdAt: 100, wellbeing: phase === 'morning' ? {} : { energyLevel: value },
  ...(phase === 'morning' ? { sleep: { durationHours: value } } : {}), ...extra,
});
const pair = (day: string, energy = 4) => [row(day, 'morning', 6), row(day, 'midday', energy)];

describe('local guest sleep-energy card', () => {
  it('counts only current or historical valid confirmed pairs without changing the legacy analyzer', () => {
    const ambiguous = '2026-11-26';
    const records = [
      ...pair('2026-11-29'),
      ...pair('2026-11-28', 3),
      ...pair('2026-12-01', 1),
      ...pair('2026-02-31', 1),
      row(ambiguous, 'morning', 5), row(ambiguous, 'midday', 2), row(ambiguous, 'midday', 4, { id: 'same-stamp-different-energy' }),
      row('2026-11-25', 'morning', 5, { id: 'checkin-1' }), row('2026-11-25', 'midday', 1),
      row('2026-11-24', 'morning', 5), row('2026-11-24', 'midday', 1, { time: '23:88' }),
      row('2026-11-23', 'morning', 9), row('2026-11-23', 'midday', 1),
      row('2026-11-22', 'morning', 5), row('2026-11-22', 'midday', 0),
      row('2026-11-21', 'morning', 5), row('2026-11-21', 'midday', 1, { createdAt: +now(15) }),
      row('2026-11-20', 'morning', 5), row('2026-11-20', 'midday', 1, { createdAt: Infinity }),
      row('2026-11-19', 'morning', 5), row('2026-11-19', 'midday', 1, { createdAt: -50 }),
      row(date, 'morning', 5), row(date, 'midday', 1, { time: '15:00' }), row(date, 'evening', 1),
    ];
    const before = structuredClone(records);
    expect(getGuestSleepEnergy(records, now(14))).toEqual({ pairedDays: 2, lowEnergyDays: 0, energyAction: 'available' });
    expect(getGuestSleepEnergy(records, now(16))).toEqual({ pairedDays: 4, lowEnergyDays: 2, energyAction: 'recorded' });
    expect(summarizeShortSleepEnergy(records).pairedDays).toBeGreaterThan(2);
    expect(records).toEqual(before);
  });

  it('offers a new local daytime action at phase boundaries only when that slot lacks energy', () => {
    const records = [row(date, 'midday', 4, { createdAt: +now(14) }), row(date, 'morning', 6)];
    expect(getGuestSleepEnergy(records, now(10, 59)).energyAction).toBe('too-early');
    expect(getGuestSleepEnergy(records, now(11)).energyAction).toBe('available');
    expect(getGuestSleepEnergy(records, now(16)).energyAction).toBe('recorded');
    expect(getGuestSleepEnergy(records, now(18)).energyAction).toBe('available');
    const unstamped = row(date, 'evening', 4, { id: `visual-checkin:${date}:evening`, visualObservedAt: {} });
    expect(getGuestSleepEnergy([...records, unstamped], now(20)).energyAction).toBe('available');
  });

  it('uses one guest filter for the card and the editor, and refreshes a stale clock only for the new action', () => {
    const stale = row(date, 'midday', 2, { id: `visual-checkin:${date}:midday`, time: '16:30',
      visualObservedAt: { 'wellbeing.energyLevel': +now(12) } });
    const source = { checkIns: [stale], moments: [] };
    const draft = { date, energyPhase: 'midday' as const, energy: 2 };
    expect(eligibleGuestSleepEnergyCheckIns(source.checkIns, now(14))).toEqual([]);
    expect(applyVisualCheckIn(source, draft, now(14))).toMatchObject({
      ok: true, data: { checkIns: [expect.objectContaining({ time: '16:30' })] },
    });
    const fromDiscoveries = applyVisualCheckIn(source, draft, now(14), { refreshEnergyClock: true });
    expect(fromDiscoveries).toMatchObject({
      ok: true, data: { checkIns: [expect.objectContaining({ time: '14:00' })] },
    });
    if (fromDiscoveries.ok) {
      expect(getGuestSleepEnergy(fromDiscoveries.data.checkIns, now(14)).energyAction).toBe('recorded');
    }
  });

  it('only persists a local display preference and has safe storage fallbacks', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    expect(readHiddenSleepEnergySuggestion(storage)).toBe(false);
    expect(setHiddenSleepEnergySuggestion(true, storage)).toBe(true);
    expect(readHiddenSleepEnergySuggestion(storage)).toBe(true);
    expect([...values.keys()]).toEqual([SLEEP_ENERGY_SUGGESTION_KEY]);
    expect(setHiddenSleepEnergySuggestion(false, storage)).toBe(true);
    expect(readHiddenSleepEnergySuggestion(storage)).toBe(false);
    expect(setHiddenSleepEnergySuggestion(true, { setItem: () => { throw Error('unavailable'); } })).toBe(false);
  });
});
