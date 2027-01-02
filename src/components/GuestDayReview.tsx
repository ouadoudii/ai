import React from 'react';
import { CalendarDays, ChevronRight, ImageOff } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { FoodMoment } from '../types';
import type { GuestDayReview as RecordedDay } from '../utils/guestDayReview';
import { guestReviewCategory, guestReviewImage, guestReviewTime } from '../utils/guestDayReview';
import { getMomentCategoryLabel } from '../utils/momentCardCopy';
import { journeyObservationLabels, journeyAnswerLabels } from '../utils/journeyObservationCopy';
import { visualMealTitle, mealHungerLabels, mealHungerBeforeLabel } from '../utils/visualMealCatalog';
import { isLevelChoice } from '../utils/visualObservation';

const labels = {
  en: { recent: 'Recent recorded days', title: 'Day review', intro: 'Look back at what you recorded on one day.', date: 'Recorded day', open: 'Review day', back: 'Back to journal', backToday: 'Back to Today', backHistory: 'Back to history', choose: 'Choose a recorded day', meals: 'Recorded meals', facts: 'Recorded sleep & energy', unknownCategory: 'Category unknown', unknownTime: 'Time unknown', noMeals: 'No recorded meals for this day.', noFacts: 'No explicit sleep or energy entries for this day.', sleep: 'Sleep duration', hours: 'hours', wake: 'Feeling on waking', midday: 'Midday energy', evening: 'Evening energy', refreshed: 'Refreshed', normal: 'Normal', tired: 'Tired', exhausted: 'Exhausted' },
  ar: { recent: 'الأيام المسجّلة الأخيرة', title: 'مراجعة اليوم', intro: 'راجع ما سجّلته في يوم واحد.', date: 'اليوم المسجّل', open: 'راجع اليوم', back: 'العودة إلى اليوميات', backToday: 'العودة إلى اليوم', backHistory: 'العودة إلى السجل', choose: 'اختر يوماً مسجّلاً', meals: 'الوجبات المسجّلة', facts: 'النوم والطاقة المسجّلان', unknownCategory: 'الفئة غير معروفة', unknownTime: 'الوقت غير معروف', noMeals: 'لا توجد وجبات مسجّلة لهذا اليوم.', noFacts: 'لا توجد تدوينات صريحة للنوم أو الطاقة لهذا اليوم.', sleep: 'مدة النوم', hours: 'ساعات', wake: 'الشعور عند الاستيقاظ', midday: 'طاقة منتصف اليوم', evening: 'طاقة المساء', refreshed: 'منتعش', normal: 'عادي', tired: 'متعب', exhausted: 'مرهق' },
} as const;
const focusStyle = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2433]';
const formatDate = (date: string, language: 'ar' | 'en') => new Intl.DateTimeFormat(language === 'ar' ? 'ar' : 'en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));

function ReviewPhoto({ meal }: { meal: FoodMoment }) {
  const src = guestReviewImage(meal);
  const [failed, setFailed] = React.useState<string>();
  return <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E5DCCF] bg-[#FAF7F2] sm:h-20 sm:w-20" aria-hidden="true">
    <div className="absolute inset-0 grid place-items-center text-stone-500" data-testid={`guest-review-image-fallback-${meal.id}`}><ImageOff className="h-5 w-5" /></div>
    {src && failed !== src && <img src={src} alt="" onError={() => setFailed(src)} className="relative h-full w-full object-cover" />}
  </div>;
}

function recordedFacts(day: RecordedDay, locale: 'ar' | 'en'): string[][] {
  const c = labels[locale];
  const formatNumber = (number: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(number);
  return [
    day.duration === undefined ? null : [c.sleep, `${formatNumber(day.duration)} ${c.hours}`],
    day.wake === undefined ? null : [c.wake, c[day.wake]],
    day.midday === undefined ? null : [c.midday, `${formatNumber(day.midday)} / ${formatNumber(5)}`],
    day.evening === undefined ? null : [c.evening, `${formatNumber(day.evening)} / ${formatNumber(5)}`],
  ].filter((fact): fact is string[] => fact !== null);
}

export function GuestReviewCards({ days, onReview, cardRef, selectedDate }: { days: RecordedDay[]; onReview: (date: string) => void; cardRef: (date: string, button: HTMLButtonElement | null) => void; selectedDate?: string|null }) {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const c = labels[locale];
  if (!days.length) return null;
  return <section data-testid="guest-history-cards" className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E5DCCF] bg-[#FAF7F2] p-3 text-[#1E2433] sm:p-5">
    <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-bold"><CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-800" />{c.recent}</h3>
    <ul className="grid min-w-0 gap-2">
      {days.slice(0, 5).map(day => <li key={day.date} className="min-w-0">
        <button type="button" ref={button => { cardRef(day.date, button); }} data-testid={`guest-history-card-${day.date}`} onClick={() => onReview(day.date)} aria-current={selectedDate===day.date?'date':undefined} className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-2xl border ${selectedDate===day.date?'border-amber-700 bg-amber-50 ring-1 ring-amber-700':'border-[#E5DCCF] bg-white'} p-3 text-start hover:bg-amber-50 sm:p-4 ${focusStyle}`}>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-display font-bold text-amber-800">{formatDate(day.date, locale)}</span>
            <span className="mt-1 block text-sm font-semibold">{c.meals}: <bdi>{new Intl.NumberFormat(locale).format(day.meals.length)}</bdi></span>
            {[...recordedFacts(day, locale), ...(day.journey ?? []).map(row => [journeyObservationLabels[locale][row.moment], journeyAnswerLabels[locale][row.answer]])].map(([label, value]) => <span key={label} className="mt-1 block break-words text-xs text-stone-700">{label}: <bdi>{value}</bdi></span>)}
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 rtl:rotate-180" />
        </button>
      </li>)}
    </ul>
  </section>;
}

export function GuestReviewPicker({ days, initialChoice, onReview, triggerRef, selectRef, explicitChoice=false, accountChoice }: { days: RecordedDay[]; initialChoice: string|null; onReview: (date: string) => void; triggerRef: React.Ref<HTMLButtonElement>; selectRef?: React.Ref<HTMLSelectElement>; explicitChoice?:boolean; accountChoice?:{value:string; onChange:(date:string)=>void} }) {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const c = labels[locale];
  const [uncontrolledChoice, setChoice] = React.useState(initialChoice ?? '');
  const choice=accountChoice?.value??uncontrolledChoice;
  const validChoice=days.some(day=>day.date===choice);
  if(!accountChoice&&explicitChoice&&choice&&!validChoice)setChoice('');
  const date = validChoice ? choice : explicitChoice ? '' : days[0]?.date;
  if (!days.length || (!date&&!explicitChoice)) return null;
  return <section data-testid="guest-review-picker" className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E5DCCF] bg-[#FAF7F2] p-4 text-[#1E2433] sm:p-5">
    <h3 className="flex items-center gap-2 font-display text-lg font-bold"><CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-800" />{c.title}</h3>
    <p className="mt-1 text-sm text-stone-700">{c.intro}</p>
    <div className="mt-3 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end">
      <label className="min-w-0 flex-1 text-sm font-semibold"><span className="block pb-1">{c.date}</span><select ref={selectRef} data-testid="guest-review-date" value={date} onChange={event => accountChoice?accountChoice.onChange(event.target.value):setChoice(event.target.value)} className={`block min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm ${focusStyle}`}>{explicitChoice&&<option value="" disabled>{c.choose}</option>}{days.map(day => <option key={day.date} value={day.date}>{formatDate(day.date, locale)}</option>)}</select></label>
      <button ref={triggerRef} type="button" data-testid="guest-review-open" disabled={!date} onClick={() => {if(date)onReview(date)}} className={`min-h-11 rounded-xl bg-[#1E2433] px-4 py-2 text-sm font-bold text-white ${focusStyle}`}>{c.open}</button>
    </div>
  </section>;
}

export function GuestDayReview({ day, onBack, account = false, backToToday = false, backToHistory = false, headingRef, onSelectMeal }: { day: RecordedDay; account?: boolean; onBack: () => void; backToToday?: boolean; backToHistory?:boolean; headingRef: React.Ref<HTMLHeadingElement>; onSelectMeal: (meal: FoodMoment) => void }) {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const c = labels[locale];
  const facts = recordedFacts(day, locale);
  return <section data-testid={account?'account-day-report':'guest-day-review'} data-history-date={backToHistory?day.date:undefined} dir={locale === 'ar' ? 'rtl' : 'ltr'} className={`mx-auto w-full ${backToHistory?'min-w-0 xl:max-w-none':'max-w-2xl'} space-y-4 rounded-3xl border border-[#E5DCCF] bg-[#FAF7F2] p-3 text-[#1E2433] sm:p-5`}>
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0"><p className="text-sm font-semibold text-amber-800">{c.title}</p><h2 ref={headingRef} tabIndex={-1} data-testid="guest-review-heading" className={`mt-1 break-words font-display text-xl font-bold ${focusStyle}`}>{formatDate(day.date, locale)}</h2></div>
      <button data-testid="guest-review-back" type="button" onClick={onBack} className={`min-h-11 max-w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold ${focusStyle}`}>{backToHistory ? c.backHistory : backToToday ? c.backToday : c.back}</button>
    </header>
    <section aria-label={c.meals} className="rounded-2xl border border-[#E5DCCF] bg-white p-3 sm:p-4">
      <h3 className="mb-2 font-display text-base font-bold">{c.meals}</h3>
      {day.meals.length === 0 ? <p className="text-sm text-stone-700">{c.noMeals}</p> : <ul className="divide-y divide-stone-200">
        {day.meals.map(meal => { const category = guestReviewCategory(meal.category); const time = guestReviewTime(meal.time); return <li key={meal.id}>
          <button data-testid={`guest-review-meal-${meal.id}`} type="button" onClick={() => onSelectMeal(meal)} className={`flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg py-2 text-start ${focusStyle}`}>
            <ReviewPhoto meal={meal} /><div className="min-w-0 flex-1"><p className="break-words font-semibold"><bdi>{visualMealTitle(meal, locale)}</bdi></p><p className="mt-1 flex flex-wrap gap-x-2 text-xs text-stone-700"><span>{category ? getMomentCategoryLabel(category, locale) : c.unknownCategory}</span><span>{time ? <bdi>{time}</bdi> : c.unknownTime}</span></p>{meal.mealSelection && isLevelChoice(meal.hungerLevel) && <p data-testid="guest-review-meal-hunger" className="mt-1 break-words text-xs text-stone-700">{mealHungerBeforeLabel[locale]}: {mealHungerLabels[locale][meal.hungerLevel - 1]}</p>}</div><ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 rtl:rotate-180" />
          </button>
        </li>; })}
      </ul>}
    </section>
    {Boolean(day.journey?.length) && <section data-testid="guest-review-journey" className="rounded-2xl border border-[#E5DCCF] bg-white p-3 sm:p-4"><h3 className="mb-2 font-bold">{locale === 'ar' ? 'لحظات اليوم المسجّلة' : 'Recorded day moments'}</h3><dl className="grid gap-2 sm:grid-cols-2">{day.journey?.map(row=><div key={row.moment} data-testid={`guest-review-journey-${row.moment}`} className="rounded-xl border border-[#E5DCCF] bg-[#FAF7F2] p-3"><dt className="text-sm text-stone-700">{journeyObservationLabels[locale][row.moment]}</dt><dd className="mt-1 font-semibold">{journeyAnswerLabels[locale][row.answer]}</dd></div>)}</dl></section>}
    <section aria-label={c.facts} className="rounded-2xl border border-[#E5DCCF] bg-white p-3 sm:p-4"><h3 className="mb-2 font-display text-base font-bold">{c.facts}</h3>{facts.length ? <dl className="grid gap-2 sm:grid-cols-2">{facts.map(([label, value]) => <div key={label} className="rounded-xl border border-[#E5DCCF] bg-[#FAF7F2] p-3"><dt className="text-sm text-stone-700">{label}</dt><dd className="mt-1 font-semibold"><bdi>{value}</bdi></dd></div>)}</dl> : <p className="text-sm text-stone-700">{c.noFacts}</p>}</section>
  </section>;
}
