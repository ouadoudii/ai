import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FoodCalendarView, resolveJournalFocusedDate } from '../../src/components/FoodCalendarView';
import { LanguageProvider } from '../../src/i18n';
import type { FoodMoment } from '../../src/types';

function render(dates: string[], locale = 'en', selectionOnly = false) {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rhythm_ui_language_v2' ? locale : null });
  const moments: FoodMoment[] = dates.map((date, i) => ({
    id: String(i), date, title: 'Meal', category: 'lunch', time: '12:00',
    location: '', imageUrl: '', tags: [], label: 'Meal', mood: 'satisfied', rating: 5, createdAt: i,
  }));
  return renderToStaticMarkup(<LanguageProvider><FoodCalendarView moments={moments}
    onSelectMoment={() => {}} onOpenAddModal={() => {}} selectionOnly={selectionOnly} /></LanguageProvider>);
}
afterEach(() => vi.unstubAllGlobals());

describe('journal day focus', () => {
  const d1 = '2026-06-01', d2 = '2026-06-02', d3 = '2026-06-03';
  it.each([['en', 'Review this day:', 'ltr'], ['ar', 'راجع هذا اليوم:', 'rtl']])('renders one localized action per valid date, regardless of duplicate entries (%s)', (locale, label, dir) => {
    const html = render([d1,d1,d2,'2026-02-30'], locale);
    expect(html).toContain(`dir="${dir}"`);
    expect(html.match(/data-testid="timeline-review-day-/g)).toHaveLength(2);
    expect(html).toContain(`aria-label="${label}`);
    expect(html).not.toContain('timeline-review-day-2026-02-30');
    expect(html.match(/data-testid="timeline-moment-/g)).toHaveLength(4);
  });
  it('does not expose a focus action with one valid day, invalid days, or in picker', () => {
    expect(render([d1,d1,'2026-02-29','bad'])).not.toContain('timeline-review-day-');
    expect(render([d1,d2], 'en', true)).not.toContain('timeline-review-day-');
  });
  it('keeps a matching selection through sorting and filtering, but clears an absent day or a single-day result', () => {
    expect(resolveJournalFocusedDate(d2,[d1,d2,d3])).toBe(d2);
    expect(resolveJournalFocusedDate(d2,[d3,d2])).toBe(d2);
    expect(resolveJournalFocusedDate(d2,[d1,d3])).toBeNull();
    expect(resolveJournalFocusedDate(d2,[d2])).toBeNull();
    expect(resolveJournalFocusedDate(d2,[d2,d2,'bad'])).toBeNull();
    expect(resolveJournalFocusedDate(d2,[])).toBeNull();
    expect(resolveJournalFocusedDate(d2,[d1,d2],true)).toBeNull();
  });
  it('rejects impossible or malformed selected dates', () => {
    expect(resolveJournalFocusedDate('2026-02-29',[d1,d2,'2026-02-29'])).toBeNull();
    expect(resolveJournalFocusedDate('2026-6-2',[d1,d2,'2026-6-2'])).toBeNull();
    expect(resolveJournalFocusedDate('2024-02-29',[d1,'2024-02-29'])).toBe('2024-02-29');
  });
});
