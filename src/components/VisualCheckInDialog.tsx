import React from 'react';
import type { JourneyNamespace } from '../utils/journeyNamespace';
import { BatteryMedium, MoonStar, Utensils, X } from 'lucide-react';
import type { DailyCheckIn, FoodMoment, MealFullness } from '../types';
import { useLanguage } from '../i18n';
import { isPicturedGuestMeal, visualMealFullnessChoices, type VisualCheckInDelta, type VisualCheckInSession } from '../utils/visualCheckIn';
import { isLevelChoice, readVisualObservation, wakeFeelings, type WakeFeeling } from '../utils/visualObservation';
import type { JourneyCheckInTarget } from '../utils/guestDayJourney';
import { mealFullnessLabels, mealHungerLabels, mealHungerQuestion, mealHungerPreserved } from '../utils/visualMealCatalog';
import { hasMalformedVisualMealHunger } from '../utils/momentTags';

const labels = {
  ar: {
    title: 'اطمئنان سريع', sleepTitle: 'تسجيل النوم', energyTitle: 'تسجيل الطاقة', intro: 'اختر ما تعرفه فقط. يمكنك ترك أي سؤال بلا إجابة.',
    sleep: 'نوم الليلة الماضية', duration: 'كم ساعة نمت؟ (اختياري)', exact: 'اختر المدة فقط إذا كنت تعرفها.',
    wake: 'كيف شعرت عند الاستيقاظ؟ (اختياري)',
    wakeChoices: { refreshed: 'منتعش', normal: 'عادي', tired: 'متعب', exhausted: 'مرهق' },
    midday: 'كيف طاقتك الآن في منتصف اليوم؟', evening: 'كيف طاقتك الآن هذا المساء؟',
    previous: 'طاقتك المسجّلة في منتصف اليوم:', energyLater: 'يمكنك تسجيل الطاقة ابتداءً من منتصف اليوم.',
    meal: 'عن إحدى وجبات اليوم (اختياري)', chooseMeal: 'اختر وجبة واحدة من الصور التي حفظتها اليوم.',
    noMeals: 'يمكنك الإجابة بعد حفظ وجبة بصورة اليوم.',
    energy: ['منخفضة جداً', 'منخفضة', 'متوسطة', 'مرتفعة', 'مرتفعة جداً'],
    hunger: mealHungerQuestion.ar, hungerChoices: mealHungerLabels.ar,
    fullness: 'كيف كان شعورك بالشبع بعدها؟', skip: 'بدون إجابة', undo: 'تراجع عن التغيير', remove: 'احذف إجابتي',
    inherited: 'إجابة سابقة محفوظة', save: 'احفظ الإجابات', cancel: 'إلغاء', close: 'إغلاق',
    expired: 'تغيّر الوقت أو اليوم. أغلق هذه النافذة وافتح تسجيل اليوم من جديد.',
    changed: 'تعذّر العثور على الوجبة أو حفظ هذه الإجابة. أغلق النافذة وحاول مرة أخرى.',
    partial: 'حُفظت بعض الإجابات فقط على هذا الجهاز. يمكنك إعادة محاولة حفظ الإجابات نفسها أو الإغلاق ومراجعة السجل.',
    unknown: 'تعذّر التأكد مما حُفظ على هذا الجهاز. أغلق النافذة وأعد تحميل الصفحة وراجع السجل قبل المحاولة من جديد.',
    empty: 'لم تتم إضافة إجابات جديدة.', storage: 'لم تُحفظ الإجابات على هذا الجهاز. حاول مرة أخرى.',
  },
  en: {
    title: 'Quick check-in', sleepTitle: 'Sleep check-in', energyTitle: 'Energy check-in', intro: 'Choose what you know. Any question can stay unanswered.',
    sleep: 'Last night’s sleep', duration: 'How long did you sleep? (optional)', exact: 'Choose a duration only if you know it.',
    wake: 'How did you feel when you woke up? (optional)',
    wakeChoices: { refreshed: 'Refreshed', normal: 'As usual', tired: 'Tired', exhausted: 'Exhausted' },
    midday: 'How is your energy this afternoon?', evening: 'How is your energy this evening?',
    previous: 'Your recorded afternoon energy:', energyLater: 'You can record your energy from midday.',
    meal: 'About one of today’s meals (optional)', chooseMeal: 'Choose one of the pictured meals you saved today.',
    noMeals: 'Save a pictured meal today to add meal answers.',
    energy: ['Very low', 'Low', 'Medium', 'High', 'Very high'],
    hunger: mealHungerQuestion.en, hungerChoices: mealHungerLabels.en,
    fullness: 'How full did you feel afterward?', skip: 'No answer', undo: 'Undo change', remove: 'Remove my answer',
    inherited: 'Earlier recorded answer', save: 'Save answers', cancel: 'Cancel', close: 'Close',
    expired: 'The time or date changed. Close this and open today’s check-in again.',
    changed: 'This answer or meal is no longer available. Close the check-in and try again.',
    partial: 'Only some answers were saved on this device. Retry the same answers, or close and review your journal.',
    unknown: 'We could not confirm which answers were saved on this device. Close, reload and review your journal before trying again.',
    empty: 'No new answers were added.', storage: 'Your answers were not saved on this device. Please try again.',
  },
} as const;

type Choice<T> = { value: T; name: string };
type AnswerProps<T extends string | number> = {
  caption: string; choices: ReadonlyArray<Choice<T>>; previous?: T; own?: boolean; value?: T | null;
  onChange: (value?: T | null) => void; copy: (typeof labels)[keyof typeof labels]; dropdown?: boolean;
};
const choiceClass = 'min-h-11 rounded-xl border border-stone-300 bg-white px-3 py-2 text-start text-sm font-semibold text-[#344539] aria-pressed:border-[#526B48] aria-pressed:bg-[#E6EFE0] aria-pressed:text-[#273C31] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]';

function Answer<T extends string | number>({ caption, choices, previous, own, value, onChange, copy, dropdown }: AnswerProps<T>) {
  const selected = value === undefined ? previous : value ?? undefined;
  const select = (next: T) => onChange(next === previous ? undefined : next);
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold text-[#344539]">{caption}</legend>
      {dropdown
        ? <select aria-label={caption} value={selected ?? ''} className={choiceClass}
            onChange={event => {
              const next = choices.find(item => String(item.value) === event.target.value);
              if (next) select(next.value);
              else if (own && previous !== undefined) onChange(null);
              else onChange(undefined);
            }}>
            <option value="">{copy.skip}</option>
            {choices.map(option => <option key={option.value} value={option.value}>{option.name}</option>)}
          </select>
        : <div className="flex flex-wrap gap-2">
            {choices.map(option => <button type="button" key={option.value} className={choiceClass}
              aria-pressed={option.value === selected} onClick={() => select(option.value)}>{option.name}</button>)}
          </div>}
      {previous !== undefined && !own && value === undefined && <p className="text-xs text-stone-600">{copy.inherited}</p>}
      <div className="flex flex-wrap gap-2">
        {value !== undefined && <button type="button" className={choiceClass} onClick={() => onChange(undefined)}>{copy.undo}</button>}
        {own && previous !== undefined && value !== null && <button type="button" className={choiceClass} onClick={() => onChange(null)}>{copy.remove}</button>}
      </div>
    </fieldset>
  );
}

type SaveError = 'expired' | 'changed' | 'empty' | 'storage' | 'conflict' | 'partial' | 'unknown';
type Props = {
  session: VisualCheckInSession;
  namespace?: JourneyNamespace;
  initialConflict?: boolean;
  energyOnly?: boolean;
  journeyTarget?: JourneyCheckInTarget;
  checkIns: DailyCheckIn[];
  moments: FoodMoment[];
  onCancel: () => void;
  onSave: (delta: VisualCheckInDelta) => true | SaveError | Promise<true | SaveError>;
};

export const VisualCheckInDialog: React.FC<Props> = ({ session, namespace = 'guest', initialConflict=false, energyOnly = false, journeyTarget, checkIns, moments, onCancel, onSave }: Props) => {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const copy = labels[locale];
  const sleepOnly = journeyTarget === 'sleep';
  const showEnergyOnly = energyOnly || journeyTarget === 'midday' || journeyTarget === 'evening';
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 });
  const hourLabel = (hours: number) => `${format.format(hours)} ${locale === 'ar' ? 'ساعة' : 'h'}`;
  const levelChoices = (names: readonly string[]) => names.map((name, index) => ({ name: `${format.format(index + 1)} · ${name}`, value: index + 1 }));
  const dialog = React.useRef<HTMLDialogElement>(null);
  const close = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const [sleepDuration, setSleepDuration] = React.useState<number | null>();
  const [wakeFeeling, setWakeFeeling] = React.useState<WakeFeeling | null>();
  const [energy, setEnergy] = React.useState<number | null>();
  const [meal, setMeal] = React.useState<VisualCheckInDelta['meal']>();
  const [error, setError] = React.useState<SaveError | null>(initialConflict?"conflict":null);

  React.useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element?.showModal();
    close.current?.focus();
    return () => {
      if (element?.open) element.close();
      if (previous instanceof HTMLElement && previous.isConnected && previous !== document.body) previous.focus();
      else {
        const target = energyOnly && !journeyTarget
          ? document.querySelector<HTMLElement>('[data-testid="discoveries-energy-check-in"]') ??
            document.querySelector<HTMLElement>('[data-testid="guest-sleep-energy-heading"]')
          : document.querySelector<HTMLElement>('[data-testid="today-visual-check-in"]');
        target?.focus();
      }
    };
  }, [energyOnly, journeyTarget]);

  const previousSleep = readVisualObservation(checkIns, session.date, 'morning', 'sleep.durationHours', namespace);
  const previousWake = readVisualObservation(checkIns, session.date, 'morning', 'sleep.wakeFeeling', namespace);
  const previousEnergy = session.energyPhase ? readVisualObservation(checkIns, session.date, session.energyPhase, 'wellbeing.energyLevel', namespace) : undefined;
  const afternoonEnergy = session.energyPhase === 'evening' ? readVisualObservation(checkIns, session.date, 'midday', 'wellbeing.energyLevel', namespace) : undefined;
  const eligibleMeals = moments.filter(moment => isPicturedGuestMeal(moment, session.date));
  const pickedMeal = eligibleMeals.find(moment => moment.id === meal?.id);
  const durations = Array.from({ length: 48 }, (_value, index) => (index + 1) / 2);
  if (previousSleep && !durations.includes(previousSleep.value)) durations.push(previousSleep.value);
  const energyChoices = levelChoices(copy.energy);
  if (previousEnergy && !isLevelChoice(previousEnergy.value)) energyChoices.push({ name: format.format(previousEnergy.value), value: previousEnergy.value });
  const changed = sleepDuration !== undefined || wakeFeeling !== undefined || energy !== undefined || meal?.hunger !== undefined || meal?.fullness !== undefined;
  const saving = React.useRef(false);
  const save = async () => {
    if (!changed || saving.current || error === "unknown" || initialConflict) return;
    saving.current=true;
    try {
    const result = await onSave({ date: session.date, energyPhase: session.energyPhase, sleepDuration, wakeFeeling, energy, meal });
    if (result !== true) setError(result); else onCancel();
    } finally { saving.current=false; }
  };

  return (
    <dialog ref={dialog} data-testid="visual-check-in-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onCancel(); }}
      className="m-auto max-h-[calc(100dvh_-_1rem)] w-[min(calc(100%_-_1rem),38rem)] overflow-auto rounded-[22px] border border-stone-200 bg-[#FFFDF8] p-0 text-stone-900 shadow-2xl backdrop:bg-[#202A24]/65">
      <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6">
        <div><h2 id={id} className="text-2xl font-black">{sleepOnly ? copy.sleepTitle : showEnergyOnly ? copy.energyTitle : copy.title}</h2><p className="mt-1 text-sm text-stone-600">{copy.intro}</p></div>
        <button ref={close} type="button" aria-label={copy.close} className={choiceClass} onClick={onCancel}><X size={19} aria-hidden="true" /></button>
      </div>
      <div className="space-y-5 px-4 py-4 sm:px-6">
        <fieldset disabled={error === "partial" || error === "unknown" || initialConflict} className="space-y-5">
        {!showEnergyOnly && session.sleepAvailable && <section className="space-y-3 rounded-2xl bg-[#F1ECE5] p-3" data-testid="visual-sleep-check-in">
          <h3 className="flex items-center gap-2 font-black"><MoonStar aria-hidden="true" size={19} />{copy.sleep}</h3>
          <p className="text-sm text-stone-600">{copy.exact}</p>
          <Answer dropdown caption={copy.duration} choices={durations.sort((a,b) => a-b).map(value => ({ value, name: hourLabel(value) }))}
            previous={previousSleep?.value} own={previousSleep?.isQuick} value={sleepDuration} onChange={setSleepDuration} copy={copy} />
          <Answer caption={copy.wake} choices={wakeFeelings.map(value => ({ value, name: copy.wakeChoices[value] }))}
            previous={previousWake?.value} own={previousWake?.isQuick} value={wakeFeeling} onChange={setWakeFeeling} copy={copy} />
        </section>}
        {!sleepOnly && <section className="space-y-3 rounded-2xl bg-[#EBF1E7] p-3" data-testid="visual-energy-check-in">
          <BatteryMedium aria-hidden="true" size={21} className="text-[#344539]" />
          {afternoonEnergy && <p className="text-sm text-stone-600">{copy.previous} {energyChoices.find(choice => choice.value === afternoonEnergy.value)?.name ?? format.format(afternoonEnergy.value)}</p>}
          {session.energyPhase
            ? <Answer caption={copy[session.energyPhase]} choices={energyChoices} previous={previousEnergy?.value} own={previousEnergy?.isQuick}
                value={energy} onChange={setEnergy} copy={copy} />
            : <p className="text-sm text-[#344539]">{copy.energyLater}</p>}
        </section>}
        {!showEnergyOnly && !sleepOnly && <section className="space-y-3 rounded-2xl bg-[#F1ECE5] p-3" data-testid="visual-meal-check-in">
          <h3 className="flex items-center gap-2 font-black"><Utensils aria-hidden="true" size={19} />{copy.meal}</h3>
          {eligibleMeals.length ? <fieldset>
            <legend className="mb-2 text-sm">{copy.chooseMeal}</legend>
            <div className="grid grid-cols-2 gap-2">
              {eligibleMeals.map(moment => <button type="button" key={moment.id} data-testid={`check-in-meal-${moment.id}`}
                className={`${choiceClass} overflow-hidden p-0`} aria-pressed={moment.id === pickedMeal?.id}
                onClick={() => setMeal(pickedMeal?.id === moment.id ? undefined : { id: moment.id })}>
                <img src={moment.imageUrl} alt="" className="aspect-[7/4] w-full object-cover" />
                <bdi className="block px-2 py-2">{moment.title}</bdi>
              </button>)}
            </div>
          </fieldset> : <p className="text-sm text-stone-600">{copy.noMeals}</p>}
          {pickedMeal && <div key={pickedMeal.id} className="space-y-3">
            {hasMalformedVisualMealHunger(pickedMeal)
              ? <fieldset data-testid="visual-check-in-hunger-preserved"><legend className="text-sm font-bold text-[#344539]">{copy.hunger}</legend><p className="text-sm text-stone-700">{mealHungerPreserved[locale]}</p></fieldset>
              : <Answer caption={copy.hunger} choices={levelChoices(copy.hungerChoices)} previous={pickedMeal.hungerLevel}
                  own value={meal?.hunger} onChange={hunger => setMeal(current => ({ ...current!, hunger }))} copy={copy} />}
            <Answer caption={copy.fullness} choices={visualMealFullnessChoices.map(value => ({ value, name: mealFullnessLabels[locale][value] }))}
              previous={pickedMeal.mealFullness} own value={meal?.fullness} onChange={fullness => setMeal(current => ({ ...current!, fullness }))} copy={copy} />
          </div>}
        </section>}
        </fieldset>
        {error && <p role="alert" className="text-sm font-semibold text-amber-950">{error === "conflict" ? (locale === "ar" ? "تغيّر السجل في نافذة أخرى. لم يُحفظ التعديل. أعد تحميل الصفحة قبل المحاولة." : "The journal changed in another tab. This change was not saved. Reload before trying again.") : copy[error]}</p>}
      </div>
      <div className="sticky bottom-0 flex justify-end gap-2 border-t border-stone-200 bg-[#FFFDF8] p-3 sm:px-6">
        <button type="button" className={choiceClass} onClick={onCancel}>{copy.cancel}</button>
        <button type="button" onClick={save} disabled={!changed || error === "unknown" || initialConflict} className="min-h-11 rounded-xl bg-[#395332] px-5 text-sm font-bold text-white disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{copy.save}</button>
      </div>
    </dialog>
  );
};
