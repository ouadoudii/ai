import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VisualMealToday } from '../../../src/components/VisualMealToday';
import type { JourneyMode } from '../../../src/utils/guestDayJourney';
import type { DailyCheckIn, FoodMoment } from '../../../src/types';

vi.mock('../../../src/i18n', () => ({ useLanguage: () => ({ language: 'en' }) }));
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 10, 20, 13)); });
afterEach(() => vi.useRealTimers());

const noop = () => {};
const renderToday = (moments: FoodMoment[] = [], checkIns: DailyCheckIn[] = [], recordedMoments = moments, journeyMode: JourneyMode = 'standard') =>
  renderToStaticMarkup(<VisualMealToday moments={moments} recordedMoments={recordedMoments} checkIns={checkIns} journeyMode={journeyMode} isCurrentJourneyMode={()=>true} onJourneyMode={noop} onCapture={noop}
    onReviewToday={()=>false} onCheckIn={noop} onJourneyCheckIn={noop} onJourneyObservation={noop} onDiscoveries={noop} onJournal={noop} onSelectMoment={noop} onRepeatMeal={noop} />);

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
  it('presents three explicit choices but only valid raw recorded-category evidence', () => {
    const date = '2026-11-20';
    const records: FoodMoment[] = [
      { ...meal('moment-12', date), category: 'breakfast' },
      { ...meal('yesterday', '2026-11-19'), category: 'breakfast' },
      { ...meal('blank', date), title: '  ', category: 'breakfast' },
      { ...meal('bad-catalog', date), category: 'breakfast', mealSelection: { kind: 'catalog', id: 'unknown' as never } },
      { ...meal('meal-no-category', date), category: 'meal' },
      { ...meal('lunch-real', date), category: 'lunch' },
      { ...meal('future', '2026-11-21'), category: 'dinner' },
      { ...meal('duplicate', date), category: 'breakfast' },
      { ...meal('duplicate', '2026-11-19'), category: 'breakfast' },
      { ...meal('badclock', date), category: 'breakfast', time: '99:99' },
      { ...meal('invalid-date', '2026-11-40'), category: 'dinner' },
      { ...meal('blank-snack', date), title: '', category: 'snack' },
    ];
    const formatted = records.map(row => ({ ...row, title: row.title || 'Display fallback' }));
    const page = renderToday(formatted, [], records);
    expect(page).toContain('data-testid="guest-meal-breakfast" data-recorded="false"');
    expect(page).toContain('data-testid="guest-meal-lunch" data-recorded="true"');
    expect(page).toContain('data-testid="guest-meal-dinner" data-recorded="false"');
    expect(page).not.toContain('guest-meal-snack');
    const withSnack = renderToday([...records, { ...meal('real-snack', date), category: 'snack' }]);
    expect(withSnack).toContain('data-testid="guest-meal-snack" data-recorded="true"');
  });

  it('renders nine daily actions plus two separately labelled energy actions, time bounds and add-another copy', () => {
    const page = renderToday([{...meal('real-lunch', '2026-11-20'), category:'lunch'}]);
    expect(page.match(/data-testid="journey-select-/g)).toHaveLength(11);
    expect(page.match(/data-journey-observation=/g)).toHaveLength(5);
    expect(page).toContain('Midday energy: Not recorded · Open answers');
    expect(page).toContain('Evening energy: Later · 18:00–23:59');
    expect(page).toContain('Lunch: Recorded · Add another');
    expect(page).toContain('Review recorded answers in your journal.');
  });

  it('renders only the three primary Express moments and retains independently available energy and meals', () => {
    const page = renderToday([], [], [], 'express');
    expect(page).toContain('data-journey-mode="express"');
    expect(page).toContain('data-testid="journey-mode-express" aria-pressed="true"');
    expect(page).toContain('data-testid="journey-mode-standard" aria-pressed="false"');
    expect(page.match(/data-testid="journey-select-/g)).toHaveLength(5);
    for(const id of ['sleep','afternoon','day-end','midday','evening']) expect(page).toContain(`data-testid="journey-select-${id}"`);
    for(const id of ['breakfast','lunch','dinner','morning-focus','homecoming','evening-routine']) expect(page).not.toContain(`data-testid="journey-select-${id}"`);
    for(const id of ['breakfast','lunch','dinner']) expect(page).toContain(`data-testid="guest-meal-${id}"`);
    expect(page).toContain('data-testid="today-visual-check-in"');
    expect(page).toContain('data-testid="today-visual-journal"');
  });

  it('only offers the today review with real raw evidence for this day', () => {
    const date = '2026-11-20';
    const invalid = [meal('moment-1', date), meal('earlier', '2026-11-19'), meal('later', '2026-11-21'),
      meal('dup', date), meal('dup', '2026-11-19'), { ...meal('blank', date), title: '' }];
    const localized = invalid.map(row => ({ ...row, title: row.title || 'Display-only title' }));
    expect(renderToday(localized, [], invalid)).not.toContain('guest-today-review');
    expect(renderToday([...invalid, meal('real', date)])).toContain('guest-today-review');
    const observed: DailyCheckIn = { id: 'visual-checkin:' + date + ':morning', date, timeOfDay: 'morning', time: '',
      createdAt: 1, wellbeing: {}, sleep: { wakeFeeling: 'normal' }, visualObservedAt: { 'sleep.wakeFeeling': 10 } };
    expect(renderToday([], [observed])).toContain('Review today’s entries');
    expect(renderToday([], [{...observed, id:'legacy'}])).not.toContain('guest-today-review');
  });

});
