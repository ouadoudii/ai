import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../src/types';
import { saveJourneyObservation, readJourneyObservation } from '../../src/utils/journeyObservation';
import { applyVisualCheckIn, saveVisualCheckIn, VISUAL_CHECK_INS_STORAGE_KEY, VISUAL_MEALS_STORAGE_KEY } from '../../src/utils/visualCheckIn';
import { getGuestDayJourney } from '../../src/utils/guestDayJourney';
import { getGuestDayReviews } from '../../src/utils/guestDayReview';
import { readVisualObservation, visualSlot, checkInsForEvidenceProgress } from '../../src/utils/visualObservation';
import { mergeMemory, withLocalDeletions } from '../../src/auth/caryCloudMemory';
import { mergeVoiceCheckIns } from '../../src/utils/voiceJournalState';

const date='2026-01-09';
const at=(hour:number,minute=0)=>new Date(2026,0,9,hour,minute);
const snapshot=(checkIns:DailyCheckIn[])=>({moments:[] as FoodMoment[],checkIns});
function memory(rows:DailyCheckIn[]=[]){
  const map=new Map([[VISUAL_CHECK_INS_STORAGE_KEY,JSON.stringify(rows)],[VISUAL_MEALS_STORAGE_KEY,'[]']]);
  return {getItem:(key:string)=>map.get(key)??null,setItem:(key:string,val:string)=>{map.set(key,val)},removeItem:(key:string)=>{map.delete(key)}};
}
const assertCurrent=()=>undefined;
const observation=(rows:DailyCheckIn[],answer:'pause'|'want-coffee'|null,baseline?:DailyCheckIn)=>{
  const store=memory(rows);
  const result=saveJourneyObservation(store,rows,{date,moment:'afternoon',phase:'midday',baseline,namespace:'account'},answer,at(12),assertCurrent);
  if(result.ok===false)throw Error(result.reason);
  expect(JSON.parse(store.getItem(VISUAL_CHECK_INS_STORAGE_KEY)!)).toEqual(result.rows);
  return result.rows;
};

describe('immutable account day observations',()=>{
  it('creates new revisions on edit and clear/re-record, never reviving a tombstoned identity',()=>{
    const first=observation([],'pause');
    const second=observation(first,'want-coffee',first[0]);
    expect(first[0].id).toMatch(/^account-journey:2026-01-09:afternoon:[a-f0-9-]{36}$/);
    expect(second[0].id).not.toBe(first[0].id);
    const remote=mergeMemory(withLocalDeletions(snapshot(second),snapshot(first)),snapshot(first));
    expect(remote.checkIns).toEqual(second);expect(remote.deletedCheckInIds).toEqual([first[0].id]);
    const cleared=observation(second,null,second[0]);
    const afterClear=mergeMemory(withLocalDeletions(snapshot(cleared),snapshot(second)),remote);
    expect(afterClear.checkIns).toEqual([]);expect(afterClear.deletedCheckInIds).toContain(second[0].id);
    const rerecorded=observation([],'pause');
    expect(rerecorded[0].id).not.toBe(first[0].id);expect(rerecorded[0].id).not.toBe(second[0].id);
    expect(mergeMemory(snapshot(rerecorded),afterClear).checkIns).toEqual(rerecorded);
    expect(readJourneyObservation(rerecorded,date,'afternoon',at(12),'guest').ambiguous).toBe(true);
    expect(getGuestDayJourney([],rerecorded,at(12),'express','account').groups[1].steps[0].status).toBe('recorded');
    expect(getGuestDayReviews([],rerecorded,at(12),'account')[0].journey?.[0].answer).toBe('pause');
    expect(getGuestDayReviews([],rerecorded,at(12),'guest')).toEqual([]);
  });
  it('preserves ambiguous concurrent remote rows and blocks a write with stale, malformed or foreign identities',()=>{
    const first=observation([],'pause'), other=observation([],'want-coffee');
    const concurrent=mergeMemory(snapshot(first),snapshot(other)).checkIns;
    for(const rows of [concurrent,[{...first[0],id:'account-journey:2026-01-09:afternoon:invalid'}],[{...first[0],id:'guest-journey:2026-01-09:afternoon'}]]){
      const store=memory(rows), before=store.getItem(VISUAL_CHECK_INS_STORAGE_KEY);
      expect(readJourneyObservation(rows,date,'afternoon',at(12),'account').ambiguous).toBe(true);
      expect(getGuestDayReviews([],rows,at(12),'account')).toEqual([]);
      expect(saveJourneyObservation(store,rows,{date,moment:'afternoon',phase:'midday',namespace:'account'},'pause',at(12),assertCurrent)).toEqual({ok:false,reason:'conflict'});
      expect(store.getItem(VISUAL_CHECK_INS_STORAGE_KEY)).toBe(before);
    }
    expect(saveJourneyObservation(memory(other),other,{date,moment:'afternoon',phase:'midday',baseline:first[0],namespace:'account'},'pause',at(12),assertCurrent)).toEqual({ok:false,reason:'conflict'});
  });
  it('rejects duplicate immutable identities or differing bytes under the same revision before cloud merge',()=>{
    const [row]=observation([],'pause');
    expect(()=>mergeMemory(snapshot([row,row]),snapshot([]))).toThrow('Ambiguous account observation revision');
    const conflict={...row,journeyObservation:{moment:'afternoon',answer:'want-coffee',recordedAt:row.createdAt}} as DailyCheckIn;
    expect(()=>mergeMemory(snapshot([row]),snapshot([conflict]))).toThrow('Conflicting account observation revision');
    // JSONB key ordering is not a content change.
    const reordered=Object.fromEntries(Object.entries(row).reverse()) as unknown as DailyCheckIn;
    expect(mergeMemory(snapshot([row]),snapshot([reordered])).checkIns).toEqual([row]);
  });
  it('keeps categorical/quick account facts out of ordinary Voice merging and progress',()=>{
    const rows=observation([],'pause');
    const regular:DailyCheckIn={id:'voice-checkin-synthetic',date,time:'12:00',timeOfDay:'midday',wellbeing:{note:'Voice'},createdAt:at(12).getTime()};
    expect(mergeVoiceCheckIns(rows,[regular])).toEqual([regular,...rows]);
    expect(checkInsForEvidenceProgress(rows,'account')).toEqual([]);
  });
});

describe('account visual wake and energy revisions',()=>{
  const visual=(rows:DailyCheckIn[],delta:Parameters<typeof applyVisualCheckIn>[1],now=at(12))=>{
    const store=memory(rows), r=saveVisualCheckIn(store,snapshot(rows),delta,now,{namespace:'account'},assertCurrent);
    if(r.ok===false)throw Error(r.reason);
    expect(JSON.parse(store.getItem(VISUAL_CHECK_INS_STORAGE_KEY)!)).toEqual(r.data.checkIns);
    return r.data.checkIns;
  };
  it('replaces/clears/re-records quick sleep and energy without losing surviving fields or reviving IDs',()=>{
    const first=visual([],{date,energyPhase:'midday',sleepDuration:7,wakeFeeling:'refreshed',energy:3});
    expect(first).toHaveLength(2);expect(first.every(row=>/^account-visual-checkin:2026-01-09:(morning|midday):[a-f0-9-]{36}$/.test(row.id))).toBe(true);
    const changed=visual(first,{date,energyPhase:'midday',sleepDuration:8,energy:4},at(12,1));
    expect(changed.every(row=>!first.some(old=>old.id===row.id))).toBe(true);
    expect(readVisualObservation(changed,date,'morning','sleep.wakeFeeling','account')?.value).toBe('refreshed');
    expect(getGuestDayReviews([],changed,at(12,1),'account')[0]).toMatchObject({duration:8,wake:'refreshed',midday:4});
    const synced=mergeMemory(withLocalDeletions(snapshot(changed),snapshot(first)),snapshot(first));
    expect(synced.checkIns).toEqual(changed);
    const cleared=visual(changed,{date,energyPhase:'midday',sleepDuration:null,wakeFeeling:null,energy:null},at(12,2));
    expect(cleared).toEqual([]);
    const tombstones=mergeMemory(withLocalDeletions(snapshot(cleared),snapshot(changed)),synced);
    const again=visual([],{date,energyPhase:'midday',sleepDuration:7,wakeFeeling:'normal',energy:3},at(12,3));
    expect(mergeMemory(snapshot(again),tombstones).checkIns).toEqual(again);
    expect(getGuestDayReviews([],again,at(12,3),'guest')).toEqual([]);
    expect(checkInsForEvidenceProgress(again,'account')).toHaveLength(2);
    expect(mergeVoiceCheckIns(again,[{id:'regular',date,time:'12:05',timeOfDay:'midday',wellbeing:{note:'ordinary'},createdAt:at(12,5).getTime()}]).slice(1)).toEqual(again);
  });
  it('fails closed on duplicate or malformed visual revision and leaves other eligible fields untouched',()=>{
    const first=visual([],{date,energyPhase:'midday',energy:2});
    const other=visual([],{date,energyPhase:'midday',energy:4});
    for(const rows of [[...first,...other],[{...first[0],id:'visual-checkin:2026-01-09:midday'}],[{...first[0],wellbeing:{energyLevel:4,note:'not a quick row'}}]]){
      expect(visualSlot(rows,date,'midday','account').ambiguous).toBe(true);
      expect(readVisualObservation(rows,date,'midday','wellbeing.energyLevel','account')).toBeUndefined();
      expect(getGuestDayReviews([],rows,at(12),'account')).toEqual([]);
      const store=memory(rows), before=store.getItem(VISUAL_CHECK_INS_STORAGE_KEY);
      expect(saveVisualCheckIn(store,snapshot(rows),{date,energyPhase:'midday',energy:5,sleepDuration:7},at(12),{namespace:'account'})).toEqual({ok:false,reason:'changed'});
      expect(store.getItem(VISUAL_CHECK_INS_STORAGE_KEY)).toBe(before);
    }
  });
});
