import { afterEach, describe, expect, it, vi } from 'vitest';
import { installPersonalScopeFixture, testGuestScope } from '../support/personal-scope-fixture';
import { accountHistoryAllowed, historyMealForSelection, readAccountHistory } from '../../src/utils/accountHistory';
import type { Scope } from '../../src/auth/journalScope';
import type { FoodMoment, DailyCheckIn } from '../../src/types';
const scope:Scope={generation:'history-a',mode:'account',accountId:'synthetic-a'};
const mKey='nimmapp_moments_v2',cKey='nimmapp_checkins_v2';
const meal=(id:string,date:string,extra:Partial<FoodMoment>={}):FoodMoment=>({id,date,createdAt:Date.parse('2026-01-01T10:00:00Z'),time:'10:00',title:'Real meal',label:'Meal',category:'lunch',location:'',imageUrl:'',tags:[],...extra});
const observed=(date:string,suffix='1'):DailyCheckIn=>({id:`account-journey:${date}:afternoon:10000000-0000-4000-8000-00000000000${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:Date.parse(date+'T12:00:00Z'),wellbeing:{},journeyObservation:{moment:'afternoon',answer:'pause',recordedAt:Date.parse(date+'T12:00:00Z')}});
function fixture(moments:FoodMoment[]=[],checks:DailyCheckIn[]=[]){
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-01-09T20:00:00Z'));
  return installPersonalScopeFixture(new Map([[mKey,JSON.stringify(moments)],[cKey,JSON.stringify(checks)],['nimmapp_moments_v1','LEGACY']]),scope);
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks()});
describe('verified read-only account history',()=>{
  it('derives only actual unique eligible days, including observation-only, never reads V1 or writes',async()=>{
    const rows=[meal('real','2026-01-08'),meal('duplicate','2026-01-07'),meal('duplicate','2026-01-06'),meal('moment-1','2026-01-05'),meal('future','2026-01-10')];
    const obs=observed('2026-01-02');
    const sleep:DailyCheckIn={id:'account-visual-checkin:2026-01-01:morning:10000000-0000-4000-8000-000000000008',date:'2026-01-01',time:'',timeOfDay:'morning',createdAt:Date.parse('2026-01-01T09:00:00Z'),sleep:{durationHours:7,wakeFeeling:'refreshed'},wellbeing:{},visualObservedAt:{'sleep.durationHours':Date.parse('2026-01-01T09:00:00Z'),'sleep.wakeFeeling':Date.parse('2026-01-01T09:00:00Z')}};
    const values=fixture(rows,[sleep,obs,observed('2026-01-03'),observed('2026-01-03','2'),{...observed('2026-01-04'),id:'guest-journey:2026-01-04:afternoon'}]);
    const get=vi.spyOn(localStorage,'getItem'),set=vi.spyOn(localStorage,'setItem');
    const before=[...values];const days=await readAccountHistory(scope,()=>true);
    expect(days.map(d=>d.date)).toEqual(['2026-01-08','2026-01-02','2026-01-01']);
    expect(days[1].journey).toEqual([obs.journeyObservation]);expect(days[1].meals).toEqual([]);expect(days[2]).toMatchObject({duration:7,wake:'refreshed',meals:[]});
    expect(historyMealForSelection(days,'2026-01-08',rows[0])).toEqual(rows[0]);
    expect(historyMealForSelection(days,'2026-01-02',rows[0])).toBeUndefined();
    expect(historyMealForSelection(days,'2026-01-08',{...rows[0],title:'Changed'})).toBeUndefined();
    expect(historyMealForSelection([{...days[0],meals:[rows[0],rows[0]]}],'2026-01-08',rows[0])).toBeUndefined();
    expect(set).not.toHaveBeenCalled();expect(get.mock.calls.every(([key])=>key!=='nimmapp_moments_v1')).toBe(true);expect([...values]).toEqual(before);
  });
  it('refuses guest, unreadable, malformed, credential loss and cancelled/stale generations without changing raw data',async()=>{
    const values=fixture();
    expect(accountHistoryAllowed(scope,true)).toBe(true);expect(accountHistoryAllowed(scope,false)).toBe(false);expect(accountHistoryAllowed(testGuestScope,true)).toBe(false);
    await expect(readAccountHistory(scope,()=>false)).rejects.toThrow();
    values.set(mKey,'{broken');await expect(readAccountHistory(scope,()=>true)).rejects.toThrow();expect(values.get(mKey)).toBe('{broken');
    values.set(mKey,'[]');values.set('cary_auth_session_v1','{}');await expect(readAccountHistory(scope,()=>true)).rejects.toThrow();
    installPersonalScopeFixture(values,{...scope,generation:'other-generation'});expect(accountHistoryAllowed(scope,true)).toBe(false);await expect(readAccountHistory(scope,()=>true)).rejects.toThrow();
    installPersonalScopeFixture(values,testGuestScope);await expect(readAccountHistory(testGuestScope,()=>true)).rejects.toThrow();
  });
});
