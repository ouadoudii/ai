import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../src/i18n';
import { TodayHomeView } from '../../src/components/TodayHomeView';
import { FoodCalendarView } from '../../src/components/FoodCalendarView';
import { getLocalDateKey } from '../../src/utils/dateKey';
import type { FoodMoment } from '../../src/types';

const noop = () => undefined;
const meal = (id:string, date:string, title='Harira'):FoodMoment => ({
 id,date,title,category:'lunch',time:'12:00',location:'',imageUrl:'',tags:[],label:'Meal',rating:5,mood:'satisfied',createdAt:1,
});
const today=()=>getLocalDateKey();
const previous='2020-01-01';
const renderToday=(recorded:FoodMoment[],localized=recorded,language='en')=>{
 vi.stubGlobal('localStorage',{getItem:(key:string)=>key==='rhythm_ui_language_v2'?language:null});
 return renderToStaticMarkup(<LanguageProvider><TodayHomeView moments={localized} recordedMoments={recorded}
   checkIns={[]} onReviewToday={noop} onOpenAddModal={noop} onOpenSnack={noop} onOpenCheckInModal={noop}
   onSelectMoment={noop} onNavigateToCoach={noop} onNavigateToTypeAnalysis={noop} onNavigateToTimeline={noop}/></LanguageProvider>);
};
const renderJournal=(moments:FoodMoment[],initialReviewDate:string|null,selectionOnly=false)=>
 renderToStaticMarkup(<FoodCalendarView moments={moments} onSelectMoment={noop} onOpenAddModal={noop} initialReviewDate={initialReviewDate} selectionOnly={selectionOnly}/>);
afterEach(()=>vi.unstubAllGlobals());

describe('direct review of today’s saved meal day',()=>{
 it.each([['en','Review today’s recorded meals'],['ar','راجع وجبات اليوم المسجلة'],['de','Review today’s recorded meals'],['fr','Review today’s recorded meals']])('uses a genuine current date and native localized button (%s)',(locale,label)=>{
  const html=renderToday([meal('real',today()),meal('old',previous)],undefined,locale);
  expect(html).toMatch(/<button type="button" data-testid="today-review-meals"/);
  expect(html).toContain(label);
  expect(html).toContain('data-testid="today-open-journal"');
 });
 it('never derives an action from no entries, old days, seed data, or synthetic display titles',()=>{
  const blank=meal('blank',today(),' ');
  for(const moments of [[],[meal('old',previous)],[meal('moment-1',today())],[blank],[meal('invalid','not-a-date')]]){
   expect(renderToday(moments,moments.map(m=>({...m,title:'Localized visual fallback'})))).not.toContain('today-review-meals');
  }
 });
 it('shows only the requested current day, including a safe fallback when only invalid other dates exist',()=>{
  for(const other of [previous,'bad']){
   const html=renderJournal([meal('old',other),meal('today',today())],today());
   expect(html).toContain('timeline-day-focus-reset');
   expect(html).toContain('timeline-moment-today');
   expect(html).not.toContain('timeline-moment-old');
  }
 });
 it('opens a single valid day simply; missing dates and picker ignore the intent',()=>{
  const one=renderJournal([meal('today',today())],today());
  expect(one).toContain('timeline-moment-today');
  expect(one).not.toContain('timeline-day-focus-reset');
  expect(one).toMatch(/<h3 tabindex="-1"/);
  const rows=[meal('old',previous),meal('today',today())];
  for(const html of [renderJournal(rows,'2020-01-02'),renderJournal(rows,today(),true)]){
   expect(html).toContain('timeline-moment-old');
   expect(html).toContain('timeline-moment-today');
   expect(html).not.toContain('timeline-day-focus-reset');
  }
 });
});

describe('guest insights direct day intent',()=>{
 it('opens the actual guest report only for the separate guest intent, without changing regular journal',()=>{
  const rows=[meal('old',previous),meal('today',today())];
  const render=(date:string, selectionOnly:boolean)=>renderToStaticMarkup(<FoodCalendarView moments={rows} onSelectMoment={noop} onOpenAddModal={noop} initialGuestReviewDate={date} selectionOnly={selectionOnly}/>);
  expect(render(previous,true)).toContain('guest-review-meal-old');
  expect(render(previous,true)).not.toContain('guest-review-meal-today');
  expect(render('2020-01-02',true)).toContain('timeline-moment-today');
  expect(render(previous,false)).toContain('timeline-moment-today');
 });
});
