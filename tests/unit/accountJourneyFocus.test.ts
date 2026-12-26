import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment, JourneyObservation } from '../../src/types';
import { currentAccountJourneyFocus, sameAccountJourneyFocus } from '../../src/utils/accountJourneyFocus';
import { journeyMomentPhase } from '../../src/utils/journeyObservation';
const date='2026-01-09', at=(hour:number,day=9)=>new Date(2026,0,day,hour);
const stamp=(hour:number)=>at(hour).getTime();
const meal=(category:FoodMoment['category'],hour:number):FoodMoment=>({id:'food-'+category,date,time:String(hour).padStart(2,'0')+':00',category,title:'Recorded meal',label:'Meal',location:'',tags:[],imageUrl:'',createdAt:stamp(hour)});
const observation=(moment:JourneyObservation['moment'],answer:JourneyObservation['answer'],hour:number,suffix=1):DailyCheckIn=>({id:`account-journey:${date}:${moment}:10000000-0000-4000-8000-00000000000${suffix}`,date,time:String(hour).padStart(2,'0')+':00',timeOfDay:journeyMomentPhase[moment],createdAt:stamp(hour),wellbeing:{},journeyObservation:{moment,answer,recordedAt:stamp(hour)} as JourneyObservation});
const sleep=(wake:boolean):DailyCheckIn=>({id:`account-visual-checkin:${date}:morning:10000000-0000-4000-8000-000000000009`,date,time:'',timeOfDay:'morning',createdAt:stamp(7),wellbeing:{},sleep:{durationHours:7,...(wake?{wakeFeeling:'refreshed' as const}:{})},visualObservedAt:{'sleep.durationHours':stamp(7),...(wake?{'sleep.wakeFeeling':stamp(7)}:{})}});
const fullMeals=[meal('breakfast',8),meal('lunch',12),meal('dinner',19)];
const fullChecks=[sleep(true),observation('morning-focus','focused',9),observation('afternoon','pause',13),observation('homecoming','relaxed',18),observation('evening-routine','unwind',20),observation('day-end','satisfied',21)];
const focus=(meals:FoodMoment[]=[],checks:DailyCheckIn[]=[],hour=9,mode:'standard'|'express'='standard')=>currentAccountJourneyFocus(meals,checks,at(hour),mode).focus;
describe('account-only journey focus derives existing actual evidence',()=>{
  it('counts exact Standard and Express slots, later/unrecorded are not complete, no report when nothing is recorded',()=>{
    const standard=focus(),express=focus([],[],9,'express');
    expect(standard.steps.map(s=>s.id)).toEqual(['sleep','breakfast','morning-focus','lunch','afternoon','homecoming','dinner','evening-routine','day-end']);
    expect(express.steps.map(s=>s.id)).toEqual(['sleep','afternoon','day-end']);
    expect(standard).toMatchObject({recorded:0,total:9,complete:false,action:{kind:'step',id:'sleep'}});
    expect(express).toMatchObject({recorded:0,total:3,complete:false,action:{kind:'step',id:'sleep'}});
    expect(standard.steps.find(s=>s.id==='lunch')?.status).toBe('later');
    expect(focus([],[],1)).toMatchObject({recorded:0,complete:false,action:{kind:'journal'}});
  });
  it('distinguishes partial/conflict and prefers the same next eligible existing step',()=>{
    const partial=focus([],[sleep(false)]);
    expect(partial.steps.find(s=>s.id==='sleep')?.status).toBe('partial');
    expect(partial).toMatchObject({recorded:0,complete:false,action:{kind:'step',id:'breakfast'}});
    const rows=[observation('afternoon','pause',12,1),observation('afternoon','continuing',12,2)];
    const ambiguous=focus([],rows,13,'express');
    expect(ambiguous.steps.find(s=>s.id==='afternoon')?.status).toBe('conflict');
    expect(ambiguous).toMatchObject({recorded:0,total:3,complete:false,action:{kind:'journal'}});
  });
  it('a current observation-only day can be reviewed without claiming completion; yesterday cannot substitute',()=>{
    const row=observation('afternoon','pause',12);
    const actual=focus([],[row],13,'express');
    expect(actual).toMatchObject({recorded:1,total:3,complete:false,action:{kind:'report',date}});
    const fresh=currentAccountJourneyFocus([],[row],at(1,10),'express').focus;
    expect(fresh).toMatchObject({recorded:0,complete:false,action:{kind:'journal'}});
    expect(sameAccountJourneyFocus(actual,fresh)).toBe(false);
  });
  it('all shown slots only count as complete with actual evidence; energy and hidden slots do not inflate totals',()=>{
    const raw=JSON.stringify([fullMeals,fullChecks]);const standard=focus(fullMeals,fullChecks,22),express=focus(fullMeals,fullChecks,22,'express');
    expect(standard).toMatchObject({recorded:9,total:9,complete:true,action:{kind:'report',date}});
    expect(express).toMatchObject({recorded:3,total:3,complete:true,action:{kind:'report',date}});
    expect(focus(fullMeals,fullChecks.filter(r=>r.journeyObservation?.moment!=='morning-focus'),22)).toMatchObject({recorded:8,total:9,complete:false,action:{kind:'report',date}});
    expect(JSON.stringify([fullMeals,fullChecks])).toBe(raw);
    expect(sameAccountJourneyFocus(standard,express)).toBe(false);
  });
  it('same target cannot authorize changed evidence, mode, phase or local date',()=>{
    const row=observation('afternoon','pause',12), changed=observation('afternoon','continuing',12);
    const first=focus([],[row],13,'express');
    expect(sameAccountJourneyFocus(first,focus([],[row],14,'express'))).toBe(true);
    expect(sameAccountJourneyFocus(first,focus([],[changed],13,'express'))).toBe(false);
    expect(sameAccountJourneyFocus(first,focus([],[],13,'express'))).toBe(false);
    expect(sameAccountJourneyFocus(first,focus([],[row],19,'express'))).toBe(false);
    expect(sameAccountJourneyFocus(first,focus([],[row],13,'standard'))).toBe(false);
  });
});
