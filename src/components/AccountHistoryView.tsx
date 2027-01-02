import React from 'react';
import { CalendarRange } from 'lucide-react';
import type { Scope } from '../auth/journalScope';
import { personalScopeCurrent } from '../auth/personalContext';
import type { DailyCheckIn, FoodMoment } from '../types';
import { useLanguage } from '../i18n';
import { accountHistoryAllowed, historyMealForSelection, readAccountHistory, withAccountHistory } from '../utils/accountHistory';
import type { GuestDayReview as RecordedDay } from '../utils/guestDayReview';
import { GuestDayReview, GuestReviewCards, GuestReviewPicker } from './GuestDayReview';

type Props={
  scope:Scope; initialDate?:string|null; journalReadable:boolean; moments:FoodMoment[]; checkIns:DailyCheckIn[];
  minute:number; isCurrentRoute:()=>boolean; detailOpen:boolean; editorOpen:boolean;
  onSelectMeal:(meal:FoodMoment)=>boolean;
};
type Focus='report'|'origin'|'meal';
type Snapshot={days:RecordedDay[];moments:FoodMoment[];checkIns:DailyCheckIn[]};

const copy={
  en:{title:'History & calendar',choose:'Choose a recorded day to open its report.',intro:'Review the days you recorded, including meals and optional observations. Days without entries are not shown.',empty:'There are no recorded days yet. Your history will appear when you record something.',loading:'Opening your recorded days…',unavailable:'Your history could not be opened safely. Reload to try again.',reload:'Reload page',gone:'That day no longer has recorded entries. Choose another recorded day.',changed:'That meal changed or could not be verified. No detail was opened.'},
  ar:{title:'السجل والتقويم',choose:'اختر يوماً مسجّلاً لفتح تقريره.',intro:'راجع الأيام التي سجّلتها، بما فيها الوجبات والملاحظات الاختيارية. لا نعرض أياماً بلا تسجيل.',empty:'لا توجد أيام مسجّلة بعد. سيظهر سجلك عند تسجيل شيء.',loading:'جارٍ فتح أيامك المسجّلة…',unavailable:'تعذر فتح سجلك بأمان. أعد تحميل الصفحة للمحاولة مجدداً.',reload:'إعادة تحميل الصفحة',gone:'لم تعد لهذا اليوم تسجيلات. اختر يوماً مسجّلاً آخر.',changed:'تغيّرت الوجبة أو تعذر التحقق منها. لم تُفتح تفاصيلها.'},
} as const;

export const AccountHistoryView:React.FC<Props> = function AccountHistoryView({scope,initialDate,journalReadable,moments,checkIns,minute,isCurrentRoute,detailOpen,editorOpen,onSelectMeal}:Props){
  const {language}=useLanguage();
  const c=copy[language==='ar'?'ar':'en'];
  const [snapshot,setSnapshot]=React.useState<Snapshot|null>(null);
  const [selectedDate,setSelectedDate]=React.useState<string|null>(null);
  const [pickerChoice,setPickerChoice]=React.useState('');
  const [failed,setFailed]=React.useState(false);
  const [notice,setNotice]=React.useState<'gone'|'changed'|null>(null);
  const mounted=React.useRef(false), loadEpoch=React.useRef(0), actionEpoch=React.useRef(0);
  const readable=React.useRef(journalReadable);readable.current=journalReadable;
  const latestJournal=React.useRef({moments,checkIns});latestJournal.current={moments,checkIns};
  const selection=React.useRef<string|null>(null);
  const modalOpen=React.useRef(detailOpen||editorOpen);
  const modalNow=detailOpen||editorOpen;
  React.useLayoutEffect(()=>{if(modalNow&&!modalOpen.current)++actionEpoch.current;modalOpen.current=modalNow},[modalNow]);
  const selectMeal=React.useRef(onSelectMeal);selectMeal.current=onSelectMeal;
  const initialSelection=React.useRef(initialDate??null);
  const originCard=React.useRef<string|null>(null), openedMeal=React.useRef<string|null>(null);
  const pendingFocus=React.useRef<Focus|null>(null);
  const heading=React.useRef<HTMLHeadingElement>(null), reportHeading=React.useRef<HTMLHeadingElement>(null);
  const pickerButton=React.useRef<HTMLButtonElement>(null), picker=React.useRef<HTMLSelectElement>(null);
  const cardRefs=React.useRef(new Map<string,HTMLButtonElement>());
  const container=React.useRef<HTMLDivElement>(null);
  const current=React.useCallback(()=>mounted.current&&isCurrentRoute()&&accountHistoryAllowed(scope,readable.current),[scope,isCurrentRoute]);

  const accept=React.useCallback((days:RecordedDay[])=>{
    const initial=initialSelection.current;initialSelection.current=null;
    if(initial){
      if(days.some(day=>day.date===initial)){selection.current=initial;setPickerChoice(initial);setSelectedDate(initial);setNotice(null);pendingFocus.current='report';}
      else{setPickerChoice('');setNotice('gone');pendingFocus.current='origin';}
    }else if(selection.current&&!days.some(day=>day.date===selection.current)){
      selection.current=null;setSelectedDate(null);setPickerChoice('');setNotice('gone');pendingFocus.current='origin';
    }else if(selection.current&&openedMeal.current&&!days.find(day=>day.date===selection.current)?.meals.some(row=>row.id===openedMeal.current)){
      pendingFocus.current='report';
    }
    setPickerChoice(choice=>days.some(day=>day.date===choice)?choice:'');
    setSnapshot({days,...latestJournal.current});setFailed(false);
  },[]);
  const refresh=React.useCallback(async()=>{
    const epoch=++loadEpoch.current;
    const guard=()=>current()&&epoch===loadEpoch.current;
    if(!current()){setSnapshot(null);setFailed(true);return}
    try{const days=await readAccountHistory(scope,guard);if(guard())accept(days)}
    catch{if(guard()){setSnapshot(null);setFailed(true)}}
  },[scope,current,moments,checkIns,accept]);
  React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++loadEpoch.current;++actionEpoch.current}},[]);
  React.useEffect(()=>{
    void refresh();
    // Refresh on owner-local durable writes even before the App's state copy
    // arrives. Never read unscoped/legacy keys or use an external service.
    const storage=(event:StorageEvent)=>{
      if(!personalScopeCurrent(scope)){++actionEpoch.current;++loadEpoch.current;setSnapshot(null);setFailed(true);return}
      if(event.key==='nimmapp_moments_v2'||event.key==='nimmapp_checkins_v2'||event.key===null)void refresh();
    };
    const saved=()=>void refresh();
    window.addEventListener('storage',storage);window.addEventListener('rhythm-journal-saved',saved);
    return()=>{++loadEpoch.current;window.removeEventListener('storage',storage);window.removeEventListener('rhythm-journal-saved',saved)};
  },[refresh,scope,minute,journalReadable]);

  const ready=journalReadable&&!failed&&snapshot!==null&&snapshot.moments===moments&&snapshot.checkIns===checkIns;
  const openDate=async(date:string,fromCard=false)=>{
    if(!current()||modalOpen.current||!ready||!snapshot?.days.some(day=>day.date===date))return;
    const epoch=++actionEpoch.current;
    const guard=()=>current()&&!modalOpen.current&&epoch===actionEpoch.current;
    try{
      const days=await readAccountHistory(scope,guard);
      if(!guard())return;
      ++loadEpoch.current;
      originCard.current=fromCard?date:null;openedMeal.current=null;
      accept(days);
      if(!days.some(day=>day.date===date)){selection.current=null;setSelectedDate(null);setPickerChoice('');setNotice('gone');pendingFocus.current='origin';return}
      selection.current=date;setPickerChoice(date);setSelectedDate(date);setNotice(null);pendingFocus.current='report';
    }catch{if(guard()){setSnapshot(null);setFailed(true)}}
  };
  const back=()=>{
    if(!current()||modalOpen.current)return;
    ++actionEpoch.current;selection.current=null;openedMeal.current=null;pendingFocus.current='origin';setSelectedDate(null);setNotice(null);
  };
  const openMeal=async(expected:FoodMoment)=>{
    const date=selection.current;
    if(!date||!current()||modalOpen.current||!ready)return;
    const epoch=++actionEpoch.current;
    const guard=()=>current()&&!modalOpen.current&&epoch===actionEpoch.current&&selection.current===date;
    try{
      const result=await withAccountHistory(scope,guard,days=>{
        const meal=historyMealForSelection(days,date,expected);
        if(!meal||!guard())return {days,opened:false};
        const opened=selectMeal.current(meal);
        if(opened)openedMeal.current=meal.id;
        return {days,opened};
      });
      if(!guard())return;
      ++loadEpoch.current;accept(result.days);
      if(!result.opened){setNotice(result.days.some(day=>day.date===date)?'changed':'gone');pendingFocus.current=selection.current?'report':'origin'}
    }catch{if(guard()){setSnapshot(null);setFailed(true)}}
  };

  const day=ready?snapshot.days.find(item=>item.date===selectedDate):undefined;
  const wasModalOpen=React.useRef(false);
  React.useLayoutEffect(()=>{
    if(detailOpen||editorOpen){wasModalOpen.current=true;return}
    if(wasModalOpen.current){
      wasModalOpen.current=false;
      if(openedMeal.current&&!pendingFocus.current)pendingFocus.current='meal';
    }
    if(!ready||!pendingFocus.current)return;
    const focus=pendingFocus.current;
    const target=focus==='report'?reportHeading.current:
      focus==='meal'&&day?Array.from(container.current?.querySelectorAll<HTMLButtonElement>('[data-testid^="guest-review-meal-"]')??[]).find((el:HTMLButtonElement)=>el.dataset.testid===`guest-review-meal-${openedMeal.current}`)??reportHeading.current:
      (originCard.current?cardRefs.current.get(originCard.current):null)??(pickerButton.current&&!pickerButton.current.disabled?pickerButton.current:picker.current)??heading.current;
    let frame=0,remaining=30;
    const restore=()=>{
      if(!target?.isConnected)return;
      if(!target.closest('[inert]')){
        target.focus({preventScroll:true});
        if(document.activeElement===target){pendingFocus.current=null;if(focus==='meal'||focus==='report')openedMeal.current=null;target.scrollIntoView({block:'nearest',inline:'nearest'});return}
      }
      if(remaining-->0)frame=requestAnimationFrame(restore);
    };
    restore();return()=>cancelAnimationFrame(frame);
  });
  if(scope.mode!=='account'||!personalScopeCurrent(scope))return null;
  return <div ref={container} data-testid="account-history" dir={language==='ar'?'rtl':'ltr'} className="mx-auto max-w-2xl min-w-0 space-y-4 pb-8 xl:max-w-7xl">
    <header className="rounded-3xl border border-[#E5DAC6] bg-[#FFFDF8] p-4 sm:p-6">
      <h1 ref={heading} data-testid="account-history-heading" tabIndex={-1} className="flex items-center gap-2 text-2xl font-black text-[#293D34] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"><CalendarRange size={22} aria-hidden="true" className="shrink-0"/>{c.title}</h1>
      <p className="mt-2 text-sm text-stone-700">{c.intro}</p>
    </header>
    {(!journalReadable||failed)?<section role="alert" data-testid="account-history-recovery" className="rounded-2xl bg-amber-50 p-4 text-amber-950"><p>{c.unavailable}</p><button type="button" className="mt-3 min-h-11 rounded-xl border border-amber-300 bg-white px-3 py-2 font-bold focus-visible:outline-2" onClick={()=>window.location.reload()}>{c.reload}</button></section>:
      !ready?<p role="status" className="rounded-2xl bg-white p-4">{c.loading}</p>:<>
      {notice&&<p role="status" data-testid="account-history-notice" className="rounded-2xl bg-amber-50 p-4 text-amber-950">{c[notice]}</p>}
      {snapshot.days.length?<div data-testid="account-history-inspector" className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4">
          <GuestReviewPicker explicitChoice days={snapshot.days} initialChoice={null} accountChoice={{value:pickerChoice,onChange:date=>{if(current()&&!modalOpen.current)setPickerChoice(date)}}} selectRef={picker} triggerRef={pickerButton} onReview={date=>void openDate(date)}/>
          <div className={day?'hidden md:block':''}><GuestReviewCards days={snapshot.days} selectedDate={selectedDate} cardRef={(date,button)=>{if(button)cardRefs.current.set(date,button);else cardRefs.current.delete(date)}} onReview={date=>void openDate(date,true)}/></div>
        </div>
        {day?<GuestDayReview account backToHistory day={day} headingRef={reportHeading} onBack={back} onSelectMeal={meal=>void openMeal(meal)}/>:<p className="hidden rounded-3xl border border-[#E5DAC6] bg-[#FFFDF8] p-6 text-sm text-stone-700 xl:block">{c.choose}</p>}
      </div>:<p data-testid="account-history-empty" role="status" className="rounded-2xl border border-[#E5DAC6] bg-[#FFFDF8] p-5 text-sm text-stone-700">{c.empty}</p>}
    </>}
  </div>;
};
