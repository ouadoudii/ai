import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../src/i18n';
import { TodayHomeView } from '../../src/components/TodayHomeView';
import { FoodCalendarView } from '../../src/components/FoodCalendarView';

const noop = () => undefined;

afterEach(() => vi.unstubAllGlobals());

describe('Today journal shortcut', () => {
  it.each([
    ['ar', 'لحظاتك الأخيرة', 'افتح اليوميات'],
    ['en', 'Your recent moments', 'Open journal'],
  ])('renders a named, native button with the empty recent moments in %s', (locale, recent, label) => {
    vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rhythm_ui_language_v2' ? locale : null });
    const html = renderToStaticMarkup(
      <LanguageProvider>
        <TodayHomeView moments={[]} checkIns={[]} onOpenAddModal={noop}
          onOpenSnack={noop} onOpenCheckInModal={noop} onSelectMoment={noop}
          onNavigateToCoach={noop} onNavigateToTypeAnalysis={noop} onNavigateToTimeline={noop} />
      </LanguageProvider>,
    );
    const button = html.match(/<button type="button" data-testid="today-open-journal"[^>]*>[\s\S]+?<\/button>/)?.[0];
    expect(button).toContain(`<span>${label}</span>`);
    expect(button).toContain('aria-hidden="true"');
    expect(html.indexOf(recent)).toBeLessThan(html.indexOf('data-testid="today-open-journal"'));
  });

  it('allows programmatic focus on the existing heading without a tab stop', () => {
    const html = renderToStaticMarkup(
      <FoodCalendarView moments={[]} onOpenAddModal={noop} onSelectMoment={noop} />,
    );
    expect(html).toMatch(/<h2 data-testid="timeline-heading" tabindex="-1"[^>]*>[\s\S]+?اليوميات والتسلسل الزمني<\/span><\/h2>/);
    expect(html).toContain('data-testid="timeline-empty-journal"');
  });
});
