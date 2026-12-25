import { JournalConflict, readJournal, type Scope } from '../auth/journalScope';
import { personalScopeCurrent, requirePersonalScope, withPersonalContext } from '../auth/personalContext';
import { getGuestDayReviews, type GuestDayReview } from './guestDayReview';
import type { FoodMoment } from '../types';

export function accountHistoryAllowed(scope:Scope|undefined,journalReadable:boolean):scope is Scope {
  return journalReadable&&scope?.mode==='account'&&personalScopeCurrent(scope);
}

/** Use the same verified owner lock and V2 journal validation as the rest of
 * the journal. This route never runs migrations, writes, syncs or imports. */
export function withAccountHistory<T>(scope:Scope|undefined,guard:()=>boolean,project:(days:GuestDayReview[])=>T):Promise<T> {
  const valid=()=>scope?.mode==='account'&&guard();
  return withPersonalContext(scope,valid,current=>{
    const keys=['nimmapp_moments_v2','nimmapp_checkins_v2'];
    const before=keys.map(key=>localStorage.getItem(key));
    const journal=readJournal();
    requirePersonalScope(current,valid);
    if(keys.some((key,i)=>localStorage.getItem(key)!==before[i]))throw new JournalConflict();
    const days=getGuestDayReviews(journal.moments,journal.checkIns,new Date(),'account');
    requirePersonalScope(current,valid);
    return project(days);
  });
}

export function readAccountHistory(scope:Scope|undefined,guard:()=>boolean):Promise<GuestDayReview[]> {
  return withAccountHistory(scope,guard,days=>days);
}

/** Never resolve a vanished date to the latest date. A meal must still be a
 * unique eligible row in the explicitly selected day and match its preimage. */
export function historyMealForSelection(days:readonly GuestDayReview[],date:string,expected:FoodMoment):FoodMoment|undefined {
  const matching=days.find(day=>day.date===date)?.meals.filter(meal=>meal.id===expected.id)??[];
  return matching.length===1&&JSON.stringify(matching[0])===JSON.stringify(expected)?matching[0]:undefined;
}
