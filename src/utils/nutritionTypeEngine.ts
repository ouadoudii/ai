import { FoodMoment, DailyCheckIn, NutritionTypeProfile, NutritionArchetype } from '../types';
import type { JourneyNamespace } from './journeyNamespace';
import { checkInsForEvidenceProgress, isJourneyObservationRow, isVisualCheckIn, visualSlot, validVisualIdentity } from './visualObservation';

/** Seeded showcase entries must never count as real user evidence. */
export function isSeedDemoMoment(moment: FoodMoment): boolean {
  return /^moment-\d{1,2}$/.test(moment.id);
}

export function isSeedDemoCheckIn(checkIn: DailyCheckIn): boolean {
  return /^checkin-\d{1,2}$/.test(checkIn.id);
}

/**
 * Moment nutrition-pattern engine.
 * Useful orientation starts with the first real observations, while a stable
 * nutrition type still requires repeated evidence across several days.
 */
export function analyzeNutritionType(
  moments: FoodMoment[],
  checkIns: DailyCheckIn[] = [], namespace: JourneyNamespace = 'guest'
): NutritionTypeProfile {
  const realMoments = moments.filter((m) => !isSeedDemoMoment(m));
  const realCheckIns = checkIns.filter((c) => !isSeedDemoCheckIn(c) && !isJourneyObservationRow(c) && (!isVisualCheckIn(c) || (validVisualIdentity(c,namespace) && (namespace==='guest'||!visualSlot(checkIns,c.date,c.timeOfDay,namespace).ambiguous))));

  const progressCheckIns = checkInsForEvidenceProgress(realCheckIns,namespace);
  const totalDataPoints = realMoments.length + progressCheckIns.length;
  const uniqueDays = new Set([
    ...realMoments.map((m) => m.date).filter(Boolean),
    ...progressCheckIns.map((c) => c.date).filter(Boolean),
  ]).size;
  const targetDataPoints = 12;
  const targetDays = 5;
  const pointProgress = Math.min(1, totalDataPoints / targetDataPoints);
  const dayProgress = Math.min(1, uniqueDays / targetDays);
  const confidenceScore = Math.round((pointProgress * 0.45 + dayProgress * 0.55) * 100);
  const isUnlocked = totalDataPoints >= targetDataPoints && uniqueDays >= targetDays;

  let proteinHeavyCount = 0;
  let mindfulSlowCount = 0;
  let screenDistractedCount = 0;
  let lateDinnerCount = 0;
  let breakfastCount = 0;
  let overfullCount = 0;

  realMoments.forEach((m) => {
    if (m.nutrition?.protein && m.nutrition.protein >= 25) proteinHeavyCount++;
    if (m.eatingPace === 'slow' && (!m.distraction || m.distraction === 'mindful')) mindfulSlowCount++;
    if (m.distraction === 'screen' || m.distraction === 'work') screenDistractedCount++;
    if (m.fullnessLevel && m.fullnessLevel >= 5) overfullCount++;
    const hour = parseInt(m.time.split(':')[0] || '12', 10);
    if (m.category === 'dinner' && hour >= 20) lateDinnerCount++;
    if (m.category === 'breakfast' || (hour >= 6 && hour <= 10)) breakfastCount++;
  });

  realCheckIns.forEach((c) => {
    if (c.food?.distraction === 'mindful' && c.food?.eatingPace === 'slow') mindfulSlowCount++;
    if (c.food?.distraction === 'screen' || c.food?.distraction === 'work') screenDistractedCount++;
    if (c.food?.fullnessAfter && c.food.fullnessAfter >= 5) overfullCount++;
    if (c.timeOfDay === 'morning' && c.food?.mealTitle) breakfastCount++;
    if (c.timeOfDay === 'evening' && c.food) {
      const hour = parseInt(c.time.split(':')[0] || '12', 10);
      if (hour >= 20) lateDinnerCount++;
    }
  });

  const foodObservationCount = Math.max(1, realMoments.length + realCheckIns.filter((c) => c.food).length);
  const proteinRatio = proteinHeavyCount / Math.max(1, realMoments.length);
  const mindfulRatio = mindfulSlowCount / foodObservationCount;
  const lateDinnerRatio = lateDinnerCount / foodObservationCount;
  const breakfastRatio = breakfastCount / foodObservationCount;

  let archetype: NutritionArchetype = 'intuitive_mindful';
  let typeName = 'Der intuitive Genießer';
  let subtitle = 'Ausgewogene Balance aus Genuss, Körpergefühl & Achtsamkeit';
  let badge = 'Intuitiv & Achtsam';
  let description = 'Deine bisherigen Einträge zeigen eher ruhige, körperorientierte Essmuster. Moment prüft dieses Muster über mehrere Tage, bevor es als Ernährungstyp gilt.';
  let sleepNutritionCorrelation = 'Moment vergleicht Schlaf, Hunger, Sättigung, Essenszeit und Tagesenergie über mehrere Tage, um Zusammenhänge sichtbar zu machen.';
  let optimalMealTiming = 'Noch kein festes Timing: Moment lernt zuerst deinen tatsächlichen Tagesrhythmus.';

  if (proteinRatio >= 0.35) {
    archetype = 'protein_performer';
    typeName = 'Der protein-optimierte Performer';
    subtitle = 'Fokus auf Sättigungsdichte, Protein & stabile Energie';
    badge = 'Protein Focus';
    description = 'In deinen protokollierten Mahlzeiten tauchen wiederholt proteinreiche Entscheidungen auf. Moment beobachtet zusätzlich Sättigung und Energie danach.';
    sleepNutritionCorrelation = 'Moment prüft, ob proteinreichere Mahlzeiten bei dir tatsächlich mit Sättigung, Energie oder Schlaf zusammenhängen.';
    optimalMealTiming = 'Moment leitet dein Timing aus deinen protokollierten Essenszeiten ab, statt ein starres Schema vorzugeben.';
  } else if (lateDinnerRatio >= 0.35 || screenDistractedCount >= 3) {
    archetype = 'circadian_rhythm';
    typeName = 'Der Rhythmus- & Abend-Typ';
    subtitle = 'Essenszeit und Alltagssituation prägen dein Muster';
    badge = 'Rhythmus Focus';
    description = 'Spätere Mahlzeiten oder Ablenkung beim Essen kommen in deinen Einträgen wiederholt vor. Moment beobachtet, wie sich das auf dein Wohlbefinden auswirkt.';
    sleepNutritionCorrelation = 'Moment vergleicht insbesondere spätes Essen mit deiner gemeldeten Schlafqualität und morgendlichen Energie.';
    optimalMealTiming = 'Dein persönliches Zeitfenster wird aus mehreren Tagen abgeleitet und nicht pauschal vorgegeben.';
  } else if (breakfastRatio < 0.15 && foodObservationCount >= 6) {
    archetype = 'intermittent_balancer';
    typeName = 'Der Intervall- & Rhythmus-Typ';
    subtitle = 'Dein erstes Essen liegt häufig später am Tag';
    badge = 'Intermittent Rhythm';
    description = 'Frühstück taucht in deinem bisherigen Muster selten auf. Moment wertet das zunächst als beobachteten Rhythmus, nicht als Empfehlung zum Fasten.';
    sleepNutritionCorrelation = 'Moment prüft, ob dein späteres erstes Essen mit Schlaf, Hunger und Tagesenergie zusammenpasst.';
    optimalMealTiming = 'Kein vorgegebenes Fastenfenster: Entscheidend ist dein wiederkehrendes, gut verträgliches Muster.';
  }

  if (totalDataPoints === 0) {
    typeName = 'Noch keine persönliche Einschätzung';
    subtitle = 'Dein erster echter Eintrag reicht, damit Moment mit der Orientierung beginnt';
    badge = 'Startklar';
    description = 'Nach deinem ersten echten Eintrag zeigt Moment eine klar vorläufige persönliche Einschätzung und verfeinert sie mit jedem weiteren Eintrag.';
  } else if (!isUnlocked) {
    typeName = `Vorläufig: ${typeName}`;
    badge = `Vorläufig · ${badge}`;
    description = `Vorläufige persönliche Einschätzung auf Basis deiner bisherigen ${totalDataPoints} ${totalDataPoints === 1 ? 'Angabe' : 'Angaben'}: ${description} Sie kann sich mit weiteren Einträgen verändern.`;
  }

  const traits = [
    { name: 'Achtsamkeits-Index', score: Math.min(10, Math.max(3, Math.round(mindfulRatio * 10))), max: 10, label: mindfulRatio > 0.4 ? 'Häufig achtsam' : 'Noch gemischt', color: 'amber' },
    { name: 'Sättigungs-Balance', score: overfullCount > 1 ? 5 : 8, max: 10, label: overfullCount > 1 ? 'Öfter sehr satt' : 'Meist ausgeglichen', color: 'emerald' },
    { name: 'Protein-Muster', score: Math.min(10, Math.max(2, Math.round(proteinRatio * 10))), max: 10, label: proteinRatio > 0.3 ? 'Häufig proteinreich' : 'Noch gemischt', color: 'indigo' },
    { name: 'Rhythmus-Konstanz', score: lateDinnerRatio > 0.3 ? 5 : 8, max: 10, label: lateDinnerRatio > 0.3 ? 'Häufig später' : 'Eher regelmäßig', color: 'rose' },
  ];

  const dos = [
    'Dokumentiere mehrere normale Tage statt nur besonders gute oder schlechte Tage.',
    'Erfasse Hunger vor und Sättigung nach dem Essen, damit Moment dein Körpergefühl einbeziehen kann.',
    'Halte Essenszeit und Schlaf möglichst ehrlich fest; Regelmäßigkeit ist wichtiger als Perfektion.',
    'Nutze Check-ins über mindestens fünf verschiedene Tage, bevor du den Typ als stabiles Muster interpretierst.',
  ];
  const donts = [
    'Ein einzelnes Essen nicht als Beweis für einen Ernährungstyp verstehen.',
    'Aus dem Profil keine medizinische Diagnose oder Unverträglichkeit ableiten.',
    'Deinen Alltag nicht künstlich verändern, nur um einen bestimmten Typ zu erhalten.',
  ];

  return {
    id: `profile-${archetype}`,
    archetype,
    typeName,
    subtitle,
    badge,
    confidenceScore,
    unlocked: isUnlocked,
    dataPointsNeeded: targetDataPoints,
    dataPointsCurrent: totalDataPoints,
    description,
    traits,
    dos,
    donts,
    recommendedFocus: totalDataPoints === 0
      ? 'Erzähl Moment kurz von deinem Essen, Schlaf oder Energielevel – schon danach beginnt deine persönliche Orientierung.'
      : isUnlocked
        ? 'Beobachte, ob dieses Muster auch in den nächsten Tagen stabil bleibt; Moment aktualisiert es mit jedem neuen Check-in.'
        : `Vorläufige Orientierung: ${uniqueDays}/${targetDays} Tage und ${totalDataPoints}/${targetDataPoints} Einträge erfasst. Moment verfeinert und aktualisiert diese Einschätzung mit jedem weiteren Eintrag.`,
    sleepNutritionCorrelation,
    optimalMealTiming,
  };
}

export const ALL_ARCHETYPES_INFO = [
  { type: 'intuitive_mindful', name: 'Der intuitive Genießer', icon: '🧘', summary: 'Körpergefühl, Sättigung und bewusstes Essen stehen im Vordergrund.' },
  { type: 'protein_performer', name: 'Der protein-optimierte Performer', icon: '⚡', summary: 'Wiederkehrend proteinreiche Mahlzeiten und Fokus auf stabile Energie.' },
  { type: 'circadian_rhythm', name: 'Der Rhythmus- & Abend-Typ', icon: '🌙', summary: 'Essenszeit und Alltagssituation prägen das wiederkehrende Muster.' },
  { type: 'intermittent_balancer', name: 'Der Intervall- & Rhythmus-Typ', icon: '⏳', summary: 'Das erste Essen liegt wiederholt später am Tag.' },
];