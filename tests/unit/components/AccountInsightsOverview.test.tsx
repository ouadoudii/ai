import {describe,expect,it} from 'vitest';
import type {DailyCheckIn,FoodMoment} from '../../../src/types';
import {getGuestDayReviews} from '../../../src/utils/guestDayReview';
import {summarizeAccountInsights} from '../../../src/components/AccountInsightsOverview';
const now=new Date('2026-01-09T12:00:00Z');
const rawMeal=(id:string,date:string):FoodMoment=>({id,date,createdAt:Date.parse(date+'T09:00:00Z'),category:'breakfast',time:'09:00',title:'Shakshuka',label:'Meal',imageUrl:'',location:'',tags:[],mealSelection:{kind:'catalog',id:'shakshuka'}});
const observationRow=(date:string,suffix='1'):DailyCheckIn=>({id:`account-journey:${date}:afternoon:10000000-0000-4000-8000-00000000000${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:Date.parse(date+'T12:00:00Z'),wellbeing:{},journeyObservation:{moment:'afternoon',answer:'pause',recordedAt:Date.parse(date+'T12:00:00Z')}});
const sleepRow=(date:string,fields:NonNullable<DailyCheckIn['sleep']>={durationHours:7}):DailyCheckIn=>({id:`account-visual-checkin:${date}:morning:10000000-0000-4000-8000-000000000009`,date,time:'',timeOfDay:'morning',createdAt:Date.parse(date+'T09:00:00Z'),sleep:fields,wellbeing:{},visualObservedAt:Object.fromEntries(Object.keys(fields).map(k=>[`sleep.${k}`,Date.parse(date+'T09:00:00Z')]))});
const energy=(date:string,phase:'midday'|'evening',value:number):DailyCheckIn=>({id:`account-visual-checkin:${date}:${phase}:10000000-0000-4000-8000-000000000002`,date,time:phase==='midday'?'12:00':'19:00',timeOfDay:phase,createdAt:Date.parse(`${date}T${phase==='midday'?'12':'19'}:00:00Z`),wellbeing:{energyLevel:value},visualObservedAt:{'wellbeing.energyLevel':Date.parse(`${date}T${phase==='midday'?'12':'19'}:00:00Z`)}});
const seededMeals=[rawMeal('old-latest-a','2026-01-08'),rawMeal('old-latest-b','2026-01-08'),rawMeal('older','2026-01-04'),rawMeal('dup','2026-01-02'),rawMeal('dup','2026-01-03'),rawMeal('moment-1','2026-01-05'),rawMeal('future','2026-01-10'),{...rawMeal('blank','2026-01-02'),title:''}];
const seededChecks=[sleepRow('2026-01-08'),sleepRow('2026-01-07',{wakeFeeling:'normal'}),energy('2026-01-08','midday',3),energy('2026-01-06','evening',4),observationRow('2026-01-01'),observationRow('2026-01-08'),sleepRow('2026-01-03',{durationHours:0}),energy('2026-01-02','midday',99),observationRow('2026-01-10')];
const overview=(meals:FoodMoment[],checks:DailyCheckIn[])=>summarizeAccountInsights(getGuestDayReviews(meals,checks,now,'account'));
describe('recorded account insights overview',()=>{
  it('empty means no recorded dates and no invented latest date',()=>expect(overview([],[])).toEqual({recordedDays:0,mealDays:0,sleepDays:0,energyDays:0,otherOnlyDays:0,latestDate:null}));
  it('uses exact account history eligibility and distinct overlapping days',()=>expect(overview(seededMeals,seededChecks)).toEqual({recordedDays:5,mealDays:2,sleepDays:2,energyDays:2,otherOnlyDays:1,latestDate:'2026-01-08'}));
  it('counts valid partial sleep and energy and separate journey-only dates',()=>{
    expect(overview([],[sleepRow('2026-01-07',{wakeFeeling:'normal'}),energy('2026-01-06','evening',2),observationRow('2026-01-01')])).toEqual({recordedDays:3,mealDays:0,sleepDays:1,energyDays:1,otherOnlyDays:1,latestDate:'2026-01-07'});
    expect(overview([rawMeal('a','2026-01-04')],[])).toEqual({recordedDays:1,mealDays:1,sleepDays:0,energyDays:0,otherOnlyDays:0,latestDate:'2026-01-04'});
  });
  it('does not count the same projected date twice or label overlapping journey observations other-only',()=>{
    const prior=getGuestDayReviews([rawMeal('a','2026-01-04')],[observationRow('2026-01-04'),observationRow('2026-01-01')],now,'account');
    expect(summarizeAccountInsights([...prior,...prior])).toEqual({recordedDays:2,mealDays:1,sleepDays:0,energyDays:0,otherOnlyDays:1,latestDate:'2026-01-04'});
  });
});
