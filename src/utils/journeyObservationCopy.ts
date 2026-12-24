import type { JourneyObservationAnswer, JourneyObservationMoment } from './journeyObservation';

type Locale = 'ar' | 'en';
export const journeyObservationLabels: Record<Locale, Record<JourneyObservationMoment, string>> = {
  en: { 'morning-focus': 'Morning', afternoon: 'Afternoon', homecoming: 'Return', 'evening-routine': 'Evening', 'day-end': 'Day end' },
  ar: { 'morning-focus': 'الصباح', afternoon: 'بعد الظهر', homecoming: 'العودة', 'evening-routine': 'المساء', 'day-end': 'نهاية اليوم' },
};
export const journeyObservationPrompts: Record<Locale, Record<JourneyObservationMoment, string>> = {
  en: { 'morning-focus': 'How was your morning?', afternoon: "What’s happening this afternoon?", homecoming: 'How do you feel at the transition out of your day’s activities?', 'evening-routine': 'What did you do this evening?', 'day-end': 'How do you feel at the end of the day?' },
  ar: { 'morning-focus': 'كيف كان صباحك؟', afternoon: 'ماذا يحدث بعد الظهر؟', homecoming: 'كيف تشعر عند الانتقال من أنشطة يومك؟', 'evening-routine': 'ماذا فعلت هذا المساء؟', 'day-end': 'كيف تشعر في نهاية اليوم؟' },
};
export const journeyAnswerLabels: Record<Locale, Record<JourneyObservationAnswer, string>> = {
  en: { focused:'Focused', 'energy-dropping':'Energy dropping', distracted:'Distracted', pressured:'Under pressure', pause:'Taking a break', 'want-snack':'I feel like a snack', 'want-coffee':'I feel like coffee', continuing:'Keeping going', relaxed:'Relaxed', hungry:'Hungry', exhausted:'Exhausted', unwind:'Unwound', phone:'Used my phone', series:'Watched a show', 'ate-snack':'Ate a snack', satisfied:'Satisfied', okay:'Okay', 'mind-active':'Mind still active' },
  ar: { focused:'مركّز', 'energy-dropping':'طاقتي تنخفض', distracted:'مشتّت', pressured:'تحت ضغط', pause:'أخذ استراحة', 'want-snack':'أرغب في وجبة خفيفة', 'want-coffee':'أرغب في قهوة', continuing:'مواصلة النشاط', relaxed:'مرتاح', hungry:'جائع', exhausted:'مرهق', unwind:'استرخيت', phone:'استخدمت الهاتف', series:'شاهدت مسلسلاً', 'ate-snack':'تناولت وجبة خفيفة', satisfied:'راضٍ', okay:'بخير', 'mind-active':'ذهني ما زال نشطاً' },
};
