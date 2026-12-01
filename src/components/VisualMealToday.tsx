import React from 'react';
import { ArrowUpRight, BookOpen, ChartNoAxesCombined, MoonStar } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { DailyCheckIn, FoodMoment } from '../types';
import { dishPhotos } from '../utils/visualMealCatalog';
import { getGuestSleepEnergy } from '../utils/guestSleepEnergy';
import { useLocalNow } from '../utils/useLocalNow';
import { getLocalDateKey } from '../utils/dateKey';
import { MealDayCoverageCard } from './MealDayCoverageCard';
import { PinnedMealsShortcutCard } from './PinnedMealsShortcutCard';

const text = {
  ar: { dateLocale: 'ar-MA', heading: 'مساحة لوجباتك', intro: 'اختر صورة للطبق وسجّل وجبتك دون كتابة.', capture: 'سجّل وجبة بالصور', journal: 'يومياتي', recent: 'آخر وجباتك', empty: 'ابدأ بوجبة واحدة. ستجدها هنا بعد حفظها.', check: 'اطمئنان سريع', savedEnergy: 'تم تسجيل طاقتك لهذه الفترة. يمكنك مراجعتها.', insights: 'ملاحظات مفيدة', learning: 'تظهر الملاحظات هنا مع تسجيلاتك الفعلية.', observed: 'توجد ملاحظات مبنية على تسجيلات نومك وطاقتك.', checkHint: 'النوم، الطاقة، أو شعورك بعد وجبة (اختياري)', discoveries: 'اكتشف ملاحظات عن النوم والطاقة' },
  en: { dateLocale: 'en', heading: 'A place for your meals', intro: 'Choose a dish picture and log a meal without typing.', capture: 'Log a meal by picture', journal: 'My journal', recent: 'Recent meals', empty: 'Start with one meal. It will appear here after you save it.', check: 'Quick check-in', savedEnergy: 'Energy recorded for this part of the day. You can review it.', insights: 'Helpful insights', learning: 'Insights appear as you make real check-ins.', observed: 'Observations are based on your recorded sleep and energy.', checkHint: 'Sleep, energy, or how a meal felt (optional)', discoveries: 'See your sleep and energy observations' },
};

type Props = {
  moments: FoodMoment[];
  checkIns: DailyCheckIn[];
  onRepeatMeal: (moment: FoodMoment) => void;
  onCapture: () => void;
  onJournal: () => void;
  onCheckIn: () => void;
  onDiscoveries: () => void;
  onSelectMoment: (moment: FoodMoment) => void;
};

export const VisualMealToday: React.FC<Props> = ({ moments, checkIns, onRepeatMeal, onCapture, onJournal, onCheckIn, onDiscoveries, onSelectMoment }) => {
  const { language } = useLanguage();
  const copy = text[language === 'ar' ? 'ar' : 'en'];
  const now = useLocalNow();
  const today = new Intl.DateTimeFormat(copy.dateLocale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const realMeals = moments.filter(moment => !/^moment-\d{1,2}$/.test(moment.id));
  const recent = [...realMeals].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const evidence = getGuestSleepEnergy(checkIns.filter(row => !/^checkin-\d{1,2}$/.test(row.id)), now);
  const insightsHeading = React.useId();
  return (
    <div className="mx-auto max-w-4xl px-4 pb-10 sm:px-8">
      <div data-testid="today-primary-areas" className="grid min-w-0 gap-3 md:grid-cols-2 md:gap-4">
        <section className="min-w-0 overflow-hidden md:row-span-2 rounded-[32px] bg-[#344F40] p-4 text-white shadow-xl sm:p-8">
          <p className="text-sm font-semibold text-[#EBE9CD]">{today}</p>
          <h1 className="mt-3 text-3xl font-black sm:text-5xl">{copy.heading}</h1>
          <p className="my-4 text-sm leading-relaxed text-[#F9F8F2] sm:text-base">{copy.intro}</p>
          <button type="button" onClick={onCapture} data-testid="today-visual-meal"
            className="group w-full overflow-hidden rounded-2xl bg-[#FFFCF5] text-start font-bold text-[#273C31] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <div className="grid grid-cols-2 gap-1 bg-[#344F40]">
              {dishPhotos.slice(0, 2).map(dish => <img key={dish.id} src={dish.imageUrl} alt="" width={384} height={384} className="aspect-[3/2] w-full object-cover sm:aspect-[7/4]" />)}
            </div>
            <span className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:text-xl">{copy.capture}<ArrowUpRight aria-hidden="true" className="h-5 w-5 rtl:-scale-x-100" /></span>
          </button>
        </section>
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
      <PinnedMealsShortcutCard moments={realMeals} onRepeatMeal={onRepeatMeal} />
      <MealDayCoverageCard moments={realMeals} referenceDate={getLocalDateKey(now)} />
      <section className="mt-5 rounded-[26px] border border-[#E5DAC6] bg-[#FFFDF8] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-[#273C31]">{copy.recent}</h2>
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
