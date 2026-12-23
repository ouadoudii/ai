import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TodayHomeView } from '../../src/components/TodayHomeView';
import { LanguageProvider } from '../../src/i18n';
import type { DailyCheckIn, FoodMoment, TimeOfDayPhase } from '../../src/types';

const today = '2026-12-09';
const check = (timeOfDay: TimeOfDayPhase, id = timeOfDay as string, date = today): DailyCheckIn => ({
  id, date, time: '12:00', timeOfDay, wellbeing: {}, createdAt: 1,
});
const snack = {
  id: 'snack-only', date: today, time: '10:00', category: 'snack', title: 'Apple',
  imageUrl: '', notes: '', tags: [], createdAt: 1,
} as FoodMoment;
const noop = () => undefined;
function progress(checkIns: DailyCheckIn[], moments: FoodMoment[] = []) {
  const html = renderToStaticMarkup(
    <LanguageProvider>
      <TodayHomeView moments={moments} checkIns={checkIns} onOpenAddModal={noop}
        onOpenSnack={noop} onOpenCheckInModal={noop} onSelectMoment={noop}
        onNavigateToCoach={noop} onNavigateToTypeAnalysis={noop} onNavigateToTimeline={noop}/>
    </LanguageProvider>,
  );
  const section = html.match(/data-testid="today-phase-progress"[\s\S]+?<\/ol><\/div>/)?.[0];
  expect(section).toBeDefined();
  return section!;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 9, 13));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Today phase progress', () => {
  it('has three uncompleted markers despite demo, previous day and snack records', () => {
    const section = progress([check('morning', 'checkin-12'), check('midday', 'yesterday', '2026-12-08')], [snack]);
    expect(section).toContain('٠ من ٣ تسجيلات');
    expect(section.match(/data-completed="false"/g)).toHaveLength(3);
    expect(section).not.toMatch(/<button|<a |tabindex=|lucide-check/);
  });

  it('counts only one completed phase when there are duplicate check-ins', () => {
    const section = progress([check('midday', 'first'), check('midday', 'second')]);
    expect(section).toContain('١ من ٣ تسجيلات');
    expect(section).toContain('data-phase="midday" data-completed="true"');
    expect(section.match(/lucide-check/g)).toHaveLength(1);
  });

  it('counts all three independently and preserves their chronological marker order', () => {
    const section = progress([check('evening'), check('morning'), check('midday')]);
    expect(section).toContain('٣ من ٣ تسجيلات');
    expect([...section.matchAll(/data-phase="([^"]+)" data-completed="true"/g)].map(match => match[1]))
      .toEqual(['morning', 'midday', 'evening']);
    expect(section.match(/lucide-check/g)).toHaveLength(3);
  });
});
