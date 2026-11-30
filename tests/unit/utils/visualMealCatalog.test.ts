import { describe, expect, it } from 'vitest';
import { dishPhotos, visualMealImage, visualMealTitle } from '../../../src/utils/visualMealCatalog';

describe('visual meal records preserve stable choice and original text', () => {
  it('localizes only known explicit meal identifiers', () => {
    const selected = { title: 'شكشوكة', mealSelection: { kind: 'catalog' as const, id: 'shakshuka' } };
    expect(visualMealTitle(selected, 'en')).toBe('Shakshuka');
    expect(visualMealTitle(selected, 'ar')).toBe(selected.title);
    expect(visualMealTitle({ ...selected, mealSelection: { kind: 'catalog', id: 'historical' } }, 'en')).toBe(selected.title);
    for (const locale of ['ar', 'en']) {
      expect(visualMealTitle({ title: 'طاجين Alba café' }, locale)).toBe('طاجين Alba café');
    }
  });

  it('does not guess a dish for a personal photo or an unlisted meal', () => {
    expect(visualMealTitle({ title: '', mealSelection: { kind: 'own-photo' } }, 'en')).toBe('Meal with my photo');
    expect(visualMealTitle({ title: '', mealSelection: { kind: 'unlisted' } }, 'ar')).toBe('وجبة أخرى');
  });

  it('resolves known stock photos locally without duplicating assets in storage', () => {
    const selection = { kind: 'catalog' as const, id: 'shakshuka' };
    expect(visualMealImage({ imageUrl: '', mealSelection: selection })).toBe(dishPhotos[0].imageUrl);
    const old = '/local/legacy-photo.webp';
    expect(visualMealImage({ imageUrl: old })).toBe(old);
    expect(visualMealImage({ imageUrl: old, mealSelection: { ...selection, id: 'unknown' } })).toBe(old);
  });

  it('has unique, locally bundled and consistently labeled prepared dish choices', () => {
    expect(new Set(dishPhotos.map(dish => dish.id)).size).toBe(dishPhotos.length);
    expect(new Set(dishPhotos.map(dish => dish.imageUrl)).size).toBe(dishPhotos.length);
    for (const dish of dishPhotos) {
      expect(dish.imageUrl).toMatch(/^data:image\/webp;base64,/);
      expect(dish.ar).toMatch(/\p{Script=Arabic}/u);
      expect(dish.en).toMatch(/[a-zA-Z]/);
    }
  });
});
