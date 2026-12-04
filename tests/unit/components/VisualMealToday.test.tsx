import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { VisualMealToday } from '../../../src/components/VisualMealToday';
import type { DailyCheckIn, FoodMoment } from '../../../src/types';

vi.mock('../../../src/i18n', () => ({ useLanguage: () => ({ language: 'en' }) }));
vi.mock('../../../src/utils/useLocalNow', () => ({ useLocalNow: () => new Date(2026, 10, 20, 13) }));

const noop = () => {};
const renderToday = (moments: FoodMoment[] = [], checkIns: DailyCheckIn[] = []) =>
  renderToStaticMarkup(<VisualMealToday moments={moments} checkIns={checkIns} onCapture={noop}
    onCheckIn={noop} onDiscoveries={noop} onJournal={noop} onSelectMoment={noop} onRepeatMeal={noop} />);

const meal = (id: string, date: string) => ({
  id, date, title: id, category: 'meal', label: '', time: '', location: '', imageUrl: '', tags: [], createdAt: 1,
}) satisfies FoodMoment;

describe('picture-first Today', () => {
  it('orders meal capture, check-in and discoveries before optional journal content', () => {
    const page = renderToday();
    const controls = ['today-visual-meal', 'today-visual-check-in', 'today-visual-discoveries', 'today-visual-journal'];
    expect(controls.map(id => page.indexOf(`data-testid="${id}"`))).toEqual(
      controls.map(id => page.indexOf(`data-testid="${id}"`)).sort((a, b) => a - b),
    );
    for (const control of controls) expect(page).toContain(`data-testid="${control}"`);
    expect(page).toContain('Helpful insights');
    expect(page).toContain('Start with one meal.');
    expect(page).not.toContain('meal-day-coverage');
  });

  it('does not count demo meals, but retains the separate coverage view for actual dates', () => {
    const demo = meal('moment-12', '2026-11-20');
    const older = meal('real-older', '2026-11-19');
    const latest = meal('real-latest', '2026-11-20');
    expect(renderToday([demo, older])).not.toContain('meal-day-coverage');
    const page = renderToday([demo, older, latest]);
    expect(page).toContain('meal-day-coverage');
    expect(page).toContain('2 of the last 7 days');
    expect(page).not.toContain('moment-12');
  });
});
