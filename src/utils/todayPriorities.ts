import type { JourneyNamespace } from './journeyNamespace';
import { DailyCheckIn, FoodMoment } from '../types';
import { mealPairedAnswerBadge } from './mealOutcomeEvidence';
import { buildPatternInsights, CaryPatternInsight } from './patternInsights';
import { localizePairedEvidenceBadge, localizePatternInsight } from './patternInsightLocalization';

export type TodayPriorityLanguage='de'|'en'|'fr'|'ar';
export type TodayPriority={id:string;title:string;body:string;evidence:string;confidence:'Signal'|'Trend'|'Pattern';optionalStep?:string};

const COPY={
  en:{
    'sleep-energy':['Sleep and energy',''],
    'pace-energy':['Eating pace and energy',''],
    'lunch-rhythm':['Your lunch rhythm','Your recent lunch times are showing a repeatable rhythm worth watching today.'],
    'distraction-fullness':['Meal context and fullness',''],
    evidence:(n:number,c:string)=>`${c} · based on ${n} real ${n===1?'entry':'entries'}`,
  },
  de:{
    'sleep-energy':['Schlaf und Energie',''],
    'pace-energy':['Esstempo und Energie',''],
    'lunch-rhythm':['Dein Mittagsrhythmus','Deine letzten Mittagessen zeigen einen wiederkehrenden Rhythmus, auf den du heute achten kannst.'],
    'distraction-fullness':['Essensumfeld und Sättigung',''],
    evidence:(n:number,c:string)=>`${c} · basiert auf ${n} echten ${n===1?'Eintrag':'Einträgen'}`,
  },
  fr:{
    'sleep-energy':['Sommeil et énergie',''],
    'pace-energy':['Rythme des repas et énergie',''],
    'lunch-rhythm':['Ton rythme du déjeuner','Tes derniers déjeuners montrent un rythme qui se répète et mérite ton attention aujourd’hui.'],
    'distraction-fullness':['Contexte du repas et satiété',''],
    evidence:(n:number,c:string)=>`${c} · basé sur ${n} ${n===1?'entrée réelle':'entrées réelles'}`,
  },
  ar:{
    'sleep-energy':['النوم والطاقة',''],
    'pace-energy':['سرعة الأكل والطاقة',''],
    'lunch-rhythm':['إيقاع الغداء','مواعيد الغداء الأخيرة تُظهر إيقاعاً متكرراً يستحق الانتباه اليوم.'],
    'distraction-fullness':['ما كان حاضرًا أثناء الأكل والشبع',''],
    evidence:(n:number,c:string)=>`${c} · مبني على ${n} ${n===1?'إدخال حقيقي':'إدخالات حقيقية'}`,
  },
} as const;

const confidenceLabel=(confidence:CaryPatternInsight['confidence'],language:TodayPriorityLanguage)=>{
  const labels={en:{Signal:'Early signal',Trend:'Growing trend',Pattern:'Repeated pattern'},de:{Signal:'Frühes Signal',Trend:'Zunehmender Trend',Pattern:'Wiederholtes Muster'},fr:{Signal:'Signal précoce',Trend:'Tendance croissante',Pattern:'Schéma répété'},ar:{Signal:'إشارة مبكرة',Trend:'اتجاه يتضح',Pattern:'نمط متكرر'}} as const;
  return labels[language][confidence];
};

export function buildTodayPriorities(moments:FoodMoment[],checkIns:DailyCheckIn[],language:TodayPriorityLanguage,namespace:JourneyNamespace='guest'):TodayPriority[]{
  const copy=COPY[language];
  return buildPatternInsights(moments,checkIns,namespace)
    .filter(insight=>insight.id!=='learning'&&insight.id in copy)
    .slice(0,2)
    .map(insight=>{
      const pair=copy[insight.id as keyof Omit<typeof copy,'evidence'>] as readonly [string,string];
      if(insight.id==='sleep-energy'||insight.mealOutcome){
        const localized=localizePatternInsight(insight,language);
        return {
          id:insight.id,title:pair[0],body:localized.observation,
          evidence:insight.mealOutcome ? mealPairedAnswerBadge[language] : localizePairedEvidenceBadge(language,insight.confidence),
          confidence:insight.confidence,optionalStep:localized.experiment,
        };
      }
      return {id:insight.id,title:pair[0],body:pair[1],evidence:copy.evidence(insight.evidenceCount,confidenceLabel(insight.confidence,language)),confidence:insight.confidence};
    });
}
