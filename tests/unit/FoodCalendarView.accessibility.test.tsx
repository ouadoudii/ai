import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { FoodCalendarView } from '../../src/components/FoodCalendarView';

const moment = {
  id: 'keyboard-meal',
  title: 'بيض مسلوق',
  category: 'breakfast',
  date: '2026-09-30',
  time: '08:15',
  location: 'Home',
  locationCategory: 'home',
  imageUrl: '',
  rating: 4,
  mood: 'satisfied',
  tags: [],
  createdAt: 1,
};

describe('FoodCalendarView timeline accessibility', () => {
  it('renders each meal row as a native button with a stable test id', () => {
    const html = renderToStaticMarkup(
      <FoodCalendarView
        moments={[moment as any]}
        onSelectMoment={vi.fn()}
        onOpenAddModal={vi.fn()}
      />,
    );

    expect(html).toContain('<button type="button" data-testid="timeline-moment-keyboard-meal"');
    expect(html).toContain('بيض مسلوق');
  });

  it('labels an absent clock time instead of rendering a blank time', () => {
    const html = renderToStaticMarkup(
      <FoodCalendarView
        moments={[{ ...moment, id: 'untimed-meal', time: '' } as any]}
        onSelectMoment={vi.fn()}
        onOpenAddModal={vi.fn()}
      />,
    );

    expect(html).toContain('الوقت غير معروف');
    expect(html).not.toContain('undefined');
  });
});

describe('guest history direct cards', () => {
  it('only exposes five newest actual recorded days, retains full picker and has no regular-mode cards', () => {
    const moments = [
      ...Array.from({ length: 7 }, (_, index) => ({ ...moment, id: `actual-${index}`, date: `2025-01-0${index + 1}` })),
      { ...moment, id: 'actual-second', date: '2025-01-07' },
      { ...moment, id: 'future', date: '2999-01-01' },
      { ...moment, id: 'invalid', date: '2025-02-30' },
      { ...moment, id: 'moment-1', date: '2025-02-01' },
      { ...moment, id: 'duplicate', date: '2025-02-02' },
      { ...moment, id: 'duplicate', date: '2025-02-03' },
    ] as any[];
    const props = { moments, onSelectMoment: vi.fn(), onOpenAddModal: vi.fn() };
    const html = renderToStaticMarkup(<FoodCalendarView {...props} selectionOnly />);
    expect([...html.matchAll(/data-testid="guest-history-card-([^"]+)"/g)].map(match => match[1])).toEqual(['2025-01-07','2025-01-06','2025-01-05','2025-01-04','2025-01-03']);
    expect([...html.matchAll(/<option value="(2025-01-\d\d)"/g)].map(match => match[1])).toEqual(['2025-01-07','2025-01-06','2025-01-05','2025-01-04','2025-01-03','2025-01-02','2025-01-01']);
    expect(renderToStaticMarkup(<FoodCalendarView {...props} />)).not.toContain('guest-history-card-');
    expect(renderToStaticMarkup(<FoodCalendarView {...props} moments={[]} selectionOnly />)).not.toContain('guest-history-cards');
    expect(renderToStaticMarkup(<FoodCalendarView {...props} moments={moments.slice(0,1)} selectionOnly />)).toContain('guest-history-card-2025-01-01');
  });
});
