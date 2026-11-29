import React from 'react';
import { ArrowLeft, MoonStar } from 'lucide-react';
import type { DailyCheckIn } from '../types';
import { useLanguage } from '../i18n';
import { useLocalNow } from '../utils/useLocalNow';
import { getGuestSleepEnergy, readHiddenSleepEnergySuggestion, setHiddenSleepEnergySuggestion } from '../utils/guestSleepEnergy';

const copy = {
  ar: {
    section: 'الاكتشافات', heading: 'النوم والطاقة', back: 'العودة إلى اليوم', learning: 'ما زلنا نتعلّم',
    learningBody: 'نحتاج إلى يومين على الأقل فيهما تسجيل لنوم أقل من 7 ساعات وتقييم للطاقة في وقت لاحق. لا يلزمك التسجيل كل يوم.',
    method: 'تدخل في هذه الملاحظة فقط الأيام التي سجّلت فيها نومًا أقل من 7 ساعات وقيّمت طاقتك لاحقًا. لا تُثبت هذه الإدخالات أن النوم كان السبب.',
    evidence: (low: string, total: string) => `أبلغت عن انخفاض طاقتك في ${low} من أصل ${total} من هذه الأيام.`,
    optional: 'خطوة اختيارية', suggestion: 'إذا أحببت، سجّل كيف تشعر بطاقتك في وقت لاحق من اليوم.',
    tooEarly: 'يمكنك تسجيل الطاقة ابتداءً من منتصف اليوم.', recorded: 'طاقتك في هذه الفترة مسجّلة بالفعل.',
    action: 'سجّل طاقتك الآن', hide: 'أخفِ الاقتراح', show: 'أظهر الاقتراح',
    persistenceError: 'تعذّر حفظ تفضيلك على هذا الجهاز. حاول مرة أخرى.',
  },
  en: {
    section: 'Discoveries', heading: 'Sleep and energy', back: 'Back to Today', learning: 'Still learning',
    learningBody: 'This needs at least two days with recorded sleep under 7 hours and an energy rating later in the day. There’s no need to log every day.',
    method: 'This only includes days with recorded sleep under 7 hours and a later energy rating. These entries don’t show that sleep caused it.',
    evidence: (low: string, total: string) => `You reported low energy on ${low} of ${total} days that had both entries.`,
    optional: 'An optional next step', suggestion: 'If you like, note how your energy feels later in the day.',
    tooEarly: 'You can record your energy from midday.', recorded: 'You’ve already recorded your energy for this part of the day.',
    action: 'Record your energy now', hide: 'Hide suggestion', show: 'Show suggestion',
    persistenceError: 'Your preference couldn’t be saved on this device. Try again.',
  },
};

const quietButton = 'min-h-11 rounded-xl border border-[#D9E2D3] bg-white px-4 py-2 text-sm font-bold text-[#273C31] hover:bg-[#F1F6ED] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#395332]';

type Props = { checkIns: DailyCheckIn[]; onBack: () => void; onEnergy: () => void };

export const VisualSleepEnergyDiscoveries: React.FC<Props> = ({ checkIns, onBack, onEnergy }) => {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const text = copy[locale];
  const now = useLocalNow();
  const evidence = React.useMemo(() => getGuestSleepEnergy(checkIns, now), [checkIns, now]);
  const format = new Intl.NumberFormat(locale);
  const [hidden, setHidden] = React.useState(() => readHiddenSleepEnergySuggestion());
  const [error, setError] = React.useState(false);
  const suggestionId = React.useId();
  const changeHidden = () => {
    const saved = setHiddenSleepEnergySuggestion(!hidden);
    setError(!saved);
    if (saved) setHidden(!hidden);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4" data-testid="guest-sleep-energy-discoveries">
      <button type="button" className={`inline-flex items-center gap-2 ${quietButton}`} onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true" className="rtl:rotate-180" />{text.back}
      </button>
      <article data-testid="guest-sleep-energy-card" className="space-y-4 rounded-[26px] border border-[#E5DAC6] bg-[#FFFDF8] p-5 sm:p-8">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#405A45]"><MoonStar size={19} aria-hidden="true" />{text.section}</p>
        <h1 tabIndex={-1} data-testid="guest-sleep-energy-heading" className="text-3xl font-black text-[#273C31] outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#395332]">{text.heading}</h1>
        {evidence.pairedDays >= 2
          ? <div className="space-y-3" data-testid="guest-paired-sleep-energy">
              <p className="text-lg font-bold text-[#273C31]">{text.evidence(format.format(evidence.lowEnergyDays), format.format(evidence.pairedDays))}</p>
              <p className="text-sm leading-relaxed text-stone-700">{text.method}</p>
            </div>
          : <div className="space-y-3" data-testid="guest-sleep-energy-learning">
              <h2 className="text-lg font-bold text-[#273C31]">{text.learning}</h2>
              <p className="text-sm leading-relaxed text-stone-700">{text.learningBody}</p>
            </div>}
        <div className="space-y-3 border-t border-[#E7DFCE] pt-4">
          <div id={suggestionId} hidden={hidden} className="space-y-3">
            <h2 className="text-lg font-bold text-[#273C31]">{text.optional}</h2>
            <p className="text-sm leading-relaxed text-stone-700">{text.suggestion}</p>
            {evidence.energyAction === 'available'
              ? <button type="button" data-testid="discoveries-energy-check-in" className={quietButton} onClick={onEnergy}>{text.action}</button>
              : <p className="text-sm text-stone-600" data-testid="discoveries-energy-availability">{evidence.energyAction === 'too-early' ? text.tooEarly : text.recorded}</p>}
          </div>
          <button type="button" className={quietButton} onClick={changeHidden} aria-controls={suggestionId} aria-expanded={!hidden}>
            {hidden ? text.show : text.hide}
          </button>
          {error && <p role="alert" className="text-sm font-semibold text-amber-950">{text.persistenceError}</p>}
        </div>
      </article>
    </div>
  );
};
