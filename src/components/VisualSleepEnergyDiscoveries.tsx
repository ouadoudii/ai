import React from 'react';
import { ArrowLeft, BarChart3, CalendarDays, MoonStar, Utensils, Zap } from 'lucide-react';
import type { DailyCheckIn, FoodMoment } from '../types';
import { useLanguage } from '../i18n';
import { useLocalNow } from '../utils/useLocalNow';
import { getGuestInsightsOverview } from '../utils/guestInsightsOverview';
import { getGuestSleepEnergy, readHiddenSleepEnergySuggestion, setHiddenSleepEnergySuggestion } from '../utils/guestSleepEnergy';

const copy = {
  ar: {
    overview: 'أيامك المسجّلة', basis: 'أيام فيها تدوينات', meals: 'أيام الوجبات', sleep: 'أيام النوم', energy: 'أيام الطاقة',
    basisDetail: 'تُحتسب الوجبات المحفوظة وتدوينات النوم والطاقة الصريحة فقط. قد يظهر اليوم نفسه في أكثر من فئة.',
    empty: 'لا توجد تدوينات مؤهلة بعد. سجّل ما يناسبك، متى أحببت.', recent: 'آخر يوم مسجّل', review: 'راجع اليوم',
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
    overview: 'Your recorded days', basis: 'Days with entries', meals: 'Meal days', sleep: 'Sleep days', energy: 'Energy days',
    basisDetail: 'Only saved meals and explicit sleep or energy entries count. A day can appear in more than one category.',
    empty: 'No eligible entries yet. Record what you feel like, whenever you like.', recent: 'Latest recorded day', review: 'Review day',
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

type Props = { moments: FoodMoment[]; checkIns: DailyCheckIn[]; onBack: () => void; onEnergy: () => void; onReviewDay: (date: string) => void };

export const VisualSleepEnergyDiscoveries: React.FC<Props> = ({ moments, checkIns, onBack, onEnergy, onReviewDay }) => {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const text = copy[locale];
  // Tick on minute/focus boundaries; data changes may arrive after the previous tick.
  useLocalNow();
  const [, refresh] = React.useReducer((n: number) => n + 1, 0);
  const now = new Date();
  const evidence = getGuestSleepEnergy(checkIns, now);
  const overview = getGuestInsightsOverview(moments, checkIns, now);
  const format = new Intl.NumberFormat(locale);
  const [hidden, setHidden] = React.useState(() => readHiddenSleepEnergySuggestion());
  const [error, setError] = React.useState(false);
  const suggestionId = React.useId();
  const overviewId = React.useId();
  const dateLabel = overview.latestDate && new Intl.DateTimeFormat(locale === 'ar' ? 'ar' : 'en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${overview.latestDate}T12:00:00Z`));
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
      <article data-testid="guest-sleep-energy-card" className="min-w-0 space-y-4 rounded-[26px] border border-[#E5DAC6] bg-[#FFFDF8] p-4 sm:p-8">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#405A45]"><MoonStar size={19} aria-hidden="true" />{text.section}</p>
        <h1 tabIndex={-1} data-testid="guest-sleep-energy-heading" className="text-3xl font-black text-[#273C31] outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#395332]">{text.heading}</h1>
        <section aria-labelledby={overviewId} data-testid="guest-insights-overview" data-observed-days={overview.total} className="@container min-w-0 space-y-3 rounded-2xl border border-[#E5DAC6] bg-[#FAF7F2] p-3 text-[#1E2433] sm:p-5">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h2 id={overviewId} className="flex min-w-0 items-center gap-2 text-base font-black"><BarChart3 aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-800" />{text.overview}</h2>
            <p className="max-w-full rounded-xl border border-[#E5DAC6] bg-[#FFFDF8] px-3 py-2 text-sm font-bold text-[#62513A]"><bdi data-testid="guest-insights-total">{format.format(overview.total)}</bdi> · {text.basis}</p>
          </div>
          <p className="text-xs leading-relaxed text-[#5E5A52]">{text.basisDetail}</p>
          <dl className="grid min-w-0 gap-2 @[420px]:grid-cols-3">
            {([
              ['meal', text.meals, overview.mealDays, Utensils],
              ['sleep', text.sleep, overview.sleepDays, MoonStar],
              ['energy', text.energy, overview.energyDays, Zap],
            ] as const).map(([id, label, count, Icon]) => (
              <div key={id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5DAC6] bg-white p-3 @[420px]:flex-col @[420px]:items-start">
                <dt data-testid={`guest-insights-label-${id}`} className="flex min-w-0 items-center gap-2 text-sm font-bold text-[#62513A]"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-800" /><span>{label}</span></dt>
                <dd data-testid={`guest-insights-count-${id}`} className="text-xl font-black tabular-nums"><bdi>{format.format(count)}</bdi></dd>
              </div>
            ))}
          </dl>
          {overview.latestDate ? <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-xs font-semibold text-[#62513A]">{text.recent}</p><p data-testid="guest-insights-date" className="text-sm font-bold" dir={locale === 'ar' ? 'rtl' : 'ltr'}>{dateLabel}</p></div>
            <button type="button" data-testid="guest-insights-review" data-review-date={overview.latestDate} className="flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-[#1E2433] px-3 py-2 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2433]" onClick={() => {
              const fresh = getGuestInsightsOverview(moments, checkIns, new Date());
              if (overview.latestDate && fresh.latestDate === overview.latestDate) onReviewDay(overview.latestDate);
              else refresh();
            }}><CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />{text.review}</button>
          </div> : <p data-testid="guest-insights-empty" className="text-sm font-semibold text-[#62513A]">{text.empty}</p>}
        </section>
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
