import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FoodCalendarView } from '../../src/components/FoodCalendarView';
import { LanguageProvider } from '../../src/i18n';
import type { FoodMoment } from '../../src/types';

const noop = () => undefined;
const meal = (date: string, index: number): FoodMoment => ({
  date, id: `meal-${index}`, title: 'Harira', category: 'lunch', time: '13:00',
  label: 'Meal', location: '', imageUrl: '', rating: 5, mood: 'satisfied', tags: [], createdAt: index,
});

function render(dates: string[], selectionOnly = false, locale = 'en') {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rhythm_ui_language_v2' ? locale : null });
  return renderToStaticMarkup(<LanguageProvider><FoodCalendarView
    moments={dates.map(meal)} selectionOnly={selectionOnly} onSelectMoment={noop} onOpenAddModal={noop}
  /></LanguageProvider>);
}
function links(html: string, label: string) {
  const panel = html.split(`role="group" aria-label="${label}"`)[1]?.split('data-testid="moments-timeline"')[0];
  return panel?.match(/<button type="button"[^>]*>/g)?.length ?? 0;
}
afterEach(() => vi.unstubAllGlobals());

describe('journal day jumps', () => {
  it.each([
    ['en', 'Jump to a day', 'ltr'],
    ['ar', 'انتقل إلى يوم', 'rtl'],
  ])('renders at most five localized actions and programmatic heading targets in %s', (locale, label, dir) => {
    const html = render(['2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06', '2026-09-07', '2026-09-07'], false, locale);
    expect(html).toContain(`dir="${dir}"`);
    expect(links(html, label)).toBe(5);
    expect(html.match(/<h3 tabindex="-1"/g)).toHaveLength(5);
    expect(html.match(/data-testid="timeline-moment-/g)).toHaveLength(7);
  });
  it('does not offer a false additional day for duplicate, impossible or malformed dates', () => {
    const html = render(['2026-09-07', '2026-09-07', '2026-02-29', '2026-9-08', 'no-date']);
    expect(links(html, 'Jump to a day')).toBe(0);
    expect(html).not.toContain('<h3 tabindex="-1"');
    expect(html.match(/data-testid="timeline-moment-/g)).toHaveLength(5);
  });
  it('does not add controls or heading focus targets for the photo-first selection archive', () => {
    const html = render(['2026-09-07', '2026-09-08'], true);
    expect(links(html, 'Jump to a day')).toBe(0);
    expect(html).not.toContain('<h3 tabindex="-1"');
    expect(html.match(/data-visual-moment-id="meal-/g)).toHaveLength(2);
  });
});
