import type { JourneyNamespace } from '../utils/journeyNamespace';
import React from 'react';
import { ArrowRight, Check, Circle, Clock3, Minus, MoonStar, Route, AlertTriangle } from 'lucide-react';
import type { VisualCheckInSession } from '../utils/visualCheckIn';
import type { DailyCheckIn, FoodMoment, MomentCategory } from '../types';
import { getGuestDayJourney, getJourneySelection, isJourneyCheckInTarget, type JourneyCheckInTarget, type JourneyStepId, type JourneyMode } from '../utils/guestDayJourney';

import { isJourneyObservationMoment, journeyMomentPhase, type JourneyObservationMoment } from '../utils/journeyObservation';
import { journeyObservationLabels } from '../utils/journeyObservationCopy';
import { accountJourneyFocus, type AccountJourneyFocus } from '../utils/accountJourneyFocus';
import type { GuestDayReview } from '../utils/guestDayReview';

const copy = {
  ar: {
    heading: 'رحلة يومك', description: 'خطوات اختيارية حسب وقتك. سجّل فقط ما تعرفه.',
    mode: 'طريقة عرض الرحلة', standard: 'عادي', express: 'سريع',
    standardHint: '٩ لحظات اختيارية', expressHint: '٣ لحظات اختيارية: الاستيقاظ، بعد الظهر، نهاية اليوم. يمكنك العودة للوضع العادي دون فقد الإجابات.',
    start: 'ابدأ', continue: 'تابع', review: 'افتح يومياتك', skip: 'تخطّ الآن',
    wait: 'يمكنك تسجيل وجبة في أي وقت.', noNext: 'يمكنك مراجعة تسجيلاتك أو إضافة وجبة في أي وقت.',
    morning: 'الصباح', middayPhase: 'منتصف اليوم', eveningPhase: 'المساء',
    sleep: 'استيقاظ', breakfast: 'فطور', lunch: 'غداء', midday: 'الطاقة', dinner: 'عشاء', evening: 'الطاقة',
    energyMidday: 'طاقة منتصف اليوم', energyEvening: 'طاقة المساء', separateEnergy: 'تسجيلات الطاقة الإضافية', optionalAnswer: 'أضف إجابة اختيارية',
    logMeal: 'سجّل وجبة', anotherMeal: 'أضف وجبة أخرى', openAnswers: 'افتح الإجابات',
    sleepUnavailable: 'من ٥ صباحاً', middayUnavailable: '١١:٠٠–١٧:٥٩', eveningUnavailable: '١٨:٠٠–٢٣:٥٩',
    unavailableHint: 'يمكنك مراجعة الإجابات المسجّلة في يومياتك.',
    recorded: 'تم التسجيل', partial: 'تسجيل جزئي', 'not-recorded': 'لا تسجيل بعد', later: 'لاحقاً', conflict:'يحتاج إلى مراجعة', conflictHint:'توجد إجابات متعارضة. افتح للمراجعة دون تعديل.',
  },
  en: {
    heading: 'Your day journey', description: 'Optional steps for your time of day. Record only what you know.',
    mode: 'Journey mode', standard: 'Standard', express: 'Express',
    standardHint: '9 optional moments', expressHint: '3 optional moments: wake, afternoon, day-end. Switch back to Standard without losing answers.',
    start: 'Start', continue: 'Continue', review: 'Open your journal', skip: 'Skip for now',
    wait: 'You can log a meal at any time.', noNext: 'Review your entries or add a meal whenever you like.',
    morning: 'Morning', middayPhase: 'Midday', eveningPhase: 'Evening',
    sleep: 'Wake', breakfast: 'Breakfast', lunch: 'Lunch', midday: 'Energy', dinner: 'Dinner', evening: 'Energy',
    energyMidday: 'Midday energy', energyEvening: 'Evening energy', separateEnergy: 'Additional energy check-ins', optionalAnswer: 'Add optional answer',
    logMeal: 'Log meal', anotherMeal: 'Add another', openAnswers: 'Open answers',
    sleepUnavailable: 'From 05:00', middayUnavailable: '11:00–17:59', eveningUnavailable: '18:00–23:59',
    unavailableHint: 'Review recorded answers in your journal.',
    recorded: 'Recorded', partial: 'Partly recorded', 'not-recorded': 'Not recorded', later: 'Later', conflict:'Needs review', conflictHint:'Conflicting answers. Open to review without editing.',
  },
} as const;

const focusCopy={
  en:{heading:'Your optional moments',next:'Next suggested moment',complete:'All shown moments are recorded.',noNext:'No suggested moment right now. Review or add something when you wish.',progress:(done:string,total:string)=>`${done} of ${total} moments recorded`,report:'Review today’s entries',journal:'Open your journal',changed:'Your day or entries changed. Review the updated suggestion before continuing.'},
  ar:{heading:'لحظاتك الاختيارية',next:'اللحظة المقترحة التالية',complete:'تم تسجيل كل اللحظات المعروضة.',noNext:'لا توجد لحظة مقترحة الآن. راجع تسجيلاتك أو أضف ما يناسبك.',progress:(done:string,total:string)=>`تم تسجيل ${done} من ${total} لحظات`,report:'راجع تسجيلات اليوم',journal:'افتح يومياتك',changed:'تغيّر اليوم أو التسجيلات. راجع الاقتراح المحدّث قبل المتابعة.'},
} as const;
const focusIcons={recorded:Check,partial:Minus,'not-recorded':Circle,later:Clock3,conflict:AlertTriangle};

type Props = {
  moments: FoodMoment[];
  checkIns: DailyCheckIn[];
  locale: 'ar' | 'en';
  namespace?: JourneyNamespace;
  journey: ReturnType<typeof getGuestDayJourney>;
  isCurrentMode: (mode: JourneyMode) => boolean;
  onModeChange: (mode: JourneyMode, renderedMode: JourneyMode) => void;
  onRefresh: () => void;
  onCapture: (category: MomentCategory) => void;
  onCheckIn: () => void;
  onJourneyCheckIn: (target: JourneyCheckInTarget, session: VisualCheckInSession) => void;
  onJourneyObservation: (target: JourneyObservationMoment, session: VisualCheckInSession) => void;
  onJournal: () => void;
  accountTodayReview?:GuestDayReview;
  onAccountFocus?: (focus:AccountJourneyFocus)=>Promise<boolean>;
};

export function GuestDayJourney({ moments, checkIns, locale, namespace = 'guest', journey, isCurrentMode, onModeChange, onRefresh, onCapture, onCheckIn, onJourneyCheckIn, onJourneyObservation, onJournal, accountTodayReview, onAccountFocus }: Props) {
  const c = copy[locale];
  const heading = React.useId();
  const focusHeading=React.useId();
  const focus=namespace==='account'?accountJourneyFocus(journey,accountTodayReview):undefined;
  const cf=focusCopy[locale];
  const [focusChanged,setFocusChanged]=React.useState(false);
  const [focusPending,setFocusPending]=React.useState(false);
  const focusMounted=React.useRef(false);
  React.useEffect(()=>{focusMounted.current=true;return()=>{focusMounted.current=false}},[]);
  const openAccountFocus=async()=>{
    if(!focus||!onAccountFocus||focusPending)return;
    setFocusPending(true);setFocusChanged(false);
    let ok=false;
    try{ok=await onAccountFocus(focus)}catch{/* No action when evidence or authority cannot be verified. */}
    if(!focusMounted.current)return;
    setFocusPending(false);
    if(!ok){setFocusChanged(true);onRefresh()}
  };
  const stepName = (id: JourneyStepId) => isJourneyObservationMoment(id) ? journeyObservationLabels[locale][id] : id === 'midday' ? c.energyMidday : id === 'evening' ? c.energyEvening : c[id];
  const open = () => {
    const freshNow = new Date();
    const actual = getGuestDayJourney(moments, checkIns, freshNow, journey.mode, namespace);
    // Do not silently launch another step if a boundary was crossed since
    // render; show the new suggestion and wait for affirmative user action.
    if (!isCurrentMode(journey.mode) || actual.date !== journey.date || actual.phase !== journey.phase || actual.next !== journey.next) { onRefresh(); return; }
    if (!actual.next) onJournal();
    else if (isJourneyObservationMoment(actual.next)) onJourneyObservation(actual.next, actual.session);
    else if (actual.next === 'sleep' && (journey.mode === 'express' || namespace === 'account')) onJourneyCheckIn('sleep', actual.session);
    else if (isJourneyCheckInTarget(actual.next)) onCheckIn();
    else onCapture(actual.next);
  };
  const select = (id: JourneyStepId) => {
    if (!isCurrentMode(journey.mode)) { onRefresh(); return; }
    const now = new Date();
    const action = getJourneySelection(id, journey, now);
    if (action === 'refresh') { onRefresh(); return; }
    if (action === 'unavailable') return;
    if (isJourneyObservationMoment(id)) onJourneyObservation(id, journey.session);
    else if (isJourneyCheckInTarget(id)) onJourneyCheckIn(id, journey.session);
    else onCapture(id);
  };
  const tile = (step: (typeof journey.groups)[number]['steps'][number], energy = false) => {
    const Icon = step.status === 'recorded' ? Check : step.status === 'partial' ? Minus : step.status === 'later' ? Clock3 : Circle;
    const observation = isJourneyObservationMoment(step.id);
    const availablePhase = observation ? journeyMomentPhase[step.id] : undefined;
    const hint = step.status==='conflict' ? c.conflictHint : !step.selectable
      ? step.id === 'sleep' || availablePhase === 'morning' ? c.sleepUnavailable : step.id === 'midday' || availablePhase === 'midday' ? c.middayUnavailable : c.eveningUnavailable
      : observation ? step.status === 'recorded' ? c.openAnswers : c.optionalAnswer : isJourneyCheckInTarget(step.id) ? c.openAnswers : step.status === 'recorded' ? c.anotherMeal : c.logMeal;
    return <li key={step.id} data-testid={`journey-step-${step.id}`} data-state={step.status} className="min-w-0 text-xs leading-tight">
      <button type="button" aria-label={`${stepName(step.id)}: ${c[step.status]} · ${hint}`} aria-disabled={!step.selectable} onClick={() => select(step.id)}
        data-testid={`journey-select-${step.id}`} data-journey-observation={observation ? step.id : undefined}
        className="flex min-h-11 w-full min-w-0 flex-col items-start justify-center gap-0.5 rounded-lg border border-[#E5DAC6] bg-white px-1 py-1 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F] aria-disabled:bg-transparent">
        <span data-testid="journey-step-label" className="block font-bold">{energy ? (step.id === 'midday' ? c.middayPhase : c.eveningPhase) : stepName(step.id)}</span>
        <span className="block text-[10px] text-[#5E5A52]"><Icon size={12} aria-hidden="true" className="me-1 inline-block align-text-bottom text-[#87550F]" />{c[step.status]}</span>
        <span className="block w-full break-words text-[10px] font-semibold text-[#62513A]">{hint}</span>
      </button></li>;
  };
  return (
    <section aria-labelledby={heading} data-testid={namespace==='account'?'account-day-journey':'guest-day-journey'} data-journey-date={journey.date}
      data-journey-mode={journey.mode} data-journey-phase={journey.phase} data-journey-next={journey.next ?? 'journal'}
      className="@container min-w-0 rounded-[24px] border border-[#E5DAC6] bg-[#FFFCF7] p-4 text-[#1E2433] shadow-[0_8px_26px_rgba(51,40,27,.06)]">
      <div className="flex items-center gap-2">
        <Route aria-hidden="true" className="h-5 w-5 shrink-0 text-[#87550F]" />
        <h2 id={heading} className="text-base font-black">{c.heading}</h2>
      </div>
      <p className="mt-1 text-sm text-[#5E5A52]">{c.description}</p>
      <div role="group" aria-label={c.mode} className="mt-3 grid grid-cols-2 gap-2">
        {(['standard', 'express'] as const).map(mode => <button key={mode} type="button"
          data-testid={`journey-mode-${mode}`} aria-pressed={journey.mode === mode} onClick={() => onModeChange(mode, journey.mode)}
          className={`min-h-11 min-w-0 rounded-xl border px-2 py-1 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F] ${journey.mode === mode ? 'border-[#87550F] bg-[#FAEFD8] text-[#1E2433]' : 'border-[#E5DAC6] bg-white text-[#62513A]'}`}>
          {c[mode]}
        </button>)}
      </div>
      <p className="mt-1 text-xs text-[#5E5A52]">{journey.mode === 'express' ? c.expressHint : c.standardHint}</p>
      {focus&&<section aria-labelledby={focusHeading} data-testid="account-journey-focus" className="mt-3 min-w-0 rounded-2xl border border-[#D8BA7D] bg-[#FAEFD8] p-3">
        <h3 id={focusHeading} className="text-sm font-black text-[#62513A]">{cf.heading}</h3>
        <p data-testid="account-journey-focus-progress" data-recorded={focus.recorded} data-total={focus.total} className="mt-1 text-sm font-bold text-[#1E2433]" aria-live="polite">{cf.progress(new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US').format(focus.recorded),new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US').format(focus.total))}</p>
        <ol aria-label={cf.heading} data-testid="account-journey-indicators" className={`mt-2 grid gap-1 ${focus.total===3?'grid-cols-3':'grid-cols-9'}`}>
          {focus.steps.map((step,index)=>{const Icon=focusIcons[step.status];return <li key={step.id} data-testid={`account-focus-indicator-${step.id}`} data-state={step.status} aria-label={`${stepName(step.id)}: ${c[step.status]}`} className={`flex min-w-0 flex-col items-center rounded-md border px-0.5 py-1 text-[10px] font-bold ${step.status==='recorded'?'border-[#45613E] bg-[#E9F0E3] text-[#293D34]':step.status==='conflict'?'border-amber-800 bg-white text-amber-900':'border-[#D8BA7D] bg-[#FFFCF7] text-[#62513A]'}`}><span aria-hidden="true">{new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US').format(index+1)}</span><Icon size={14} aria-hidden="true" className="shrink-0"/></li>})}
        </ol>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#62513A]" data-testid="account-journey-legend">
          {(['recorded','partial','not-recorded','later','conflict'] as const).filter(status=>focus.steps.some(step=>step.status===status)).map(status=>{const Icon=focusIcons[status];return <li key={status} className="flex items-center gap-1"><Icon size={12} aria-hidden="true"/>{c[status]}</li>})}
        </ul>
        <p className="mt-3 text-xs text-[#62513A]" data-testid="account-journey-focus-status">{focus.action.kind==='step'?`${cf.next}: ${stepName(focus.action.id)}`:focus.complete?cf.complete:cf.noNext}</p>
        <button type="button" data-testid="account-journey-focus-action" data-action={focus.action.kind==='step'?focus.action.id:focus.action.kind} onClick={()=>void openAccountFocus()} disabled={!onAccountFocus} aria-disabled={!onAccountFocus||focusPending} aria-busy={focusPending}
          className="mt-2 flex min-h-12 w-full min-w-0 items-center justify-center gap-2 rounded-2xl bg-[#1E2433] px-3 py-2 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F] disabled:opacity-70 aria-disabled:opacity-70">
          {focus.action.kind==='step'&&focus.action.id==='sleep'&&<MoonStar aria-hidden="true" size={17} className="shrink-0 text-amber-200"/>}
          <span className="min-w-0 break-words">{focus.action.kind==='step'?`${focus.started?c.continue:c.start}: ${stepName(focus.action.id)}`:focus.action.kind==='report'?cf.report:cf.journal}</span>
          <ArrowRight aria-hidden="true" size={17} className="shrink-0 rtl:-scale-x-100"/>
        </button>
        {focus.action.kind==='step'&&<button type="button" onClick={onJournal} data-testid="guest-journey-skip" className="mt-1 min-h-11 w-full rounded-xl text-sm font-bold text-[#62513A] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F]">{c.skip}</button>}
        {focusChanged&&<p role="status" data-testid="account-journey-focus-changed" className="mt-2 text-xs font-semibold text-amber-900">{cf.changed}</p>}
      </section>}
      {/* The actual card content width, not device width, determines whether
          three phases can fit. Narrow cards use full-width phase rows with
          two spacious evidence slots, including on mobile with wide fonts. */}
      <div data-testid="journey-phase-grid" className="mt-3 grid grid-cols-1 gap-1.5 @[400px]:grid-cols-3">
        {journey.groups.map(group => {
          const current = journey.available && journey.phase === group.phase;
          const phaseLabel = group.phase === 'morning' ? c.morning : group.phase === 'midday' ? c.middayPhase : c.eveningPhase;
          return (
            <div key={group.phase} aria-current={current ? 'step' : undefined}
              className={`min-w-0 rounded-xl border p-2 ${current ? 'border-[#C79A49] bg-[#FAEFD8]' : 'border-[#E5DAC6] bg-white'}`}>
              <h3 className="mb-1 text-xs font-black text-[#62513A]">{phaseLabel}</h3>
              <ul className={journey.mode === 'express' ? "grid grid-cols-1 gap-1.5" : "grid grid-cols-2 gap-2 @[400px]:grid-cols-1 @[400px]:gap-1.5"}>
                {group.steps.map(step => tile(step))}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="mt-3 border-t border-[#E5DAC6] pt-2"><h3 className="mb-1 text-xs font-bold text-[#62513A]">{c.separateEnergy}</h3><ul data-testid="journey-extra-energy" className="grid grid-cols-2 gap-2">{journey.energySteps.map(step => tile(step, true))}</ul></div>
      {journey.groups.some(group => group.steps.some(step => !step.selectable)) || journey.energySteps.some(step => !step.selectable) ? <p className="mt-2 text-xs text-[#5E5A52]">{c.unavailableHint}</p> : null}
      {namespace==='guest'&&!journey.next && <p className="mt-3 text-xs text-[#5E5A52]">{journey.available ? c.noNext : c.wait}</p>}
      {namespace==='guest'&&<button type="button" data-testid="guest-journey-continue" onClick={open}
        className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1E2433] px-3 py-2 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F]">
        {journey.next === 'sleep' && <MoonStar aria-hidden="true" size={17} className="shrink-0 text-amber-200" />}
        <span>{journey.next ? `${journey.started ? c.continue : c.start}: ${stepName(journey.next)}` : c.review}</span>
        <ArrowRight aria-hidden="true" size={17} className="shrink-0 rtl:-scale-x-100" />
      </button>}
      {namespace==='guest'&&journey.next && <button type="button" onClick={onJournal} data-testid="guest-journey-skip"
        className="mt-1 min-h-11 w-full rounded-xl text-sm font-bold text-[#62513A] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F]">{c.skip}</button>}
    </section>
  );
}
