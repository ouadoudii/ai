import React from 'react';
import type { JourneyNamespace } from '../utils/journeyNamespace';
import { Activity, Clock3, FlaskConical, Plus, Sparkles, Repeat2 } from 'lucide-react';
import { FoodMoment, DailyCheckIn } from '../types';
import { mealOutcomeLearning, mealPairedAnswerBadge } from '../utils/mealOutcomeEvidence';
import { buildPatternInsights } from '../utils/patternInsights';
import { localizePatternInsight, localizePairedEvidenceBadge } from '../utils/patternInsightLocalization';
import { patternTitles } from '../utils/patternTitleLocalization';
import { analyzeNutritionType } from '../utils/nutritionTypeEngine';
import { countInsightsObservedDays } from '../utils/insightsObservedDays';
import { buildEarlyOrientationCopy } from '../utils/earlyOrientation';
import { getRecurringMeals } from '../utils/recurringMeals';
import { deriveRecurringMealMemory } from '../recurringMealMemory';
import { getMealRhythmShift, localizeMealRhythmShift } from '../utils/mealRhythmShift';
import { getMealVarietyInsight } from '../utils/mealVariety';
import { useLanguage, type AppLanguage } from '../i18n';

interface Props { accountOverview?: React.ReactNode; namespace?: JourneyNamespace; moments: FoodMoment[]; recordedMoments?: readonly FoodMoment[]; checkIns: DailyCheckIn[]; onOpenCheckIn: () => void; onOpenAddMoment: () => void; onAskCoach?: (observation: string) => void; }

const intro: Record<AppLanguage, string> = { ar: 'كل لحظة تضيف جزءاً من الصورة. عندما يتكرر شيء مفيد، ستجده هنا — ببساطة ومن دون أحكام.', de: 'Jeder Moment ergänzt ein Stück des Bildes. Wenn sich etwas Hilfreiches wiederholt, findest du es hier — einfach und ohne zu urteilen.', fr: 'Chaque moment complète ton image. Quand un signal utile se répète, tu le trouveras ici — simplement et sans jugement.', en: 'Every moment adds a piece to the picture. When something useful repeats, you’ll find it here — simply and without judgment.' };
const askCoachLabels: Record<AppLanguage, string> = { en: 'Ask the coach', de: 'Coach fragen', fr: 'Demander au coach', ar: 'اسأل المرشد' };
const rhythmLabel: Record<AppLanguage, string> = { ar: 'ملاحظات لا تصنيفات', de: 'Hinweise statt Etiketten', fr: 'Des observations, pas des étiquettes', en: 'Observations, not labels' };
const noLabelsCopy: Record<AppLanguage, string> = { ar: 'نلاحظ توقيت الوجبات والنوم والطاقة عندما تتكرر في سجلك. لا نختصر شخصيتك في نوع غذائي أو حيوان، ولا نحكم على ما تأكله.', de: 'Wir zeigen, was sich bei Mahlzeiten, Schlaf und Energie wiederholt. Wir ordnen dich keinem Ernährungstyp zu und bewerten dein Essen nicht.', fr: 'Nous montrons les observations récurrentes sur les repas, le sommeil et l’énergie, sans te classer dans un type alimentaire ni juger tes repas.', en: 'We show recurring observations about meals, sleep and energy, without assigning you a food type or judging what you eat.' };
const learningText: Record<AppLanguage, string> = { ar: 'البداية موجودة. أضف لحظات أخرى وسنُحدّث توجّهك ونربط النقاط من أجلك.', de: 'Der Anfang ist da. Mit jedem weiteren Moment aktualisieren wir deine Orientierung und machen Zusammenhänge sichtbarer.', fr: 'Le début est là. Chaque nouveau moment affine ton orientation et rend les liens plus visibles.', en: 'The start is here. Every new moment refines your orientation and makes connections clearer.' };
const varietyCopy: Record<AppLanguage, { title: string; body: (distinct: number, total: number) => string; note: string }> = {
  en: { title: 'Your recent meal variety', body: (d,t) => `You logged ${d} different meals across your last ${t} entries with a known dish.`, note: 'An observation from your journal, not a nutrition judgement.' },
  de: { title: 'Deine Mahlzeitenvielfalt zuletzt', body: (d,t) => `Du hast ${d} verschiedene Mahlzeiten unter deinen letzten ${t} Mahlzeiten mit bekanntem Gericht erfasst.`, note: 'Eine Beobachtung aus deinem Tagebuch, keine Ernährungsbewertung.' },
  fr: { title: 'La variété récente de tes repas', body: (d,t) => `Tu as enregistré ${d} repas différents parmi tes ${t} dernières entrées avec un plat identifié.`, note: 'Une observation de ton journal, pas un jugement nutritionnel.' },
  ar: { title: 'تنوع وجباتك مؤخراً', body: (d,t) => `سجّلت ${d} وجبات مختلفة ضمن آخر ${t} تدوينات لأطباق معروفة.`, note: 'ملاحظة من سجلك فقط، وليست تقييماً غذائياً.' },
};
const observedDaysCopy: Record<AppLanguage, (n: number) => string> = {
  en: n => n === 0 ? 'No days with recorded meals yet' : `Days with recorded meals: ${n}`,
  de: n => n === 0 ? 'Noch keine Tage mit erfassten Mahlzeiten' : `Tage mit erfassten Mahlzeiten: ${n}`,
  fr: n => n === 0 ? 'Aucun jour avec des repas enregistrés pour le moment' : `Jours avec des repas enregistrés : ${n}`,
  ar: n => n === 0 ? 'لا توجد أيام سُجّلت فيها وجبات بعد' : `أيام سُجّلت فيها وجبات: ${n}`,
};
const recurringCopy: Record<AppLanguage, { title: string; description: string; count: (n: number) => string }> = {
  de: { title: 'Deine wiederkehrenden Mahlzeiten', description: 'Was bei dir öfter auf dem Teller landet – aus deinen echten Momenten erkannt.', count: n => `${n}× erfasst` },
  en: { title: 'Your recurring meals', description: 'What keeps coming back to your plate, detected from your real moments.', count: n => `logged ${n}×` },
  fr: { title: 'Tes repas récurrents', description: 'Ce qui revient souvent dans ton assiette, détecté à partir de tes vrais moments.', count: n => `${n}× enregistré` },
  ar: { title: 'وجباتك المتكررة', description: 'ما يتكرر في طبقك، بناءً على لحظاتك الحقيقية.', count: n => `سُجّلت ${n}×` },
};

export const NutritionTypeAnalysisView: React.FC<Props> = ({ accountOverview, namespace='guest', moments, recordedMoments = moments, checkIns, onOpenCheckIn, onOpenAddMoment, onAskCoach }:Props) => {
  const { language, t } = useLanguage();
  const insights = React.useMemo(() => buildPatternInsights(moments, checkIns, namespace), [moments, checkIns,namespace]);
  const recurringMeals = React.useMemo(() => getRecurringMeals(moments), [moments]);
  const personalMealMemory = React.useMemo(() => deriveRecurringMealMemory(moments).slice(0, 3), [moments]);
  const mealVariety = React.useMemo(() => getMealVarietyInsight(moments), [moments]);
  const mealRhythmShift = React.useMemo(() => getMealRhythmShift(moments), [moments]);
  const localizedRhythmShift = mealRhythmShift ? localizeMealRhythmShift(mealRhythmShift, language) : null;
  const profile = React.useMemo(() => analyzeNutritionType(moments, checkIns, namespace), [moments, checkIns,namespace]);
  // Count stored titles, not synthesized visual display fallbacks.
  const observedDays = React.useMemo(() => countInsightsObservedDays(recordedMoments), [recordedMoments]);
  const real = profile.dataPointsCurrent;
  const orientation = buildEarlyOrientationCopy(language, profile.archetype, real, profile.dataPointsNeeded);
  const confidence = (value: ReturnType<typeof buildPatternInsights>[number]['confidence'], id: string) => {
    if (id === 'pace-energy' || id === 'distraction-fullness') return mealPairedAnswerBadge[language];
    if (id === 'sleep-energy') return localizePairedEvidenceBadge(language, value);
    if (language === 'ar') return value === 'Signal' ? 'بداية ملاحظة' : value === 'Trend' ? 'أصبح أوضح' : value === 'Pattern' ? 'اكتشاف واضح' : value;
    if (language === 'de') return value === 'Signal' ? 'Erstes Signal' : value === 'Trend' ? 'Wird klarer' : value === 'Pattern' ? 'Klarer Zusammenhang' : value;
    if (language === 'fr') return value === 'Signal' ? 'Premier signal' : value === 'Trend' ? 'Se précise' : value === 'Pattern' ? 'Lien clair' : value;
    return value;
  };

  const askCoachButton = (observation: string, id: string) => onAskCoach && observation.trim() ? <button type="button" data-testid={`ask-cary-${id}`} onClick={() => onAskCoach(observation)} className="mt-4 inline-flex items-center rounded-full bg-[#293D34] px-4 py-2.5 text-xs font-black text-white">{askCoachLabels[language]}</button> : null;

  return <div className="max-w-3xl mx-auto pb-10">
    {accountOverview ?? <section className="pt-5 sm:pt-9"><p className="flex items-center gap-2 text-xs font-black uppercase tracking-[.14em] text-[#6D765F]"><Activity className="w-4 h-4" />{t('yourData')}</p><h1 className="mt-3 text-5xl sm:text-7xl font-display font-black tracking-[-.04em] text-[#252824]">{t('patterns')}</h1><p className="mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-[#706F68]">{intro[language]}</p><p data-testid="insights-observed-days" className="mt-4 inline-flex max-w-full items-center gap-2 rounded-xl border border-[#E8DFD3] bg-[#FFF8EB] px-3 py-2 text-xs font-semibold leading-relaxed text-[#493C2A]"><span className="h-2 w-2 shrink-0 rounded-full bg-[#A76B28]" aria-hidden="true" /><span className="min-w-0 break-words">{observedDaysCopy[language](observedDays)}</span></p></section>}
    <section data-testid="early-personal-orientation" className="mt-8 rounded-[30px] bg-[#293D34] p-6 sm:p-7 text-white shadow-[0_18px_45px_rgba(41,61,52,.18)]"><div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3"><span data-testid="orientation-status" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[.1em]"><Sparkles className="h-3.5 w-3.5 shrink-0" />{orientation.label}</span></div><h2 className="mt-4 text-2xl sm:text-3xl font-display font-black" dir="auto">{orientation.title}</h2><p className="mt-3 max-w-xl text-sm leading-relaxed text-white/75" dir="auto">{orientation.description}</p><p data-testid="orientation-gentle-progress" className="mt-5 text-sm leading-relaxed text-white/80">{orientation.progress}</p><p data-testid="orientation-data-basis" className="mt-2 text-xs text-white/65">{orientation.dataBasis}</p>{real === 0 && <button type="button" onClick={onOpenAddMoment} className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-3 text-xs font-black text-[#293D34]"><Plus className="h-4 w-4" />{t('add')}</button>}</section>

    {localizedRhythmShift && <section data-testid="meal-rhythm-shift-insight" className="mt-4 rounded-[30px] border border-[#E5E0D7] bg-white p-6 sm:p-7 text-[#292B27]"><div className="flex items-start gap-3"><span className="rounded-2xl bg-[#EEF2E9] p-2.5 text-[#526B48]"><Clock3 className="h-5 w-5" /></span><div><h2 className="text-xl sm:text-2xl font-display font-black" dir="auto">{localizedRhythmShift.title}</h2><p data-testid="meal-rhythm-shift-observation" className="mt-2 text-sm leading-relaxed text-[#5F625C]" dir="auto">{localizedRhythmShift.observation}</p><p className="mt-2 text-xs leading-relaxed text-[#8B887F]" dir="auto">{localizedRhythmShift.evidence}</p></div></div>{askCoachButton(`${localizedRhythmShift.title}: ${localizedRhythmShift.observation}`, 'rhythm-shift')}</section>}

    {mealVariety && <section data-testid="meal-variety-insight" className="mt-4 rounded-[30px] border border-[#E5E0D7] bg-white p-6 sm:p-7 text-[#292B27]"><div className="flex items-start gap-3"><span className="rounded-2xl bg-[#EEF2E9] p-2.5 text-[#526B48]"><Sparkles className="h-5 w-5" /></span><div><h2 className="text-xl sm:text-2xl font-display font-black" dir="auto">{varietyCopy[language].title}</h2><p data-testid="meal-variety-summary" className="mt-2 text-sm leading-relaxed text-[#5F625C]" dir="auto">{varietyCopy[language].body(mealVariety.distinctMealCount, mealVariety.mealCount)}</p><p className="mt-2 text-xs leading-relaxed text-[#8B887F]" dir="auto">{varietyCopy[language].note}</p></div></div>{askCoachButton(`${varietyCopy[language].title}: ${varietyCopy[language].body(mealVariety.distinctMealCount, mealVariety.mealCount)}`, 'meal-variety')}</section>}

    {personalMealMemory.length > 0 && <section data-testid="personal-meal-memory" className="mt-4 rounded-[30px] border border-[#E5E0D7] bg-white p-6 sm:p-7 text-[#292B27]"><h2 className="text-xl font-display font-black" dir="auto">{{en:'Meals you remember',de:'Deine wiederkehrenden Mahlzeiten',fr:'Tes repas récurrents',ar:'وجباتك المتكررة'}[language]}</h2><p className="mt-2 text-sm text-[#706F68]" dir="auto">{{en:'Different spelling, same meal — your own words stay intact.',de:'Andere Schreibweise, gleiche Mahlzeit – deine Worte bleiben erhalten.',fr:'Orthographe différente, même repas — tes mots restent inchangés.',ar:'كتابة مختلفة، نفس الوجبة — كلماتك تبقى كما هي.'}[language]}</p><div className="mt-4 grid gap-2 sm:grid-cols-3">{personalMealMemory.map(meal => <div data-testid="personal-meal-memory-item" key={meal.key} className="rounded-[20px] bg-[#F7F5F0] p-4"><p className="text-sm font-black" dir="auto">{meal.displayTitle}</p><p className="mt-1 text-xs text-[#8A694A]">{meal.occurrenceCount} ×</p></div>)}</div></section>}

    {recurringMeals.length > 0 && <section data-testid="recurring-meals-insight" className="mt-4 rounded-[30px] border border-[#E5E0D7] bg-white p-6 sm:p-7 text-[#292B27]"><div className="flex items-start gap-3"><span className="rounded-2xl bg-[#F1ECE4] p-2.5 text-[#7A654D]"><Repeat2 className="h-5 w-5" /></span><div><h2 className="text-xl sm:text-2xl font-display font-black" dir="auto">{recurringCopy[language].title}</h2><p className="mt-1 text-sm leading-relaxed text-[#706F68]" dir="auto">{recurringCopy[language].description}</p></div></div><div className="mt-5 grid gap-2 sm:grid-cols-3">{recurringMeals.map(meal => <div data-testid="recurring-meal-item" key={`${meal.title}-${meal.latestCreatedAt}`} className="rounded-[20px] bg-[#F7F5F0] p-4"><p className="truncate text-sm font-black" dir="auto">{meal.title}</p><p className="mt-1 text-xs font-bold text-[#8A694A]" dir="auto">{recurringCopy[language].count(meal.count)}</p></div>)}</div>{askCoachButton(`${recurringCopy[language].title}: ${recurringMeals.map(meal => meal.title).join(', ')}`, 'recurring-meals')}</section>}

    <div className="mt-4 space-y-4">{insights.map((item) => { const localized = localizePatternInsight(item, language); return <article key={item.id} data-pattern-id={item.id} className="rounded-[30px] border border-[#E5E0D7] bg-white p-6 sm:p-7 text-[#292B27]"><div className="flex items-center justify-between gap-3"><span className="rounded-full bg-[#F1ECE4] px-3 py-1 text-[10px] font-black uppercase tracking-[.1em] text-[#77736B]">{confidence(item.confidence, item.id)}</span><span className="text-[11px] text-[#969188]">{item.evidenceCount} {t('observations')}</span></div><h2 className="mt-4 text-2xl sm:text-3xl font-display font-black">{patternTitles[language][item.id] || item.title}</h2><p data-testid="pattern-evidence" className="mt-3 text-sm leading-relaxed text-[#706F68]" dir="auto">{item.id === 'learning' ? (item.waitingForMealPairs ? mealOutcomeLearning[language] : learningText[language]) : localized.observation}</p>{item.id !== 'learning' && <div className="mt-5 rounded-[20px] bg-[#F7F5F0] p-4"><p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[.12em]"><FlaskConical className="h-4 w-4" />{t('tryWeek')}</p><p data-testid="pattern-experiment" className="mt-2 text-sm leading-relaxed text-[#66655F]" dir="auto">{localized.experiment}</p></div>}{item.id !== 'learning' && askCoachButton(`${patternTitles[language][item.id] || item.title}: ${localized.observation}`, item.id)}</article>; })}</div>
    <section data-testid="insights-without-labels" aria-label={rhythmLabel[language]} className="mt-6 rounded-[30px] border border-[#E5E0D7] bg-[#FFF8EB] p-6 text-[#354737]"><h2 className="flex items-center gap-2 text-sm font-bold"><Sparkles className="h-4 w-4" aria-hidden="true" />{rhythmLabel[language]}</h2><p className="mt-3 text-sm leading-relaxed">{noLabelsCopy[language]}</p></section>
    <section className="mt-7 flex items-center justify-between gap-4 rounded-[26px] bg-[#EFE9DE] p-5"><div><strong className="text-sm text-[#30322E]">{real} {t('realDataPoints')}</strong><p className="mt-1 text-xs text-[#7D7971]">{t('ordinaryDaysEnough')}</p></div><button onClick={onOpenCheckIn} className="shrink-0 rounded-full bg-[#252824] px-4 py-3 text-xs font-black text-white flex items-center gap-1.5"><Plus className="h-4 w-4" />{language === 'ar' ? 'أضف لحظة' : t('add')}</button></section>
  </div>;
};
