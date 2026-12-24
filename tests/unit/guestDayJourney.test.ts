import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../src/types';
import { getGuestDayJourney, getJourneySelection } from '../../src/utils/guestDayJourney';
import { getLocalDateKey } from '../../src/utils/dateKey';

const at = (h: number, m = 0, day = 9) => new Date(2026, 0, day, h, m);
const date = getLocalDateKey(at(12));
const meal = (id: string, extra: Partial<FoodMoment> = {}): FoodMoment => ({ id, date, title: 'Recorded food', category: 'lunch', time: '', label: '', location: '', imageUrl: '', tags: [], createdAt: 1, ...extra });
const check = (phase: DailyCheckIn['timeOfDay'], extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({ id: `visual-checkin:${date}:${phase}`, date, timeOfDay: phase, time: '', createdAt: 1, wellbeing: {}, ...extra });

describe('voluntary guest day journey', () => {
  it.each([[4,59,undefined], [5,0,'sleep'], [10,59,'sleep'], [11,0,'lunch'], [17,59,'lunch'], [18,0,'homecoming']])('uses the current eligible phase at %s:%s', (h,m,next) => {
    expect(getGuestDayJourney([], [], at(h as number,m as number)).next).toBe(next);
  });
  it('keeps partial sleep as partial; suggests breakfast without requiring an answer, then allows optional continuation', () => {
    const partial = check('morning', { sleep: { wakeFeeling: 'normal' }, visualObservedAt: { 'sleep.wakeFeeling': 1 } });
    const morning = getGuestDayJourney([], [partial], at(9));
    expect(morning).toMatchObject({ next: 'breakfast', started: true, groups: [{ steps: [{ id:'sleep', status:'partial' }, { id:'breakfast',status:'not-recorded' }, {id:'morning-focus',status:'not-recorded'}] }, expect.anything(),expect.anything()] });
    expect(getGuestDayJourney([meal('b', { category: 'breakfast' })], [partial], at(9)).next).toBe('morning-focus');
    expect(getJourneySelection('sleep', morning, at(9))).toBe('check-in');
    const full = { ...partial, sleep: { wakeFeeling:'normal' as const,durationHours:7 }, visualObservedAt: { ...partial.visualObservedAt,'sleep.durationHours':2 } };
    expect(getGuestDayJourney([meal('b', { category: 'breakfast' })], [full], at(9)).next).toBe('morning-focus');
  });
  it('allows free recorded future categories but never suggests stale or future phases', () => {
    const rows = [meal('d', { category:'dinner' }),meal('l')];
    const midday = getGuestDayJourney(rows, [], at(12));
    expect(midday.next).toBe('afternoon');
    expect(midday.groups[2].steps[1].status).toBe('recorded');
    expect(midday.groups[2].steps[0].status).toBe('later');
    expect(midday.energySteps[1].status).toBe('later');
    expect(getGuestDayJourney(rows, [], at(18)).next).toBe('homecoming');
  });
  it('rejects seeded, duplicate, invalid, future, or ambiguous evidence; previous date cannot advance the journey', () => {
    const rows = [meal('moment-1'),meal('dup'),meal('dup',{date:getLocalDateKey(at(9,0,8))}),
      meal('blank',{ title:' ' }),meal('future',{ createdAt:at(13).valueOf() }),meal('badclock',{ time:'99:99' }),
      meal('futureclock',{ time:'12:01' }),meal('last',{ date:getLocalDateKey(at(12,0,8)) })];
    const energy = (value:number, extra:Partial<DailyCheckIn> = {}) => check('midday',{ wellbeing:{energyLevel:value}, visualObservedAt:{'wellbeing.energyLevel':10},...extra });
    const checks = [energy(2),energy(3),energy(5,{time:'03:15'}),energy(4,{id:'checkin-1'}),energy(5,{visualObservedAt:{'wellbeing.energyLevel':at(13).valueOf()}})];
    const before = JSON.stringify([rows,checks]);
    const model = getGuestDayJourney(rows,checks,at(12));
    expect(model.started).toBe(false);
    expect(model.next).toBe('lunch');
    expect(model.groups[1].steps.map(s=>s.status)).toEqual(['not-recorded','not-recorded']);
    expect(JSON.stringify([rows,checks])).toBe(before);
  });
  it('derives from the local date, resets at rollover, and changes after data edits/deletion', () => {
    const rows = [meal('l')];
    const energy = check('midday',{ wellbeing:{energyLevel:3},visualObservedAt:{'wellbeing.energyLevel':20},time:'11:05' });
    expect(getGuestDayJourney(rows,[energy],at(12)).next).toBe('afternoon');
    expect(getGuestDayJourney(rows,[energy],at(12)).energySteps[0].status).toBe('recorded');
    expect(getGuestDayJourney([{...rows[0],category:'snack'}],[energy],at(12)).next).toBe('lunch');
    expect(getGuestDayJourney(rows,[],at(12)).next).toBe('afternoon');
    const nextDay = getGuestDayJourney(rows,[energy],at(5,0,10));
    expect(nextDay).toMatchObject({ date:getLocalDateKey(at(5,0,10)),next:'sleep',started:false });
  });
});

describe('direct journey step selection', () => {
  it.each([
    [4,59,false,false,false], [5,0,true,false,false], [10,59,true,false,false],
    [11,0,true,true,false], [17,59,true,true,false], [18,0,true,false,true], [23,59,true,false,true],
  ] as const)('uses the exact session at %s:%s', (hour, minute, sleep, midday, evening) => {
    const now = at(hour, minute), journey = getGuestDayJourney([], [], now);
    const select = (id: Parameters<typeof getJourneySelection>[0]) => getJourneySelection(id, journey, now);
    for (const id of ['breakfast', 'lunch', 'dinner'] as const) expect(select(id)).toBe('capture');
    for (const [id, allowed] of [['sleep',sleep],['midday',midday],['evening',evening]] as const) {
      expect([...journey.groups.flatMap(group => group.steps), ...journey.energySteps].find(step => step.id === id)?.selectable).toBe(allowed);
      expect(select(id)).toBe(allowed ? 'check-in' : 'unavailable');
    }
  });
  it.each([[at(4,59), at(5)], [at(10,59), at(11)], [at(17,59), at(18)], [at(23,59), at(0,0,10)]])(
    'rejects all stale tiles across availability, phase or local date boundaries', (before, after) => {
      const rendered = getGuestDayJourney([], [], before);
      for (const id of ['sleep','breakfast','morning-focus','lunch','afternoon','homecoming','dinner','evening-routine','day-end','midday','evening'] as const)
        expect(getJourneySelection(id, rendered, after)).toBe('refresh');
    },
  );
  it('keeps already recorded categories selectable without altering facts or suggestions', () => {
    const rows = [meal('l')], noon = at(12);
    const model = getGuestDayJourney(rows, [], noon);
    expect(model.groups[1].steps[0]).toMatchObject({ status:'recorded', selectable:true });
    expect(getJourneySelection('lunch', model, noon)).toBe('capture');
    expect(model.next).toBe('afternoon');
  });
});
