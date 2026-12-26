import React from 'react';
import type { JourneyNamespace } from '../utils/journeyNamespace';
import { ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesCombined, Coffee, Moon, MoonStar, Sun, Utensils } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { DailyCheckIn, FoodMoment, MomentCategory } from '../types';
import { dishPhotos } from '../utils/visualMealCatalog';
import { getGuestSleepEnergy } from '../utils/guestSleepEnergy';
import { useLocalNow } from '../utils/useLocalNow';
import { getLocalDateKey } from '../utils/dateKey';
import { getGuestDayReviews, getGuestTodayReview } from '../utils/guestDayReview';
import { getGuestDayJourney, type JourneyCheckInTarget, type JourneyMode } from '../utils/guestDayJourney';
import { getMomentCategoryLabel } from '../utils/momentCardCopy';
import type { VisualCheckInSession } from '../utils/visualCheckIn';
import type { JourneyObservationMoment } from '../utils/journeyObservation';
import { GuestDayJourney } from './GuestDayJourney';
import type { AccountJourneyFocus } from '../utils/accountJourneyFocus';
import { MealDayCoverageCard } from './MealDayCoverageCard';
import { PinnedMealsShortcutCard } from './PinnedMealsShortcutCard';
import { LoggingStreakCard } from './LoggingStreakCard';
import { MealFrequencyInsightCard } from './MealFrequencyInsightCard';
import { DailyHeartNote } from './DailyHeartNote';
import { getLatestRepeatMeal } from '../utils/latestRepeatMeal';

const text = {
  ar: { dateLocale: 'ar-MA', heading: 'مساحة لوجباتك', intro: 'اختر صورة للطبق وسجّل وجبتك دون كتابة.', capture: 'سجّل وجبة بالصور', journal: 'يومياتي', recent: 'آخر وجباتك', empty: 'ابدأ بوجبة واحدة. ستجدها هنا بعد حفظها.', check: 'اطمئنان سريع', savedEnergy: 'تم تسجيل طاقتك لهذه الفترة. يمكنك مراجعتها.', insights: 'ملاحظات مفيدة', learning: 'تظهر الملاحظات هنا مع تسجيلاتك الفعلية.', observed: 'توجد ملاحظات مبنية على تسجيلات نومك وطاقتك.', checkHint: 'النوم، الطاقة، أو شعورك بعد وجبة (اختياري)', discoveries: 'اكتشف ملاحظات عن النوم والطاقة', meals: 'وجبات اليوم', recorded: 'تم التسجيل', unrecorded: 'لا تسجيل بعد', review: 'راجع تسجيلات اليوم' },
  en: { dateLocale: 'en', heading: 'A place for your meals', intro: 'Choose a dish picture and log a meal without typing.', capture: 'Log a meal by picture', journal: 'My journal', recent: 'Recent meals', empty: 'Start with one meal. It will appear here after you save it.', check: 'Quick check-in', savedEnergy: 'Energy recorded for this part of the day. You can review it.', insights: 'Helpful insights', learning: 'Insights appear as you make real check-ins.', observed: 'Observations are based on your recorded sleep and energy.', checkHint: 'Sleep, energy, or how a meal felt (optional)', discoveries: 'See your sleep and energy observations', meals: 'Today’s meals', recorded: 'Recorded', unrecorded: 'Not recorded', review: 'Review today’s entries' },
};

type Props = {
  moments: FoodMoment[];
  recordedMoments?: FoodMoment[];
  checkIns: DailyCheckIn[];
  journeyMode: JourneyMode;
  namespace?: JourneyNamespace;
  accountControls?: React.ReactNode;
  accountPlan?: React.ReactNode;
  accountExtras?: React.ReactNode;
  accountNow?: Date;
  isCurrentJourneyMode: (mode: JourneyMode) => boolean;
  onJourneyMode: (mode: JourneyMode, renderedMode: JourneyMode) => void;
  onRepeatMeal: (moment: FoodMoment) => void;
  onCapture: (category?: MomentCategory) => void;
  onJournal: () => void;
  onJourneyJournal?: () => void;
  onAccountJourneyFocus?: (focus:AccountJourneyFocus)=>Promise<boolean>;
  onReviewToday: (date: string) => boolean;
  onCheckIn: () => void;
  onJourneyCheckIn: (target: JourneyCheckInTarget, session: VisualCheckInSession) => void;
  onJourneyObservation: (target: JourneyObservationMoment, session: VisualCheckInSession) => void;
  onDiscoveries: () => void;
  onSelectMoment: (moment: FoodMoment) => void;
};

export const VisualMealToday: React.FC<Props> = ({ moments, recordedMoments = moments, checkIns, journeyMode, namespace = 'guest', accountControls, accountPlan, accountExtras, accountNow, isCurrentJourneyMode, onJourneyMode, onRepeatMeal, onCapture, onJournal, onJourneyJournal = onJournal, onAccountJourneyFocus, onReviewToday, onCheckIn, onJourneyCheckIn, onJourneyObservation, onDiscoveries, onSelectMoment }: Props) => {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const copy = text[locale];
  // Tick on minute/focus boundaries, but read the actual time on data
  // renders: just-saved evidence may be newer than the previous tick.
  useLocalNow(!accountNow);
  const [, refreshJourney] = React.useReducer((n: number) => n + 1, 0);
  const now = accountNow ?? new Date();
  const today = new Intl.DateTimeFormat(copy.dateLocale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const journey = getGuestDayJourney(recordedMoments, checkIns, now, journeyMode, namespace);
  const recorded = journey.recordedCategories;
  const todayReview = getGuestTodayReview(recordedMoments, checkIns, now, namespace);
  const mealTiles = [
    { category: 'breakfast', Icon: Coffee },
    { category: 'lunch', Icon: Sun },
    { category: 'dinner', Icon: Moon },
    { category: 'snack', Icon: Utensils },
  ] as const;
  const shownTiles = mealTiles.filter(({ category }) => category !== 'snack' || recorded.has(category));
  const actualMealIds=namespace==='account'?new Set(getGuestDayReviews(recordedMoments,checkIns,now,namespace).flatMap(day=>day.meals.map(meal=>meal.id))):null;
  const realMeals = moments.filter(moment => !/^moment-\d{1,2}$/.test(moment.id) && (!actualMealIds||actualMealIds.has(moment.id)));
  const latestRepeatMeal = namespace==='account' ? getLatestRepeatMeal(realMeals) : undefined;
  const recent = [...realMeals].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const evidence = getGuestSleepEnergy(checkIns.filter(row => !/^checkin-\d{1,2}$/.test(row.id)), now, namespace);
  const insightsHeading = React.useId();
  return (
    <div data-testid={namespace==='account'?'account-day-hub':'guest-day-hub'} className="mx-auto max-w-[32rem] px-3 pb-10 sm:px-4">
      <div data-testid="today-primary-areas" className="grid min-w-0 gap-3">
        <section className="min-w-0 rounded-[24px] border border-[#E5DAC6] bg-[#FFFCF7] p-4 text-[#1E2433] shadow-[0_8px_30px_rgba(51,40,27,.07)] sm:p-5">
          <p className="text-xs font-bold text-[#87550F]">{today}</p>
          <h1 data-testid={namespace==='account'?'account-today-heading':'guest-today-heading'} tabIndex={-1} className="mt-1 text-2xl font-black leading-tight sm:text-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F]">{namespace==='account' ? (locale==='ar'?'يومك بالصور':'Your day, in pictures') : copy.heading}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5E5A52]">{namespace==='account' ? (locale==='ar'?'لحظات اختيارية وصور وذكريات يومية. سجّل ما يناسبك.':'Optional moments, photos and everyday memories. Record what works for you.') : copy.intro}</p>
          {namespace==='account' ? accountControls : <button type="button" onClick={() => onCapture()} data-testid="today-visual-meal"
            className="mt-4 flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[#1E2433] p-2 text-start text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F]">
            <div className="flex shrink-0 overflow-hidden rounded-xl">
              {dishPhotos.slice(0, 2).map(dish => <img key={dish.id} src={dish.imageUrl} alt="" width={384} height={384} className="h-12 w-10 object-cover sm:w-14" />)}
            </div>
            <span className="min-w-0 flex-1">{copy.capture}</span><ArrowUpRight aria-hidden="true" className="h-5 w-5 shrink-0 rtl:-scale-x-100" />
          </button>}
          {(namespace==='guest'||journeyMode==='express')&&<><h2 className="mt-5 mb-2 text-sm font-black">{copy.meals}</h2>
          <div className="grid grid-cols-3 gap-2">
            {shownTiles.map(({ category, Icon }) => {
              const logged = recorded.has(category);
              return <button key={category} type="button" data-testid={`guest-meal-${category}`} data-recorded={String(logged)}
                onClick={() => onCapture(category)}
                className={`flex min-h-20 min-w-0 flex-col items-start gap-1 rounded-xl border px-1.5 py-2 text-start sm:px-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F] ${logged ? 'border-[#D8BA7D] bg-[#FAEFD8]' : 'border-[#E5DAC6] bg-white'}`}>
                <Icon size={17} aria-hidden="true" className="shrink-0 text-[#87550F]" />
                <span className="w-full break-words text-[11px] font-bold sm:text-xs">{getMomentCategoryLabel(category, locale)}</span>
                <span className="w-full break-words text-[11px] leading-tight text-[#5E5A52]">{logged ? copy.recorded : copy.unrecorded}</span>
              </button>;
            })}
          </div></>}
          {todayReview && <button type="button" data-testid={namespace==='account'?'account-today-report':'guest-today-review'} onClick={() => {
            // Validate again against the actual local clock and raw evidence;
            // the minute tick may not have fired yet after midnight.
            const fresh = getGuestTodayReview(recordedMoments, checkIns, new Date(), namespace);
            if (!fresh || fresh.date !== todayReview.date || !onReviewToday(todayReview.date)) refreshJourney();
          }} className="mt-3 flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-[#D8BA7D] bg-[#FAEFD8] px-3 py-2 text-start text-sm font-bold text-[#1E2433] hover:bg-[#F6E5C3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F]">
            <CalendarDays aria-hidden="true" size={18} className="shrink-0 text-[#87550F]" /><span className="min-w-0 break-words">{copy.review}</span>
          </button>}
        </section>
        <GuestDayJourney namespace={namespace} moments={recordedMoments} checkIns={checkIns} locale={locale} journey={journey} isCurrentMode={isCurrentJourneyMode} onModeChange={onJourneyMode} onRefresh={refreshJourney} onCapture={onCapture} onCheckIn={onCheckIn} onJourneyCheckIn={onJourneyCheckIn} onJourneyObservation={onJourneyObservation} onJournal={onJourneyJournal} accountTodayReview={namespace==='account'?todayReview:undefined} onAccountFocus={onAccountJourneyFocus} />
        <button type="button" data-testid="today-visual-check-in" onClick={onCheckIn}
          data-energy-state={evidence.energyAction}
          className="flex min-h-16 w-full items-center gap-3 rounded-[24px] border border-[#D9E2D3] bg-[#E9F0E3] p-4 text-start text-[#273C31] hover:bg-[#DFE9D8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#344F40]">
          <MoonStar aria-hidden="true" size={21} className="shrink-0" />
          <span><strong className="block">{copy.check}</strong><span className="block text-sm">{evidence.energyAction === 'recorded' ? copy.savedEnergy : copy.checkHint}</span></span>
        </button>
        <section aria-labelledby={insightsHeading} className="min-w-0 rounded-[24px] border border-[#D9E2D3] bg-[#FFFDF8] p-4">
          <h2 id={insightsHeading} className="text-base font-black text-[#273C31]">{copy.insights}</h2>
          <p className="mt-1 text-sm text-stone-600">{evidence.pairedDays < 2 ? copy.learning : copy.observed}</p>
          <button type="button" data-testid="today-visual-discoveries" onClick={onDiscoveries}
            className="mt-2 flex min-h-12 w-full items-center gap-2 rounded-[18px] border border-[#D9E2D3] bg-[#FFFDF8] px-4 py-2 text-start text-sm font-bold text-[#344F40] hover:bg-[#DFE9D8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#344F40]">
            <ChartNoAxesCombined aria-hidden="true" size={20} className="shrink-0" />{copy.discoveries}
          </button>
        </section>
      </div>
      {accountPlan && <div className="mt-4">{accountPlan}</div>}
      {accountExtras}
      {namespace==='account'?<>
        <DailyHeartNote dateKey={getLocalDateKey(now)}/>
        <div data-testid="today-insights-grid" className="grid min-w-0 grid-cols-1 gap-3">
          <LoggingStreakCard moments={realMeals}/>
          <MealFrequencyInsightCard moments={realMeals}/>
          <MealDayCoverageCard moments={realMeals} referenceDate={getLocalDateKey(now)} />
          <PinnedMealsShortcutCard moments={realMeals} onRepeatMeal={onRepeatMeal} />
        </div>
      </>:<>
        <PinnedMealsShortcutCard moments={realMeals} onRepeatMeal={onRepeatMeal} />
        <MealDayCoverageCard moments={realMeals} referenceDate={getLocalDateKey(now)} />
      </>}
      <section className="mt-5 rounded-[26px] border border-[#E5DAC6] bg-[#FFFDF8] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-[#273C31]">{copy.recent}</h2>
          {latestRepeatMeal&&<button type="button" data-testid="repeat-latest-meal" onClick={()=>onRepeatMeal(latestRepeatMeal)} className="min-h-11 max-w-full truncate rounded-full bg-[#E9F0E3] px-3 text-start text-sm font-bold text-[#344F40] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{locale==='ar'?'كرر آخر وجبة':'Repeat latest'} · <bdi>{latestRepeatMeal.title}</bdi></button>}
          <button type="button" onClick={onJournal} data-testid="today-visual-journal" className="flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-bold text-[#344F40] hover:bg-[#E6EFE0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#344F40]"><BookOpen aria-hidden="true" size={17} />{copy.journal}</button>
        </div>
        {recent.length === 0 ? <p className="mt-2 text-sm text-stone-600">{copy.empty}</p> : (
          <ul className="mt-1 space-y-2">
            {recent.map(moment => (
              <li key={moment.id}>
                <button type="button" data-visual-moment-id={moment.id} onClick={() => onSelectMoment(moment)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-stone-200 bg-white p-2 text-start font-semibold text-stone-800 hover:bg-stone-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#344F40]">
                  {moment.imageUrl && <img src={moment.imageUrl} alt="" referrerPolicy="no-referrer" className="h-12 w-14 rounded-lg object-cover" />}
                  <bdi>{moment.title}</bdi>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
