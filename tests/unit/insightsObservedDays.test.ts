import { describe, expect, it } from 'vitest';
import type { FoodMoment, MealSelection } from '../../src/types';
import { countInsightsObservedDays } from '../../src/utils/insightsObservedDays';

const meal = (id: string, date: string, title = 'Harira'): FoodMoment => ({
  id, date, title, time: '23:59', label: 'Meal', category: 'dinner',
  location: '', imageUrl: '', tags: [], createdAt: 1,
});
const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6pooooA//2Q==';

describe('distinct days with recorded meals in discoveries', () => {
  it('returns zero for no meals rather than a synthetic day', () => {
    expect(countInsightsObservedDays([])).toBe(0);
  });

  it('deduplicates recorded meal dates, excludes demos and uses calendar keys without date rollover', () => {
    const meals = [
      meal('real-1', '2024-02-29'), meal('real-2', '2024-02-29'),
      meal('real-3', '2024-03-02'), meal('moment-2', '2024-03-04'),
      meal('real-4', '2023-02-29'), meal('real-5', '2024-2-29'),
      meal('real-6', '2024-03-03T23:00:00Z'), meal('empty', '2024-03-09', ' '),
    ];
    const before = JSON.stringify(meals);
    expect(countInsightsObservedDays(meals)).toBe(2);
    expect(JSON.stringify(meals)).toBe(before);
  });

  it('counts valid catalog, free/unlisted, photo and legacy meals, not malformed selections', () => {
    const valid = [
      meal('legacy', '2026-05-01'),
      { ...meal('catalog', '2026-05-02', 'Shakshuka'), mealSelection: { kind: 'catalog', id: 'shakshuka' } },
      { ...meal('unlisted', '2026-05-03', 'Another meal'), mealSelection: { kind: 'unlisted' } },
      { ...meal('photo', '2026-05-04', 'Meal with my photo'), mealSelection: { kind: 'own-photo' }, imageUrl: tinyJpeg },
    ] as FoodMoment[];
    const malformed = [
      { ...meal('unknown-dish', '2026-05-05', ' '), mealSelection: { kind: 'catalog', id: 'no-such-dish' } },
      { ...meal('missing-id', '2026-05-06'), mealSelection: { kind: 'catalog' } },
      { ...meal('missing-kind', '2026-05-07', ' '), mealSelection: {} },
      { ...meal('unknown-kind', '2026-05-08'), mealSelection: { kind: 'synthetic' } },
      { ...meal('empty-photo', '2026-05-09', ' '), mealSelection: { kind: 'own-photo' } },
      { ...meal('invalid-photo', '2026-05-10', ' '), mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,not-a-jpeg' },
      { ...meal('legacy-empty', '2026-05-11', ' ') },
      { ...meal('truthy-string', '2026-05-12'), mealSelection: 'catalog' },
      { ...meal('photo-truncated', '2026-05-13', ' '), mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,/9j/AA==' },
      { ...meal('photo-malformed-length', '2026-05-14', ' '), mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,/9j/AA=' },
      { ...meal('marker-only', '2026-05-15', ' '), mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,/9j/2Q==' },
      { ...meal('blank-catalog', '2026-05-16', ' '), mealSelection: { kind: 'catalog', id: 'shakshuka' } },
      { ...meal('blank-unlisted', '2026-05-17', ' '), mealSelection: { kind: 'unlisted' } },
      { ...meal('blank-real-photo', '2026-05-18', ' '), mealSelection: { kind: 'own-photo' }, imageUrl: tinyJpeg },
    ].map(row => ({ ...row, mealSelection: row.mealSelection as MealSelection })) as FoodMoment[];
    expect(countInsightsObservedDays(valid)).toBe(4);
    expect(countInsightsObservedDays(malformed)).toBe(0);
    expect(countInsightsObservedDays([...valid, ...malformed])).toBe(4);
  });

  it('does not discard a titled recorded meal because its optional picture is damaged', () => {
    expect(countInsightsObservedDays([
      { ...meal('legacy-damaged', '2026-05-01', 'Harira'), imageUrl: 'broken' },
      { ...meal('photo-damaged', '2026-05-02', 'Meal with my photo'), mealSelection: { kind: 'own-photo' }, imageUrl: 'broken' },
      { ...meal('catalog-titled', '2026-05-03', 'Shakshuka'), mealSelection: { kind: 'catalog', id: 'shakshuka' }, imageUrl: '' },
    ])).toBe(3);
  });

  it('derives the count anew upon changes and keeps a day with other recorded meals', () => {
    const meals = [meal('a', '2026-03-01'), meal('b', '2026-03-01'), meal('c', '2026-03-02')];
    expect(countInsightsObservedDays(meals)).toBe(2);
    expect(countInsightsObservedDays(meals.slice(1))).toBe(2);
    expect(countInsightsObservedDays(meals.slice(2))).toBe(1);
    expect(countInsightsObservedDays([])).toBe(0);
  });
});
