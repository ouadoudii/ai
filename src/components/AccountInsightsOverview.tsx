import React from 'react';
import { Activity, CalendarDays, ChevronRight, Moon, Sparkles, Utensils, Zap } from 'lucide-react';
import type { Scope } from '../auth/journalScope';
import { personalScopeCurrent } from '../auth/personalContext';
import type { DailyCheckIn, FoodMoment } from '../types';
import { useLanguage } from '../i18n';
import { accountHistoryAllowed, readAccountHistory, withAccountHistory } from '../utils/accountHistory';
import type { GuestDayReview } from '../utils/guestDayReview';

// Only the already verified account-history projection is evidence. A category
// is a set of recorded dates, not a row count, score, streak or date span.
export function summarizeAccountInsights(days: readonly GuestDayReview[]) {
  const recorded=new Set<string>(), meals=new Set<string>(), sleep=new Set<string>(), energy=new Set<string>(), journey=new Set<string>();
  for(const day of days){
    const hasMeals=day.meals.length>0,hasSleep=day.duration!==undefined||day.wake!==undefined,hasEnergy=day.midday!==undefined||day.evening!==undefined,hasJourney=Boolean(day.journey?.length);
    if(!hasMeals&&!hasSleep&&!hasEnergy&&!hasJourney)continue;
    recorded.add(day.date);
    if(hasMeals)meals.add(day.date);
    if(hasSleep)sleep.add(day.date);
    if(hasEnergy)energy.add(day.date);
    if(hasJourney)journey.add(day.date);
  }
  return {recordedDays:recorded.size,mealDays:meals.size,sleepDays:sleep.size,energyDays:energy.size,otherOnlyDays:[...journey].filter(date=>!meals.has(date)&&!sleep.has(date)&&!energy.has(date)).length,latestDate:[...recorded].sort().at(-1)??null};
}

const copy={
  en:{title:'Insights',eyebrow:'Your recorded rhythm',intro:'A picture of what you recorded, without scores or judgments.',recorded:'Recorded days',meals:'Meal days',sleep:'Sleep days',energy:'Energy days',other:'Other observation-only days',note:'Meal, sleep and energy days can overlap. Other-only days contain journey observations without a recorded meal, sleep or energy value.',empty:'Nothing recorded yet. Your insights will appear as you record your day.',loading:'Opening your recorded insights…',unavailable:'Your recorded insights could not be opened safely. Try again.',refresh:'Refresh insights',changed:'That recorded day changed. Review the refreshed insights before opening a day.',latest:'Review latest recorded day',badge:(n:number)=>n===0?'No days with recorded meals yet':`Days with recorded meals: ${n}`},
  ar:{title:'اكتشافاتك',eyebrow:'إيقاعك المسجّل',intro:'صورة لما سجّلته، من دون درجات أو أحكام.',recorded:'أيام مسجّلة',meals:'أيام الوجبات',sleep:'أيام النوم',energy:'أيام الطاقة',other:'أيام ملاحظات أخرى فقط',note:'قد تتداخل أيام الوجبات والنوم والطاقة. أيام الملاحظات الأخرى فقط تتضمن ملاحظات يومية من دون تسجيل وجبة أو نوم أو طاقة.',empty:'لا توجد تسجيلات بعد. ستظهر اكتشافاتك عند تسجيل يومك.',loading:'جارٍ فتح اكتشافاتك المسجّلة…',unavailable:'تعذر فتح اكتشافاتك بأمان. حاول مجدداً.',refresh:'تحديث الاكتشافات',changed:'تغيّر اليوم المسجّل. راجع الاكتشافات المحدّثة قبل فتح يوم.',latest:'راجع آخر يوم مسجّل',badge:(n:number)=>n===0?'لا توجد أيام سُجّلت فيها وجبات بعد':`أيام سُجّلت فيها وجبات: ${n}`},
} as const;

type Props={scope:Scope;journalReadable:boolean;moments:FoodMoment[];checkIns:DailyCheckIn[];minute:number;isCurrentRoute:()=>boolean;onOpenDate:(date:string)=>void};
type References={moments:FoodMoment[];checkIns:DailyCheckIn[];minute:number};
type Snapshot=References&{days:GuestDayReview[]};
const sameReferences=(a:References,b:References)=>a.moments===b.moments&&a.checkIns===b.checkIns&&a.minute===b.minute;

export const AccountInsightsOverview:React.FC<Props> = ({scope,journalReadable,moments,checkIns,minute,isCurrentRoute,onOpenDate})=>{
  const {language}=useLanguage();const locale=language==='ar'?'ar':'en',c=copy[locale];
  const [snapshot,setSnapshot]=React.useState<Snapshot|null>(null),[failed,setFailed]=React.useState(false),[changed,setChanged]=React.useState(false),[opening,setOpening]=React.useState(false);
  const mounted=React.useRef(false),loadEpoch=React.useRef(0),actionEpoch=React.useRef(0);
  const latest=React.useRef({moments,checkIns,minute,journalReadable});latest.current={moments,checkIns,minute,journalReadable};
  const current=React.useCallback(()=>mounted.current&&isCurrentRoute()&&accountHistoryAllowed(scope,latest.current.journalReadable),[scope,isCurrentRoute]);
  const refresh=React.useCallback(async()=>{
    const epoch=++loadEpoch.current,refs=latest.current;
    const guard=()=>current()&&epoch===loadEpoch.current&&sameReferences(refs,latest.current);
    setSnapshot(null);
    if(!current()){setFailed(true);return;}
    setFailed(false);
    try{const days=await readAccountHistory(scope,guard);if(guard())setSnapshot({days,...refs});}
    catch{if(guard()){setSnapshot(null);setFailed(true);}}
  },[scope,current]);
  React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++loadEpoch.current;++actionEpoch.current;}},[]);
  React.useEffect(()=>{
    void refresh();
    const storage=(event:StorageEvent)=>{
      const identity=event.key===null||event.key==='nimmapp_journal_scope_v1'||event.key==='cary_access_mode_v1'||event.key==='cary_auth_session_v1';
      if(identity||!personalScopeCurrent(scope)){++actionEpoch.current;setOpening(false);setChanged(false);}
      if(identity||!personalScopeCurrent(scope)||event.key==='nimmapp_moments_v2'||event.key==='nimmapp_checkins_v2')void refresh();
    };
    const saved=()=>void refresh();
    window.addEventListener('storage',storage);window.addEventListener('rhythm-journal-saved',saved);window.addEventListener('rhythm-journal-updated',saved);
    return()=>{++loadEpoch.current;window.removeEventListener('storage',storage);window.removeEventListener('rhythm-journal-saved',saved);window.removeEventListener('rhythm-journal-updated',saved);};
  },[scope,refresh,moments,checkIns,minute,journalReadable]);
  const ready=journalReadable&&!failed&&snapshot!==null&&sameReferences(snapshot,{moments,checkIns,minute});
  const summary=ready?summarizeAccountInsights(snapshot.days):null;
  const expected=summary?.latestDate?snapshot?.days.find(day=>day.date===summary.latestDate):undefined;
  const openLatest=async()=>{
    if(!current()||!ready||!expected||opening)return;
    const epoch=++actionEpoch.current;const guard=()=>current()&&epoch===actionEpoch.current;
    setOpening(true);setChanged(false);
    try{
      const didOpen=await withAccountHistory(scope,guard,days=>{
        const actual=days.find(day=>day.date===expected.date);
        if(!guard()||!actual||JSON.stringify(actual)!==JSON.stringify(expected))return false;
        onOpenDate(expected.date);return true;
      });
      if(guard()&&!didOpen){setChanged(true);void refresh();}
    }catch{if(guard()){setSnapshot(null);setFailed(true);}}
    finally{if(guard())setOpening(false);}
  };
  if(scope.mode!=='account'||!personalScopeCurrent(scope))return null;
  const number=(n:number)=>new Intl.NumberFormat(locale).format(n);
  const metric=(id:string,label:string,value:number,Icon:typeof Activity,wide=false)=><div data-testid={`account-insights-${id}`} data-count={value} className={`${wide?'col-span-2 bg-[#F5DFB7] border-[#D1A76B]':'bg-[#FFFCF7] border-[#E5DAC6]'} min-w-0 rounded-2xl border p-3 sm:p-4`}><dt className="flex items-center gap-2 text-sm font-bold text-[#3F5739]"><Icon className="h-5 w-5 shrink-0" aria-hidden="true"/><span className="min-w-0 break-words">{label}</span></dt><dd className="mt-1 text-2xl font-black text-[#293D34]"><bdi>{number(value)}</bdi></dd></div>;
  const focus='focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]';
  return <section data-testid="account-insights-overview" className="min-w-0 rounded-3xl border border-[#E5DAC6] bg-[#FAF7F2] p-4 text-[#293D34] sm:p-6">
    <header><p className="flex items-center gap-2 text-xs font-bold text-amber-900"><Activity className="h-4 w-4" aria-hidden="true"/>{c.eyebrow}</p><h1 data-testid="account-insights-heading" className="mt-2 text-3xl font-display font-black sm:text-4xl">{c.title}</h1><p className="mt-2 text-sm leading-relaxed text-stone-700">{c.intro}</p></header>
    {!journalReadable||failed?<div role="alert" data-testid="account-insights-error" className="mt-4 rounded-2xl bg-amber-50 p-3 text-amber-950"><p>{c.unavailable}</p><button type="button" className={`mt-2 min-h-11 rounded-xl border border-amber-300 bg-white px-3 font-bold ${focus}`} onClick={()=>void refresh()}>{c.refresh}</button></div>:!summary?<p role="status" data-testid="account-insights-loading" className="mt-4 rounded-2xl bg-white p-3">{c.loading}</p>:<>
      <dl className="mt-4 grid grid-cols-2 gap-2">{metric('recorded-days',c.recorded,summary.recordedDays,CalendarDays,true)}{metric('meal-days',c.meals,summary.mealDays,Utensils)}{metric('sleep-days',c.sleep,summary.sleepDays,Moon)}{metric('energy-days',c.energy,summary.energyDays,Zap)}{metric('other-days',c.other,summary.otherOnlyDays,Sparkles)}</dl>
      <p data-testid="insights-observed-days" className="mt-3 inline-flex max-w-full items-center gap-2 rounded-xl border border-[#E8DFD3] bg-[#FFF8EB] px-3 py-2 text-xs font-semibold leading-relaxed text-[#493C2A]"><span className="h-2 w-2 shrink-0 rounded-full bg-[#A76B28]" aria-hidden="true"/><span className="min-w-0 break-words">{c.badge(summary.mealDays)}</span></p>
      <p className="mt-2 text-xs leading-relaxed text-stone-700">{c.note}</p>
      {changed&&<p role="status" data-testid="account-insights-changed" className="mt-3 rounded-xl bg-amber-50 p-3 text-amber-950">{c.changed}</p>}
      {expected?<button type="button" data-testid="account-insights-latest-day" data-recorded-date={expected.date} disabled={opening} onClick={()=>void openLatest()} className={`mt-4 flex min-h-11 w-full min-w-0 items-center gap-3 rounded-2xl bg-[#293D34] p-3 text-start font-bold text-white disabled:opacity-60 ${focus}`}><CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true"/><span className="min-w-0 flex-1"><span className="block">{c.latest}</span><span className="block text-sm font-normal text-white/85">{new Intl.DateTimeFormat(locale,{dateStyle:'full',timeZone:'UTC'}).format(new Date(`${expected.date}T12:00:00Z`))}</span></span><ChevronRight className="h-5 w-5 shrink-0 rtl:rotate-180" aria-hidden="true"/></button>:<p data-testid="account-insights-empty" className="mt-4 rounded-2xl bg-white p-3 text-sm">{c.empty}</p>}
    </>}
  </section>;
};
