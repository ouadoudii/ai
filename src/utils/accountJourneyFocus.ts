import type { DailyCheckIn, FoodMoment } from '../types';
import { getGuestDayJourney, type JourneyMode, type JourneyStepId } from './guestDayJourney';
import { getGuestTodayReview, type GuestDayReview } from './guestDayReview';

type Journey=ReturnType<typeof getGuestDayJourney>;
export type FocusAction = {kind:'step';id:JourneyStepId}|{kind:'report';date:string}|{kind:'journal'};
/** Presentation of exactly the currently displayed optional slots. Separate
 * energy entries and hidden Standard slots are not part of this count. */
export function accountJourneyFocus(journey:Journey,today:GuestDayReview|undefined){
  const steps=journey.groups.flatMap(group=>group.steps);
  const recorded=steps.filter(step=>step.status==='recorded').length;
  const report=today?.date===journey.date?today:undefined;
  const next=steps.find(step=>step.id===journey.next&&step.selectable&&(step.status==='not-recorded'||step.status==='partial'));
  const action:FocusAction=next?{kind:'step',id:next.id}:report?{kind:'report',date:report.date}:{kind:'journal'};
  // Keep the proof in memory only, never on a DOM attribute or in storage.
  // A changed explicit answer/photo is stale even when the status is unchanged.
  const signature=JSON.stringify({date:journey.date,mode:journey.mode,phase:journey.phase,session:journey.session,available:journey.available,steps,started:journey.started,action,report:report??null});
  return {steps,recorded,total:steps.length,complete:steps.length>0&&recorded===steps.length,started:journey.started,action,signature};
}
export type AccountJourneyFocus=ReturnType<typeof accountJourneyFocus>;
export function currentAccountJourneyFocus(moments:readonly FoodMoment[],checkIns:readonly DailyCheckIn[],now:Date,mode:JourneyMode){
  const journey=getGuestDayJourney(moments,checkIns,now,mode,'account');
  return {journey,focus:accountJourneyFocus(journey,getGuestTodayReview(moments,checkIns,now,'account'))};
}
export function sameAccountJourneyFocus(rendered:AccountJourneyFocus,fresh:AccountJourneyFocus):boolean{
  return rendered.signature===fresh.signature;
}
