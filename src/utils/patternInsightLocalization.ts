import type { AppLanguage } from '../i18n';
import { localizeMealOutcome } from './mealOutcomeEvidence';
import type { CaryPatternInsight } from './patternInsights';

type Copy = { observation: string; experiment: string };

const association = {
  de: 'Das ist ein Zusammenhang in deinen Einträgen, kein Beweis für Ursache und Wirkung.',
  fr: 'C’est une association dans tes entrées, pas une preuve de cause à effet.',
  ar: 'هذا ارتباط في إدخالاتك، وليس دليلاً على أن أحدهما سبب الآخر.',
  en: 'This is an association in your entries, not proof that one caused the other.',
} satisfies Record<AppLanguage, string>;

// More paired self-reports do not prove a stronger association.
export const localizePairedEvidenceBadge = (language: AppLanguage, confidence: CaryPatternInsight['confidence']) =>
  confidence === 'Signal'
    ? { ar: 'بداية ملاحظة', de: 'Erste Hinweise', fr: 'Premiers éléments', en: 'Early observations' }[language]
    : { ar: 'ملاحظات من عدة أيام', de: 'Beobachtungen aus mehreren Tagen', fr: 'Observations sur plusieurs jours', en: 'Notes across several days' }[language];

const numbers = (text: string) => [...text.matchAll(/\d+/g)].map(match => Number(match[0]));

export function localizePatternInsight(item: CaryPatternInsight, language: AppLanguage): Copy {
  if (item.mealOutcome && (item.id === 'pace-energy' || item.id === 'distraction-fullness')) {
    return localizeMealOutcome(item.id, item.mealOutcome, language);
  }
  if (language === 'en' || item.id === 'learning') return { observation: item.observation, experiment: item.experiment };
  const [a = 0, b = item.evidenceCount] = numbers(item.observation);

  if (item.id === 'sleep-energy' && item.lowEnergyDays !== undefined) {
    const low = item.lowEnergyDays;
    const paired = item.evidenceCount;
    return {
      observation: language === 'de'
        ? `An ${low} von ${paired} Tagen mit weniger als 7 Stunden Schlaf und einem späteren Energie-Eintrag hast du niedrige Energie gemeldet. Die Einträge zeigen nicht, dass der Schlaf die Ursache war.`
        : language === 'fr'
          ? `Sur ${low} des ${paired} jours incluant une nuit de moins de 7 heures et un relevé d’énergie plus tard dans la journée, tu as signalé une énergie basse. Ces entrées ne montrent pas que le sommeil en était la cause.`
          : `من بين الأيام التي سجّلت فيها نومًا أقل من 7 ساعات وقيّمت طاقتك لاحقًا، كان تقييم طاقتك منخفضًا في ${low} من أصل ${paired}. هذه الإدخالات لا تُثبت أن النوم كان السبب.`,
      experiment: language === 'de' ? 'Wenn du magst, halte einmal nachmittags fest, wie viel Energie du hast.'
        : language === 'fr' ? 'Si tu en as envie, note ton énergie un après-midi et observe comment tu te sens.'
          : 'إذا أحببت، سجّل كيف تشعر بطاقتك في أحد الأيام بعد الظهر.',
    };
  }
  if (item.id === 'lunch-rhythm') return {
    observation: /often late/.test(item.observation) ? (language === 'de' ? `Dein Mittagessen ist oft spät: ${a} von ${b} Einträgen waren um 14 Uhr oder später.` : language === 'fr' ? `Ton déjeuner est souvent tardif : ${a} entrées sur ${b} étaient à 14 h ou plus tard.` : `غداؤك غالباً متأخر: ${a} من ${b} إدخالات كانت عند الساعة 14:00 أو بعدها.`) : (language === 'de' ? 'Dein Mittagessen war bisher meistens vor 14 Uhr und wirkt recht regelmäßig.' : language === 'fr' ? 'Jusqu’ici, ton déjeuner a surtout eu lieu avant 14 h et semble assez régulier.' : 'كان غداؤك حتى الآن غالباً قبل الساعة 14:00 ويبدو منتظماً إلى حد ما.'),
    experiment: language === 'de' ? 'Vergleiche Hunger und Energie zwei Stunden nach einem früheren und einem späteren Mittagessen.' : language === 'fr' ? 'Compare ta faim et ton énergie deux heures après un déjeuner plus tôt et un autre plus tard.' : 'قارن الجوع والطاقة بعد ساعتين من غداء مبكر وآخر متأخر.',
  };
  if (item.id === 'late-lunch-snacking') return {
    observation: language === 'de' ? `An ${a} von ${b} Tagen mit Mittagessen um 14 Uhr oder später hast du auch einen Snack am Abend erfasst. ${association.de}` : language === 'fr' ? `Lors de ${a} jours sur ${b} avec un déjeuner à 14 h ou plus tard, tu as aussi enregistré une collation le soir. ${association.fr}` : `في ${a} من ${b} أيام كان الغداء فيها عند الساعة 14:00 أو بعدها، سجلت أيضاً وجبة خفيفة مساءً. ${association.ar}`,
    experiment: language === 'de' ? 'Probiere an einem vergleichbaren Tag ein etwas früheres Mittagessen und beobachte einfach, ob sich dein Hunger am Abend anders anfühlt.' : language === 'fr' ? 'Un jour comparable, essaie de déjeuner un peu plus tôt et observe simplement si ta faim du soir change.' : 'في يوم مشابه، جرّب تناول الغداء أبكر قليلاً ولاحظ ببساطة إن كان جوع المساء مختلفاً.',
  };
  return { observation: item.observation, experiment: item.experiment };
}
