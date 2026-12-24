import { describe, expect, it } from 'vitest';
import type { DailyCheckIn } from '../../src/types';
import { getLocalDateKey } from '../../src/utils/dateKey';
import { getGuestDayJourney, getJourneySelection } from '../../src/utils/guestDayJourney';
import { getGuestDayReviews } from '../../src/utils/guestDayReview';
import { JOURNEY_CHECK_INS_KEY, journeyMomentChoices, journeyObservationId, journeyObservationMoments, readJourneyObservation, saveJourneyObservation, type JourneyObservationSession } from '../../src/utils/journeyObservation';
import { checkInsForEvidenceProgress } from '../../src/utils/visualObservation';
import { getGuestSleepEnergy } from '../../src/utils/guestSleepEnergy';
const now = new Date(2026,0,9,20,30), date = getLocalDateKey(now);
const scope = () => {};
const makeStore = (rows:DailyCheckIn[] = [], fault: 'none'|'throw'|'write-throw'|'noop'|'bad'|'read-denied' = 'none') => {
  let raw = JSON.stringify(rows), writes = 0;
  return { getItem:(key:string) => { expect(key).toBe(JOURNEY_CHECK_INS_KEY); if(fault==='read-denied'&&writes)throw Error('denied'); return raw; },
    setItem:(key:string, value:string) => { expect(key).toBe(JOURNEY_CHECK_INS_KEY);writes++; if(fault==='throw')throw Error('quota'); if(fault==='noop')return; raw = fault==='bad'?'[{}]':value; if(fault==='write-throw')throw Error('after write'); },
    raw:()=>raw, writes:()=>writes };
};
const session = (moment:JourneyObservationSession['moment'], baseline?:DailyCheckIn):JourneyObservationSession => ({ date, moment, phase:'evening', baseline });
function savedRows(moment:JourneyObservationSession['moment'] = 'afternoon') {
  const result = saveJourneyObservation(makeStore(), [],session(moment),journeyMomentChoices[moment][0],now,scope);
  if(result.ok===false)throw Error(result.reason); return result.rows;
}
describe('nine genuine journey moments',()=>{
  it('uses the exact nine ordered actions with separate existing energy and no inferred observations',()=>{
    const energy:DailyCheckIn={id:`visual-checkin:${date}:midday`,date,time:'11:05',timeOfDay:'midday',createdAt:1,wellbeing:{energyLevel:3},visualObservedAt:{'wellbeing.energyLevel':1}};
    const m=getGuestDayJourney([], [energy], now);
    expect(m.groups.flatMap(g=>g.steps.map(s=>s.id))).toEqual(['sleep','breakfast','morning-focus','lunch','afternoon','homecoming','dinner','evening-routine','day-end']);
    expect(m.energySteps[0].status).toBe('recorded'); expect(m.groups[1].steps[1].status).toBe('not-recorded');
    expect(getJourneySelection('day-end',m,now)).toBe('observation');
  });
  it.each(journeyObservationMoments)('records real %s only, with no energy or meals, and observation-only review',moment=>{
    const rows=savedRows(moment);
    expect(rows).toEqual([expect.objectContaining({id:journeyObservationId(date,moment),date,wellbeing:{},journeyObservation:{moment,answer:journeyMomentChoices[moment][0],recordedAt:now.valueOf()}})]);
    expect(getGuestDayReviews([],rows,now)).toEqual([expect.objectContaining({date,meals:[],journey:[rows[0].journeyObservation]})]);
    expect(getGuestDayJourney([],rows,now).groups.flatMap(g=>g.steps).find(s=>s.id===moment)?.status).toBe('recorded');
    expect(getGuestSleepEnergy(rows,now)).toEqual(getGuestSleepEnergy([],now));
    expect(checkInsForEvidenceProgress(rows)).toEqual([]);
  });
  it('updates/removes explicit row, rejects stale baseline and preserves other moments and energy',()=>{
    const a=savedRows(),b=savedRows('morning-focus'); const rows=[...a,...b]; const st=makeStore(rows);
    expect(saveJourneyObservation(st,rows,session('afternoon'),'want-coffee',now,scope)).toEqual({ok:false,reason:'conflict'}); expect(st.writes()).toBe(0);
    expect(saveJourneyObservation(st,rows,session('afternoon',a[0]),'want-coffee',now,scope)).toMatchObject({ok:true});
    const edited=JSON.parse(st.raw()) as DailyCheckIn[];expect(edited).toContainEqual(b[0]); expect(edited[1].journeyObservation?.answer).toBe('want-coffee');
    expect(saveJourneyObservation(st,edited,session('afternoon',edited[1]),null,now,scope)).toEqual({ok:true,rows:b});
  });
  it('same unchanged answer and absent removal write nothing',()=>{
    const rows=savedRows(),st=makeStore(rows); expect(saveJourneyObservation(st,rows,session('afternoon',rows[0]),'pause',now,scope)).toEqual({ok:true,rows});
    expect(saveJourneyObservation(st,rows,session('homecoming'),null,now,scope)).toEqual({ok:true,rows});expect(st.writes()).toBe(0);
  });
  it.each(['throw','noop','write-throw','bad','read-denied'] as const)('verifies single key readback for %s',fault=>{
    const st=makeStore([],fault);const result=saveJourneyObservation(st,[],session('afternoon'),'pause',now,scope);
    if(fault==='write-throw')expect(result).toMatchObject({ok:true});else expect(result).toEqual({ok:false,reason:fault==='throw'||fault==='noop'?'storage':'unknown'});
    expect(st.writes()).toBe(1);
  });
  it('fails closed at date/phase boundary, before phase, or wrong enum; no writes',()=>{
    const st=makeStore();expect(saveJourneyObservation(st,[],session('afternoon'),'focused',now,scope)).toEqual({ok:false,reason:'invalid'});
    expect(saveJourneyObservation(st,[],session('day-end'),'okay',new Date(2026,0,9,10),scope)).toEqual({ok:false,reason:'expired'});
    expect(saveJourneyObservation(st,[],session('day-end'),'okay',new Date(2026,0,10,20),scope)).toEqual({ok:false,reason:'expired'});
    expect(st.writes()).toBe(0);
  });
  it('rejects duplicate, invalid choice, mismatching id, future stamp or clock as evidence and mutation',()=>{
    const [row]=savedRows();
    for(const rows of [[row,row],[{...row,id:'wrong'}],[{...row,time:'23:55'}],[{...row,createdAt:1,journeyObservation:{...row.journeyObservation!,recordedAt:1}}],[{...row,journeyObservation:{...row.journeyObservation!,answer:'focused'}}],[{...row,journeyObservation:{...row.journeyObservation!,recordedAt:now.getTime()+1}}]] as DailyCheckIn[][]){
      expect(readJourneyObservation(rows,date,'afternoon',now).ambiguous).toBe(true);
      expect(getGuestDayReviews([],rows,now)).toEqual([]);
      const st=makeStore(rows);expect(saveJourneyObservation(st,rows,session('afternoon'),'pause',now,scope)).toEqual({ok:false,reason:'conflict'});expect(st.writes()).toBe(0);
    }
  });
});
