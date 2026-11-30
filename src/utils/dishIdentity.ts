import type { FoodMoment } from '../types';
import { getCatalogDish } from './visualMealCatalog';

type DishIdentityInput = Pick<FoodMoment, 'mealSelection'> & { title?: string };

export const normalizedMealTitle = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** A structured choice is evidence only when the user selected a known dish. */
export function dishIdentity(moment: DishIdentityInput, normalize = normalizedMealTitle): string | null {
  if (moment.mealSelection) {
    const dish = getCatalogDish(moment.mealSelection);
    return dish ? `catalog:${dish.id}` : null;
  }
  const key = normalize(moment.title ?? '');
  return key ? `legacy:${key}` : null;
}

export const isRepeatableDish = (moment: DishIdentityInput) =>
  !moment.mealSelection || Boolean(dishIdentity(moment));
