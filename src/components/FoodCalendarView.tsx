import { displayMealLocation } from '../utils/mealLocation';
import React from 'react';
import { DailyCheckIn, FoodMoment } from '../types';
import { GuestDayReview, GuestReviewCards, GuestReviewPicker } from './GuestDayReview';
import { getLocalDateKey } from '../utils/dateKey';
import { getGuestDayReviews } from '../utils/guestDayReview';
import { MOODS } from '../data/momentsData';
import { Calendar as CalendarIcon,Clock,MapPin,Plus,Bookmark,Search } from 'lucide-react';
import { useLanguage,type AppLanguage } from '../i18n';
import { filterMoments,type MomentListFilter,type MomentDateRange,type MomentSearchScope,type MomentCategoryFilter } from '../utils/momentFilters';
import { sortJournalMoments,type JournalSortOrder } from '../utils/journalSort';
import { getMomentCategoryLabel } from '../utils/momentCardCopy';

interface FoodCalendarViewProps{selectionOnly?:boolean;accountDayReports?:boolean;initialReviewDate?:string|null;initialGuestReviewDate?:string|null;onReturnToToday?:()=>void;moments:FoodMoment[];recordedMoments?:FoodMoment[];checkIns?:DailyCheckIn[];onSelectMoment:(moment:FoodMoment)=>void;onOpenAddModal:()=>void;}
const localeByLanguage:Record<AppLanguage,string>={en:'en-US',de:'de-DE',fr:'fr-FR',ar:'ar'};
const copy:Record<AppLanguage,{archive:string;title:string;description:string;add:string;today:string;yesterday:string;entry:string;entries:string;timeSuffix:string;all:string;favorites:string;emptyFavorites:string;emptyJournal:string;emptyRange:string;showAllDays:string;search:string;emptySearch:string;newest:string;oldest:string;sortLabel:string;rangeLabel:string;rangeAll:string;range7:string;range30:string;searchScopeLabel:string;scopeAll:string;scopeNotes:string;categories:Record<string,string>;moods:Record<string,string>}>= {
 en:{archive:'Chronological archive',title:'Journal & timeline',description:'Your food journey day by day, ordered by breakfast, lunch and dinner.',add:'Add entry',today:'Today',yesterday:'Yesterday',entry:'entry',entries:'entries',timeSuffix:'',all:'All',favorites:'Favorites',emptyFavorites:'No favorites yet.',emptyJournal:'Your journal is ready whenever you are. Add a meal when you feel like it.',emptyRange:'Your earlier entries are still here. There are no entries in this period, and that is okay.',showAllDays:'Show all days',search:'Search meals, places, notes or tags',emptySearch:'No matching meals found.',newest:'Newest first',oldest:'Oldest first',sortLabel:'Journal order',rangeLabel:'History range',rangeAll:'All time',range7:'Last 7 days',range30:'Last 30 days',searchScopeLabel:'Search in',scopeAll:'All fields',scopeNotes:'Notes only',categories:{breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',snack:'Snack',coffee:'Coffee & cake',dessert:'Dessert',drinks:'Drinks & bar',travel:'Culinary travel'},moods:{energized:'Energized',satisfied:'Satisfied',light:'Light',indulgent:'Indulgent',comfort:'Comfort food',joyful:'Joyful'}},
 de:{archive:'Chronologisches Archiv',title:'Tagebuch & Chronologie',description:'Deine kulinarische Reise Tag für Tag geordnet nach Frühstück, Mittag- und Abendessen.',add:'Eintrag erfassen',today:'Heute',yesterday:'Gestern',entry:'Eintrag',entries:'Einträge',timeSuffix:' Uhr',all:'Alle',favorites:'Favoriten',emptyFavorites:'Noch keine Favoriten.',emptyJournal:'Dein Tagebuch ist da, wenn du möchtest. Halte eine Mahlzeit fest, wann es dir passt.',emptyRange:'Deine früheren Einträge sind weiterhin da. Für diesen Zeitraum gibt es keine Einträge – das ist in Ordnung.',showAllDays:'Alle Tage anzeigen',search:'Mahlzeiten, Orte, Notizen oder Tags suchen',emptySearch:'Keine passenden Mahlzeiten gefunden.',newest:'Neueste zuerst',oldest:'Älteste zuerst',sortLabel:'Reihenfolge des Tagebuchs',rangeLabel:'Zeitraum',rangeAll:'Gesamter Zeitraum',range7:'Letzte 7 Tage',range30:'Letzte 30 Tage',searchScopeLabel:'Suchbereich',scopeAll:'Alle Felder',scopeNotes:'Nur Notizen',categories:{breakfast:'Frühstück',lunch:'Mittagessen',dinner:'Abendessen',snack:'Snack',coffee:'Kaffee & Kuchen',dessert:'Dessert',drinks:'Getränke & Bar',travel:'Kulinarische Reise'},moods:{energized:'Energiegeladen',satisfied:'Satt & zufrieden',light:'Leicht',indulgent:'Genuss',comfort:'Wohlfühl-Essen',joyful:'Feierlich'}},
 fr:{archive:'Archive chronologique',title:'Journal & chronologie',description:'Votre parcours alimentaire jour après jour, classé par petit-déjeuner, déjeuner et dîner.',add:'Ajouter une entrée',today:"Aujourd’hui",yesterday:'Hier',entry:'entrée',entries:'entrées',timeSuffix:'',all:'Tout',favorites:'Favoris',emptyFavorites:'Aucun favori pour le moment.',emptyJournal:'Ton journal t’attend quand tu en as envie. Ajoute un repas à ton rythme.',emptyRange:'Tes anciennes notes sont toujours là. Aucune note sur cette période, et c’est tout à fait normal.',showAllDays:'Voir tous les jours',search:'Rechercher repas, lieux, notes ou tags',emptySearch:'Aucun repas correspondant.',newest:'Plus récents',oldest:'Plus anciens',sortLabel:'Ordre du journal',rangeLabel:'Période',rangeAll:'Toute la période',range7:'7 derniers jours',range30:'30 derniers jours',searchScopeLabel:'Rechercher dans',scopeAll:'Tous les champs',scopeNotes:'Notes uniquement',categories:{breakfast:'Petit-déjeuner',lunch:'Déjeuner',dinner:'Dîner',snack:'En-cas',coffee:'Café & gâteau',dessert:'Dessert',drinks:'Boissons & bar',travel:'Voyage culinaire'},moods:{energized:'Énergique',satisfied:'Satisfait',light:'Léger',indulgent:'Gourmand',comfort:'Réconfortant',joyful:'Joyeux'}},
 ar:{archive:'الأرشيف الزمني',title:'اليوميات والتسلسل الزمني',description:'رحلتك مع الطعام يوماً بعد يوم، مرتبة حسب الفطور والغداء والعشاء.',add:'إضافة تدوينة',today:'اليوم',yesterday:'أمس',entry:'تدوينة',entries:'تدوينات',timeSuffix:'',all:'الكل',favorites:'المفضلة',emptyFavorites:'لا توجد وجبات مفضلة بعد.',emptyJournal:'يومياتك هنا متى أحببت. سجّل وجبة حين يناسبك، وعلى راحتك.',emptyRange:'تدويناتك السابقة محفوظة. لا توجد تدوينات في هذه الفترة، وهذا طبيعي.',showAllDays:'عرض كل الأيام',search:'ابحث عن وجبة أو مكان أو ملاحظة أو وسم',emptySearch:'لم يتم العثور على وجبات مطابقة.',newest:'الأحدث أولاً',oldest:'الأقدم أولاً',sortLabel:'ترتيب اليوميات',rangeLabel:'الفترة الزمنية',rangeAll:'كل الوقت',range7:'آخر 7 أيام',range30:'آخر 30 يوماً',searchScopeLabel:'نطاق البحث',scopeAll:'كل الحقول',scopeNotes:'الملاحظات فقط',categories:{breakfast:'فطور',lunch:'غداء',dinner:'عشاء',snack:'وجبة خفيفة',coffee:'قهوة وحلوى',dessert:'حلوى',drinks:'مشروبات',travel:'رحلة طعام'},moods:{energized:'مفعم بالطاقة',satisfied:'راضٍ',light:'خفيف',indulgent:'استمتاع',comfort:'طعام مريح',joyful:'سعيد'}}};
const categoryOptions:Exclude<MomentCategoryFilter,'all'>[]=['breakfast','lunch','dinner','snack','coffee','dessert','drinks','travel'];
const dayJumpLabel:Record<AppLanguage,string>={
 en:'Jump to a day',de:'Zu einem Tag springen',fr:'Aller à un jour',ar:'انتقل إلى يوم',
};

const dayFocusCopy:Record<AppLanguage,{review:string;back:string;focused:string}>={
 en:{review:'Review this day',back:'Return to all matching days',focused:'Reviewing one day'},
 de:{review:'Diesen Tag ansehen',back:'Zu allen passenden Tagen zurück',focused:'Ansicht eines Tages'},
 fr:{review:'Voir cette journée',back:'Revenir à toutes les journées correspondantes',focused:'Vue d’une journée'},
 ar:{review:'راجع هذا اليوم',back:'العودة إلى كل الأيام المطابقة',focused:'مراجعة يوم واحد'},
};

const isValidJournalDate=(date:string):boolean=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const parsed=new Date(`${date}T00:00:00Z`);
 return Number.isFinite(parsed.valueOf())&&parsed.toISOString().slice(0,10)===date;
};

// Only valid visible dates are eligible; a filtered-out selection never revives.
export const resolveJournalFocusedDate=(selected:string|null,visibleDates:readonly string[],selectionOnly=false):string|null=>
 !selectionOnly&&selected!==null&&new Set(visibleDates.filter(isValidJournalDate)).size>=2&&isValidJournalDate(selected)&&visibleDates.includes(selected)?selected:null;

const unknownTimeByLanguage:Record<AppLanguage,string>={en:'Time unknown',de:'Zeit unbekannt',fr:'Heure inconnue',ar:'الوقت غير معروف'};

// Distinguish a quiet date-range gap from an entirely new journal or a search with no matches.
export const shouldOfferFullJournal=(totalCount:number,visibleCount:number,dateRange:MomentDateRange,filter:MomentListFilter,query:string,category:MomentCategoryFilter):boolean=>
 totalCount>0&&visibleCount===0&&dateRange!=='all'&&filter==='all'&&!query.trim()&&category==='all';

export const FoodCalendarView:React.FC<FoodCalendarViewProps>=({moments,recordedMoments=moments,checkIns=[],onSelectMoment,onOpenAddModal,selectionOnly,accountDayReports=false,initialReviewDate=null,initialGuestReviewDate=null,onReturnToToday})=>{
 const {language}=useLanguage();const c=copy[language];const [filter,setFilter]=React.useState<MomentListFilter>('all');const [query,setQuery]=React.useState('');const [sortOrder,setSortOrder]=React.useState<JournalSortOrder>('newest');const [dateRange,setDateRange]=React.useState<MomentDateRange>('all');const [searchScope,setSearchScope]=React.useState<MomentSearchScope>('all');const [category,setCategory]=React.useState<MomentCategoryFilter>('all');
 const favoriteCount=moments.filter(moment=>moment.isFavorite).length;
 const favoriteFilterLabel=language==='de'?'Gespeicherte Mahlzeiten anzeigen':language==='fr'?'Afficher les repas enregistrés':language==='ar'?'عرض الوجبات المحفوظة':'Show saved meals';
 const categoryFilterLabel=language==='de'?'Nach Mahlzeitenkategorie filtern':language==='fr'?'Filtrer par catégorie de repas':language==='ar'?'تصفية حسب فئة الوجبة':'Filter by meal category';
  const resetSearchLabel=language==='de'?'Suche zurücksetzen':language==='fr'?'Réinitialiser la recherche':language==='ar'?'إعادة ضبط البحث':'Reset search';
 const visibleMoments=React.useMemo(()=>filterMoments(moments,filter,query,dateRange,new Date(),searchScope,category),[moments,filter,query,dateRange,searchScope,category]);
 const showDateRangeEmpty=shouldOfferFullJournal(moments.length,visibleMoments.length,dateRange,filter,query,category);
 const groupedMoments=React.useMemo(()=>{const map=new Map<string,FoodMoment[]>();sortJournalMoments(visibleMoments,sortOrder).forEach(m=>{const list=map.get(m.date)||[];list.push(m);map.set(m.date,list)});return Array.from(map.entries());},[visibleMoments,sortOrder]);
 const formatDayTitle=(dateStr:string)=>{try{const key=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;const now=new Date(),yesterday=new Date(now);yesterday.setDate(now.getDate()-1);if(dateStr===key(now))return c.today;if(dateStr===key(yesterday))return c.yesterday;const [y,m,d]=dateStr.split('-');return new Date(Number(y),Number(m)-1,Number(d)).toLocaleDateString(localeByLanguage[language],{weekday:'long',day:'2-digit',month:'short',year:'numeric'});}catch{return dateStr}};
 const [selectedDay,setSelectedDay]=React.useState<string|null>(()=>selectionOnly?null:initialReviewDate);
 const dayHeadings=React.useRef(new Map<string,HTMLHeadingElement>());
 const reviewButtons=React.useRef(new Map<string,HTMLButtonElement>());
 const journalHeading=React.useRef<HTMLHeadingElement>(null);
 const pendingFocus=React.useRef<{date:string;returning:boolean}|null>(!selectionOnly&&initialReviewDate?{date:initialReviewDate,returning:false}:null);
 const validDates=selectionOnly?[]:groupedMoments.map(([date])=>date).filter(isValidJournalDate);
 // A fresh Today intent also isolates its valid day from malformed-date groups.
 const focusedDay=initialReviewDate!==null&&selectedDay===initialReviewDate&&validDates.includes(selectedDay)&&groupedMoments.length>=2
  ? selectedDay : resolveJournalFocusedDate(selectedDay,validDates,selectionOnly);
 // Clear invalidated state rather than silently restoring it when filters change again.
 if(selectedDay!==focusedDay)setSelectedDay(focusedDay);
 const focusCopy=dayFocusCopy[language];
 const canReviewDays=validDates.length>=2;
 const jumpDates=validDates.slice(0,5);
 const showDayJump=focusedDay===null&&jumpDates.length>=2;
 const displayedGroups=focusedDay===null?groupedMoments:groupedMoments.filter(([date])=>date===focusedDay);
 const reviewDay=(date:string)=>{
  pendingFocus.current={date,returning:false};
  setSelectedDay(date);
 };
 const returnToMatchingDays=()=>{
  if(focusedDay===null)return;
  pendingFocus.current={date:focusedDay,returning:true};
  setSelectedDay(null);
 };
 React.useLayoutEffect(()=>{
  const pending=pendingFocus.current;
  if(!pending)return;
  pendingFocus.current=null;
  const target=pending.returning?reviewButtons.current.get(pending.date)??journalHeading.current:dayHeadings.current.get(pending.date)??journalHeading.current;
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 },[focusedDay]);
 const jumpToDay=(date:string)=>{
  const heading=dayHeadings.current.get(date);
  if(!heading)return;
  heading.focus({preventScroll:true});
  heading.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 };
 const reportEnabled=Boolean(selectionOnly||accountDayReports);
 const [guestDate,setGuestDate]=React.useState<string|null>(()=>reportEnabled?initialGuestReviewDate:null);
 const guestNow=new Date();
 const guestDays=reportEnabled?getGuestDayReviews(recordedMoments,checkIns,guestNow,accountDayReports?'account':'guest').filter(day=>day.date<=getLocalDateKey(guestNow)):[];
 const guestDay=guestDays.find(day=>day.date===guestDate);
 const guestHeading=React.useRef<HTMLHeadingElement>(null);
 const guestTrigger=React.useRef<HTMLButtonElement>(null);
 const guestCards=React.useRef(new Map<string,HTMLButtonElement>());
 const originatingGuestCard=React.useRef<string|null>(null);
 const guestFocusPending=React.useRef(Boolean(reportEnabled&&initialGuestReviewDate));
 const lastGuestDate=React.useRef<string|null>(reportEnabled?initialGuestReviewDate:null);
 const openedGuestMeal=React.useRef<string|null>(null);
 const guestReview=(date:string|null,fromCard=false)=>{if(date){if(!guestDays.some(day=>day.date===date))return;lastGuestDate.current=date;originatingGuestCard.current=fromCard?date:null;}openedGuestMeal.current=null;guestFocusPending.current=true;setGuestDate(date);};
 if(guestDate!==null&&!guestDay){guestFocusPending.current=true;openedGuestMeal.current=null;setGuestDate(null);}
 if(guestDay&&openedGuestMeal.current!==null&&!guestDay.meals.some(meal=>meal.id===openedGuestMeal.current)){openedGuestMeal.current=null;guestFocusPending.current=true;}
 React.useLayoutEffect(()=>{
  // A direct Today review has its own transient return origin. If its last
  // evidence disappears (e.g. deleting the only meal), return to Today
  // instead of silently selecting a different recorded date.
  if(reportEnabled&&onReturnToToday&&!guestDay){onReturnToToday();return;}
  if(!guestFocusPending.current)return;
  const target=guestDate?guestHeading.current:(originatingGuestCard.current?guestCards.current.get(originatingGuestCard.current):null)??guestTrigger.current??journalHeading.current;
  let frame=0, remainingFrames=30;
  const focus=()=>{
   if(!target?.isConnected)return;
   // The detail's passive teardown can follow several asynchronous journal
   // renders. Do not consume the pending focus request while its containing
   // region is inert, or while the browser has not actually accepted focus.
   if(!target.closest('[inert]')){
    target.focus({preventScroll:true});
    if(document.activeElement===target){
     guestFocusPending.current=false;
     target.scrollIntoView({block:guestDate?'center':'nearest',inline:'nearest'});
     return;
    }
   }
   if(remainingFrames-->0)frame=requestAnimationFrame(focus);
  };
  focus();
  return()=>cancelAnimationFrame(frame);
 });
 if(guestDay)return <GuestDayReview account={accountDayReports} day={guestDay} headingRef={guestHeading} backToToday={Boolean(onReturnToToday)} onBack={onReturnToToday??(()=>guestReview(null))} onSelectMeal={meal=>{const current=moments.find(row=>row.id===meal.id);if(current){openedGuestMeal.current=meal.id;onSelectMoment(current);}}} />;
 const resetSearch=()=>{setQuery('');setFilter('all');setSearchScope('all');setCategory('all');};
 return <div className="space-y-6 animate-in fade-in duration-200" dir={language==='ar'?'rtl':'ltr'}>
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 sm:p-6 rounded-3xl border border-stone-200/80 shadow-xs"><div><span className="text-xs font-semibold text-amber-600 block mb-1">{c.archive}</span><h2 ref={journalHeading} data-testid="timeline-heading" tabIndex={-1} className="rounded-sm font-display font-bold text-xl sm:text-2xl text-stone-900 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"><CalendarIcon aria-hidden="true" className="w-5 h-5 text-amber-600"/><span>{c.title}</span></h2><p className="text-xs text-stone-500 mt-1">{c.description}</p></div><button onClick={onOpenAddModal} className="self-start sm:self-auto flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"><Plus className="w-4 h-4"/><span>{c.add}</span></button></div>
  {reportEnabled&&<GuestReviewCards days={guestDays} cardRef={(date,button)=>{if(button)guestCards.current.set(date,button);else guestCards.current.delete(date);}} onReview={date=>guestReview(date,true)}/>}
  {reportEnabled&&<GuestReviewPicker days={guestDays} initialChoice={lastGuestDate.current} triggerRef={guestTrigger} onReview={guestReview}/>}
  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3"><div className="flex items-center gap-2" role="group" aria-label={c.sortLabel}><button type="button" data-testid="timeline-sort-newest" aria-pressed={sortOrder==='newest'} onClick={()=>setSortOrder('newest')} className="rounded-full px-3 py-2 text-xs font-bold border bg-white border-stone-200 text-stone-700">{c.newest}</button><button type="button" data-testid="timeline-sort-oldest" aria-pressed={sortOrder==='oldest'} onClick={()=>setSortOrder('oldest')} className="rounded-full px-3 py-2 text-xs font-bold border bg-white border-stone-200 text-stone-700">{c.oldest}</button></div><label className="flex items-center gap-2 text-xs font-semibold text-stone-600"><span>{c.rangeLabel}</span><select data-testid="timeline-date-range" value={dateRange} onChange={event=>setDateRange(event.target.value as MomentDateRange)} className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-800 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"><option value="all">{c.rangeAll}</option><option value="7d">{c.range7}</option><option value="30d">{c.range30}</option></select></label><div className="flex items-center gap-2" role="group" aria-label={c.favorites}><button type="button" data-testid="timeline-filter-all" aria-pressed={filter==='all'} onClick={()=>setFilter('all')} className={`rounded-full px-4 py-2 text-xs font-bold border ${filter==='all'?'bg-stone-900 text-white border-stone-900':'bg-white border-stone-200 text-stone-700'}`}>{c.all}</button><button type="button" data-testid="timeline-filter-favorites" aria-label={favoriteFilterLabel} aria-pressed={filter==='favorites'} onClick={()=>setFilter('favorites')} className={`rounded-full px-4 py-2 text-xs font-bold border flex items-center gap-1.5 ${filter==='favorites'?'bg-amber-500 text-white border-amber-500':'bg-white border-stone-200 text-stone-700'}`}><Bookmark className="w-3.5 h-3.5"/>{c.favorites} <span aria-hidden="true">({favoriteCount})</span></button></div>{!selectionOnly&&<><label className="flex items-center gap-2 text-xs font-semibold text-stone-600"><span>{c.searchScopeLabel}</span><select data-testid="timeline-search-scope" value={searchScope} onChange={event=>setSearchScope(event.target.value as MomentSearchScope)} className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs text-stone-800 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"><option value="all">{c.scopeAll}</option><option value="notes">{c.scopeNotes}</option></select></label><label className="relative flex-1 sm:max-w-sm"><span className="sr-only">{c.search}</span><Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" aria-hidden="true"/><input data-testid="timeline-search" type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder={c.search} className="w-full rounded-xl border border-stone-200 bg-white py-2.5 ps-9 pe-3 text-sm text-stone-800 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"/></label></>}</div>
  <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={categoryFilterLabel} data-testid="timeline-category-filters"><button type="button" data-testid="timeline-category-all" aria-pressed={category==='all'} onClick={()=>setCategory('all')} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold border ${category==='all'?'bg-amber-500 text-white border-amber-500':'bg-white border-stone-200 text-stone-700'}`}>{c.all}</button>{categoryOptions.map(option=><button key={option} type="button" data-testid={`timeline-category-${option}`} aria-pressed={category===option} onClick={()=>setCategory(option)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold border ${category===option?'bg-amber-500 text-white border-amber-500':'bg-white border-stone-200 text-stone-700'}`}>{c.categories[option]}</button>)}</div>
  {showDayJump&&<div role="group" aria-label={dayJumpLabel[language]} className="min-w-0 rounded-2xl border border-stone-200 bg-stone-50/80 px-3 py-2.5 sm:px-4">
   <p aria-hidden="true" className="mb-1.5 text-xs font-semibold text-stone-600">{dayJumpLabel[language]}</p>
   <div className="flex min-w-0 flex-wrap gap-2">
    {jumpDates.map(date=><button key={date} type="button" onClick={()=>jumpToDay(date)} className="min-h-11 max-w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-start text-xs font-semibold text-stone-700 break-words hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{formatDayTitle(date)}</button>)}
   </div>
  </div>}
  {focusedDay!==null&&<div data-testid="timeline-day-focus" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8DFD3] bg-[#FFFDF9] px-4 py-3">
   <p className="min-w-0 text-xs font-semibold text-stone-700">{focusCopy.focused}: {formatDayTitle(focusedDay)}</p>
   <button type="button" data-testid="timeline-day-focus-reset" onClick={returnToMatchingDays} className="min-h-11 max-w-full rounded-xl border border-[#D8D0C4] bg-white px-3 py-2 text-start text-xs font-semibold text-stone-700 break-words hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{focusCopy.back}</button>
  </div>}
  <div className="space-y-6" data-testid="moments-timeline">{showDateRangeEmpty&&<div data-testid="timeline-range-empty" role="status" className="rounded-3xl border border-[#E8DFD3] bg-[#FFFDF9] p-7 text-center"><p className="text-sm leading-7 text-[#4F574B]">{c.emptyRange}</p><button type="button" data-testid="timeline-range-reset" onClick={()=>setDateRange('all')} className="mt-4 min-h-11 rounded-xl bg-[#526B48] px-5 py-2.5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#526B48]/30">{c.showAllDays}</button></div>}{(query.trim()||category!=='all')&&groupedMoments.length===0&&<div data-testid="timeline-search-empty" className="rounded-3xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500"><p>{c.emptySearch}</p><button type="button" data-testid="timeline-search-reset" onClick={resetSearch} className="mt-4 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-stone-700">{resetSearchLabel}</button></div>}{!query.trim()&&category==='all'&&filter==='favorites'&&groupedMoments.length===0&&<div data-testid="favorites-empty" className="rounded-3xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">{c.emptyFavorites}</div>}{moments.length===0&&!query.trim()&&category==='all'&&filter==='all'&&<div data-testid="timeline-empty-journal" className="rounded-3xl border border-[#E8DFD3] bg-[#FFFDF9] p-7 text-center"><p className="text-sm leading-7 text-[#4F574B]">{c.emptyJournal}</p><button type="button" onClick={onOpenAddModal} className="mt-4 min-h-11 rounded-xl bg-[#526B48] px-5 py-2.5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#526B48]/30">{c.add}</button></div>}{displayedGroups.map(([dateKey,dayMoments])=>{const canJump=(showDayJump&&jumpDates.includes(dateKey))||focusedDay===dateKey||(!selectionOnly&&initialReviewDate===dateKey&&validDates.includes(dateKey));const canReview=focusedDay===null&&canReviewDays&&validDates.includes(dateKey);return <section key={dateKey} className="bg-white rounded-3xl border border-stone-200/80 shadow-xs overflow-hidden"><div className="px-5 py-3.5 bg-stone-50/80 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2"><div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"/><h3
   ref={canJump?(heading)=>{if(heading)dayHeadings.current.set(dateKey,heading);else dayHeadings.current.delete(dateKey);}:undefined}
   tabIndex={canJump?-1:undefined}
   className={`font-display font-bold text-sm sm:text-base text-stone-800${canJump?' rounded-sm focus:outline-2 focus:outline-offset-2 focus:outline-[#526B48]':''}`}
  >{formatDayTitle(dateKey)}</h3><span className="text-xs text-stone-500">({dayMoments.length} {dayMoments.length===1?c.entry:c.entries})</span></div>
   {canReview&&<button type="button" data-testid={`timeline-review-day-${dateKey}`} aria-label={`${focusCopy.review}: ${formatDayTitle(dateKey)}`} ref={button=>{if(button)reviewButtons.current.set(dateKey,button);else reviewButtons.current.delete(dateKey);}} onClick={()=>reviewDay(dateKey)} className="min-h-11 max-w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-start text-xs font-semibold text-stone-700 break-words hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{focusCopy.review}</button>}
  </div><div className="divide-y divide-stone-100">{dayMoments.map(moment=>{const mood=Object.hasOwn(c.moods,moment.mood)?MOODS[moment.mood]:undefined;return <button type="button" key={moment.id} data-testid={`timeline-moment-${moment.id}`} data-visual-moment-id={selectionOnly||moment.mealSelection?moment.id:undefined} onClick={()=>onSelectMoment(moment)} className="w-full text-start p-4 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 transition-colors cursor-pointer flex items-center gap-4 group"><div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-stone-100 shrink-0 border border-stone-200"><div data-testid={`timeline-image-fallback-${moment.id}`} aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-2xl bg-stone-100">🍽️</div>{moment.imageUrl&&<img src={moment.imageUrl} alt="" aria-hidden="true" referrerPolicy="no-referrer" onError={(event)=>{event.currentTarget.style.display='none';}} className="relative w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"/>}</div><div className="flex-1 min-w-0 space-y-1"><div className="flex items-center gap-2"><span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-900">{getMomentCategoryLabel(moment.category,language)}</span><span className="text-xs text-stone-500 flex items-center gap-1"><Clock className="w-3 h-3 text-stone-400"/>{moment.time?`${moment.time}${c.timeSuffix}`:unknownTimeByLanguage[language]}</span>{mood&&<span className="text-xs" role="img" aria-label={c.moods[moment.mood]}>{mood.emoji}</span>}</div><h4 className="font-display font-semibold text-sm sm:text-base text-stone-900 truncate group-hover:text-amber-600 transition-colors"><bdi>{moment.title}</bdi></h4><div className="flex items-center gap-3 text-xs text-stone-500"><span className="truncate flex items-center gap-1"><MapPin className="w-3 h-3 text-amber-600 shrink-0"/>{displayMealLocation(moment.location,language)}</span></div></div></button>})}</div></section>})}</div>
 </div>;
};
