import { Check, Plus } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { DailyCheckIn, TimeOfDayPhase } from '../types';
import { getAvailablePhases } from '../utils/phaseAvailability';
import { getLateNightEveningTarget } from '../utils/lateNightEveningCatchUp';
import { TodayPhaseProgress } from './TodayPhaseProgress';

type Props = {
  now: Date; completed: ReadonlySet<TimeOfDayPhase>; checkIns: DailyCheckIn[];
  onPhase: (phase: TimeOfDayPhase, previousDate?: string) => void;
  onCapture: () => void; onSnack: () => void;
};

/** Keep the full manual journal flows distinct from the optional photo journey. */
export function AccountDayExtras({ now, completed, checkIns, onPhase, onCapture, onSnack }: Props) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const previous = getLateNightEveningTarget(now, checkIns);
  const title = ar ? 'تسجيلات يومية مفصّلة' : 'Detailed daily check-ins';
  const names = ar ? { morning: 'الصباح', midday: 'منتصف اليوم', evening: 'المساء' } : { morning: 'Morning', midday: 'Midday', evening: 'Evening' };
  const buttonClass = 'flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#E5DAC6] bg-white px-3 py-2 text-start text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]';
  return <section data-testid="account-day-extras" aria-label={title} className="mt-4 space-y-3 rounded-[24px] border border-[#E5DAC6] bg-[#FFFDF8] p-4">
    <h2 className="text-base font-black">{title}</h2>
    <TodayPhaseProgress completed={completed} language={language}/>
    {previous && <button type="button" className={buttonClass} data-testid="late-night-evening-catch-up" data-target-date={previous} onClick={()=>onPhase('evening', previous)}>
      <span>{ar?'كمّل عشاء البارح':'Finish yesterday'} · <bdi>{new Intl.DateTimeFormat(ar?'ar-MA':'en',{weekday:'long',day:'numeric',month:'long'}).format(new Date(`${previous}T12:00:00`))}</bdi></span><Plus aria-hidden="true" size={18}/></button>}
    {getAvailablePhases(now.getHours()).map(phase=><button type="button" key={phase} className={buttonClass} data-testid={`today-phase-${phase}`} data-completed={String(completed.has(phase))} onClick={()=>onPhase(phase)}>
      <span>{names[phase]} <span className="block text-xs font-normal">{completed.has(phase)?(ar?'راجع أو عدّل':'Review or edit'):(ar?'ابدأ التسجيل':'Start check-in')}</span></span>{completed.has(phase)?<Check aria-hidden="true" size={18}/>:<Plus aria-hidden="true" size={18}/>}</button>)}
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className={buttonClass} data-testid="today-snack" onClick={onSnack}>{ar?'وجبة خفيفة':'Snack'}<Plus aria-hidden="true" size={16}/></button>
      <button type="button" className={buttonClass} data-testid="today-add-moment" onClick={onCapture}>{ar?'أضف لحظة':'Add a moment'}<Plus aria-hidden="true" size={16}/></button>
    </div>
  </section>;
}
