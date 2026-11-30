import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FoodMoment } from '../../../src/types';
import { FoodCalendarView, shouldOfferFullJournal } from '../../../src/components/FoodCalendarView';

vi.mock('../../../src/i18n', () => ({ useLanguage: () => ({ language: 'ar' }) }));

const meal: FoodMoment = {
  id: 'harira', title: 'حريرة Harira', label: 'عشاء', category: 'dinner',
  date: '2026-09-30', time: '19:00', location: 'الرباط',
  locationCategory: 'home', imageUrl: '', rating: 5, mood: 'comfort',
  tags: ['Darija'], nutrition: { calories: 860 }, createdAt: 1,
};

const render = (moments: FoodMoment[]) => renderToStaticMarkup(
  <FoodCalendarView moments={moments} onSelectMoment={() => {}} onOpenAddModal={() => {}} />,
);

describe('calm Arabic meal journal', () => {
  it('preserves real mixed-script meal history without unrequested calorie or rating scoreboards', () => {
    const html = render([meal]);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('حريرة Harira');
    expect(html).toContain('data-testid="timeline-moment-harira"');
    expect(html).toContain('aria-label="طعام مريح"');
    expect(html).not.toMatch(/kcal|lucide-flame|lucide-star|~860/);
    expect(html).not.toContain('>5</span>');
    expect(meal.nutrition?.calories).toBe(860);
    expect(meal.rating).toBe(5);
  });

  it('invites a first entry gently instead of showing an empty, judgmental screen', () => {
    const html = render([]);
    expect(html).toContain('data-testid="timeline-empty-journal"');
    expect(html).toContain('يومياتك هنا متى أحببت');
    expect(html).toContain('سجّل وجبة حين يناسبك');
    expect(html).toContain('إضافة تدوينة');
    expect(html).not.toMatch(/فشل|عقوبة|خسرت|أيام متتالية|kcal/);
  });
});

describe('Arabic journal date-range empty state', () => {
  it('distinguishes older saved entries from a genuinely empty journal', () => {
    expect(shouldOfferFullJournal(1, 0, '7d', 'all', '', 'all')).toBe(true);
    expect(shouldOfferFullJournal(1, 0, '30d', 'all', '', 'all')).toBe(true);
    expect(shouldOfferFullJournal(0, 0, '7d', 'all', '', 'all')).toBe(false);
    expect(shouldOfferFullJournal(1, 1, '7d', 'all', '', 'all')).toBe(false);
    expect(shouldOfferFullJournal(1, 0, 'all', 'all', '', 'all')).toBe(false);
  });

  it('keeps search, favorites and category empty states distinct', () => {
    expect(shouldOfferFullJournal(1, 0, '7d', 'all', 'harira', 'all')).toBe(false);
    expect(shouldOfferFullJournal(1, 0, '7d', 'favorites', '', 'all')).toBe(false);
    expect(shouldOfferFullJournal(1, 0, '7d', 'all', '', 'dinner')).toBe(false);
  });

  it('keeps an unfiltered journal neutral without suggesting lost or failed progress', () => {
    const html = render([meal]);
    expect(html).not.toContain('data-testid="timeline-range-empty"');
    expect(html).not.toMatch(/فشل|عقوبة|خسرت|أيام متتالية/);
  });
});
