import { readMomentTags } from "./momentTags";
import type { AppLanguage } from '../i18n';
import type { FoodMoment } from '../types';

export type MealOutcomeId = 'pace-energy' | 'distraction-fullness';
export type MealOutcomeEvidence = { pairedMeals: number; targetMeals: number };

const energyValues = ['energized', 'neutral', 'sluggish', 'heavy'] as const;
const paceValues = ['slow', 'moderate', 'rushed'] as const;
const contextValues = ['mindful', 'screen', 'work', 'social'] as const;

const isDemo = (meal: FoodMoment) => /^moment-\d{1,2}$/.test(meal.id) ||
  readMomentTags(meal.tags).some(tag => /^(demo|seed|sample)$/i.test(tag.trim()));
const canUseMeal = (meal: FoodMoment) => typeof meal.id === 'string' && meal.id.trim().length > 0 && !isDemo(meal);

type Observation = { signature: string; exposed: boolean; target: boolean };
function readPair(meal: FoodMoment, kind: MealOutcomeId): Observation | undefined {
  if (kind === 'pace-energy') {
    const { eatingPace, energyAfter } = meal;
    if (!paceValues.some(value => value === eatingPace) || !energyValues.some(value => value === energyAfter)) return;
    return { signature: `${eatingPace}:${energyAfter}`, exposed: eatingPace === 'rushed', target: energyAfter === 'sluggish' };
  }
  const { distraction, fullnessLevel } = meal;
  if (!contextValues.some(value => value === distraction) || typeof fullnessLevel !== 'number' ||
      !Number.isFinite(fullnessLevel) || fullnessLevel < 1 || fullnessLevel > 5) return;
  return { signature: `${distraction}:${fullnessLevel}`, exposed: distraction !== 'mindful', target: fullnessLevel >= 4 };
}

export function summarizeMealOutcome(meals: FoodMoment[], kind: MealOutcomeId): MealOutcomeEvidence {
  const observations = new Map<string, Observation | null>();
  for (const meal of meals) {
    if (!canUseMeal(meal)) continue;
    const current = readPair(meal, kind);
    if (!current) continue;
    const existing = observations.get(meal.id);
    if (existing === undefined) observations.set(meal.id, current);
    // Do not join partial rows, count copied rows, or choose among conflicting
    // complete reports with the same journal identity.
    else if (existing && existing.signature !== current.signature) observations.set(meal.id, null);
  }
  let pairedMeals = 0;
  let targetMeals = 0;
  for (const reading of observations.values()) {
    if (!reading?.exposed) continue;
    pairedMeals++;
    if (reading.target) targetMeals++;
  }
  return { pairedMeals, targetMeals };
}

export function hasMealOutcomeExposure(meals: FoodMoment[]): boolean {
  return meals.some(meal => canUseMeal(meal) && (meal.eatingPace === 'rushed' ||
    meal.distraction === 'screen' || meal.distraction === 'work' || meal.distraction === 'social'));
}

export const mealOutcomeLearning: Record<AppLanguage, string> = {
  ar: 'لكل ملاحظة نحتاج إلى وجبتين على الأقل فيهما الإجابتان معًا: سرعة الأكل والطاقة بعدها، أو ما كان حاضرًا أثناء الأكل والشبع بعدها. لا نحسب الإجابات الناقصة.',
  en: 'Each observation needs at least two meals with both answers: pace and energy afterward, or meal context and fullness. Missing answers don’t count.',
  de: 'Für eine Beobachtung brauchen wir mindestens zwei Mahlzeiten mit beiden Angaben: Esstempo und Energie danach oder Essensumfeld und Sättigung danach.',
  fr: 'Il faut au moins deux repas avec les deux réponses : rythme et énergie ensuite, ou contexte du repas et satiété ensuite.',
};

export const mealPairedAnswerBadge: Record<AppLanguage, string> = {
  ar: 'وجبات فيها الإجابتان', en: 'Meals with both answers',
  de: 'Mahlzeiten mit beiden Angaben', fr: 'Repas avec les deux réponses',
};

export function localizeMealOutcome(kind: MealOutcomeId, evidence: MealOutcomeEvidence, language: AppLanguage) {
  const { pairedMeals: total, targetMeals: count } = evidence;
  if (kind === 'pace-energy') {
    return {
      ar: {
        observation: `أبلغت عن الخمول بعد ${count} من أصل ${total} وجبات سجّلت فيها أنك أكلت بسرعة وقيّمت طاقتك بعدها. هذه السجلات لا تثبت علاقة سببية.`,
        experiment: 'إذا أحببت، لاحظ كيف تشعر بعد وجبة مشابهة وسجّل سرعة الأكل وطاقتك بعدها.',
      },
      en: {
        observation: `You reported feeling sluggish after ${count} of ${total} meals marked as rushed that also had an energy entry. These records do not establish cause and effect.`,
        experiment: 'If you like, notice how you feel after a similar meal and record both the pace and your energy afterward.',
      },
      de: {
        observation: `Nach ${count} von ${total} als hastig erfassten Mahlzeiten mit einer zusätzlichen Energieangabe hast du dich träge gefühlt. Daraus lässt sich keine Ursache ableiten.`,
        experiment: 'Wenn du magst, halte bei einer ähnlichen Mahlzeit dein Esstempo und deine Energie danach fest.',
      },
      fr: {
        observation: `Tu as signalé une sensation de lenteur après ${count} des ${total} repas notés comme rapides avec une réponse sur ton énergie. Ces notes ne permettent pas de dire ce qui en est la cause.`,
        experiment: 'Si tu le souhaites, note ton rythme et ton énergie après un repas similaire.',
      },
    }[language];
  }
  return {
    ar: {
      observation: `سجّلت شبعًا بدرجة 4 من 5 أو أكثر بعد ${count} من أصل ${total} وجبات تناولتها مع شاشة أو عمل أو صحبة وسجّلت شبعك بعدها. هذه السجلات لا تثبت علاقة سببية.`,
      experiment: 'إذا أحببت، لاحظ ما كان حاضرًا أثناء وجبة مشابهة وسجّل شعورك بالشبع بعدها.',
    },
    en: {
      observation: `You reported fullness of 4 out of 5 or higher after ${count} of ${total} meals marked with a screen, work, or company that also had a fullness entry. These records do not establish cause and effect.`,
      experiment: 'If you like, notice what is present during a similar meal and record how full you feel afterward.',
    },
    de: {
      observation: `Nach ${count} von ${total} Mahlzeiten mit Bildschirm, Arbeit oder Gesellschaft und einer Angabe zur Sättigung hast du mindestens 4 von 5 angegeben. Daraus lässt sich keine Ursache ableiten.`,
      experiment: 'Wenn du magst, halte bei einer ähnlichen Mahlzeit ihr Umfeld und deine Sättigung danach fest.',
    },
    fr: {
      observation: `Tu as indiqué une satiété d’au moins 4 sur 5 après ${count} des ${total} repas notés avec un écran, du travail ou de la compagnie et une réponse de satiété. Ces notes ne permettent pas de dire ce qui en est la cause.`,
      experiment: 'Si tu le souhaites, note le contexte d’un repas similaire et ta satiété ensuite.',
    },
  }[language];
}
