import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../src/types';
import { LanguageProvider } from '../../src/i18n';
import { NutritionTypeAnalysisView } from '../../src/components/NutritionTypeAnalysisView';

const meal: FoodMoment = {
  id: 'real-meal', date: '2026-04-10', title: 'Harira', time: '12:00',
  label: '', category: 'lunch', location: '', imageUrl: '', tags: [], createdAt: 1,
};
const checkIns: DailyCheckIn[] = [
  { id: 'user-checkin-overlap', date: meal.date, time: '12:00', timeOfDay: 'midday', wellbeing: { energyLevel: 2 }, createdAt: 1 },
  { id: 'voice-checkin-edited', date: '2026-04-11', time: '12:00', timeOfDay: 'midday', wellbeing: { energyLevel: 3 }, voiceExplicitFields: [], createdAt: 1 },
  { id: 'user-checkin-other', date: '2026-04-12', time: '12:00', timeOfDay: 'midday', wellbeing: { energyLevel: 4 }, createdAt: 1 },
];
const noop = () => undefined;
function render(locale: 'ar' | 'en', moments: FoodMoment[], recordedMoments = moments) {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rhythm_ui_language_v2' ? locale : null });
  return renderToStaticMarkup(<LanguageProvider><NutritionTypeAnalysisView
    moments={moments} recordedMoments={recordedMoments} checkIns={checkIns} onOpenCheckIn={noop} onOpenAddMoment={noop}
  /></LanguageProvider>);
}
afterEach(() => vi.unstubAllGlobals());

describe('meal-day badge scope', () => {
  it.each([
    ['en', 'No days with recorded meals yet', 'Days with recorded meals: 1'],
    ['ar', 'لا توجد أيام سُجّلت فيها وجبات بعد', 'أيام سُجّلت فيها وجبات: 1'],
  ] as const)('labels only meal days, with check-in-only and overlapping dates in %s', (locale, empty, one) => {
    expect(render(locale, [])).toContain(empty);
    expect(render(locale, [meal])).toContain(one);
    const fallback: FoodMoment = { ...meal, title: 'Meal with my photo', mealSelection: { kind: 'own-photo' } };
    expect(render(locale, [fallback], [{ ...fallback, title: ' ' }])).toContain(empty);
  });
});
