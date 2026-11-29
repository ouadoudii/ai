import type { FoodMoment, MealFullness, MealSelection } from '../types';
import shakshuka from '../assets/dish-photos/shakshuka.webp?inline';
import couscous from '../assets/dish-photos/vegetable-couscous.webp?inline';
import falafel from '../assets/dish-photos/falafel-plate.webp?inline';
import pasta from '../assets/dish-photos/tomato-pasta.webp?inline';

export const dishPhotos = [
  { id: 'shakshuka', ar: 'شكشوكة', en: 'Shakshuka', imageUrl: shakshuka },
  { id: 'vegetable-couscous', ar: 'كسكس بالخضار', en: 'Vegetable couscous', imageUrl: couscous },
  { id: 'falafel-plate', ar: 'طبق فلافل', en: 'Falafel plate', imageUrl: falafel },
  { id: 'tomato-pasta', ar: 'معكرونة بصلصة الطماطم', en: 'Pasta with tomato sauce', imageUrl: pasta },
] as const;

export const getCatalogDish = (selection?: MealSelection) =>
  selection?.kind === 'catalog' ? dishPhotos.find(dish => dish.id === selection.id) : undefined;

export const unlistedMealTitle = { ar: 'وجبة أخرى', en: 'Another meal' };
// The initial app already contains these small bundled images. History stores
// only the explicit catalog ID, never four copies of bundled photo bytes.
export const visualMealImage = (moment: Pick<FoodMoment, 'imageUrl' | 'mealSelection'>) =>
  getCatalogDish(moment.mealSelection)?.imageUrl ?? moment.imageUrl;

export const photoMealTitle = { ar: 'وجبة بصورتي', en: 'Meal with my photo' };
export const visualMealTitle = (moment: Pick<FoodMoment, 'title' | 'mealSelection'>, language: string) => {
  const locale = language === 'ar' ? 'ar' : 'en';
  if (moment.mealSelection?.kind === 'own-photo') return photoMealTitle[locale];
  if (moment.mealSelection?.kind === 'unlisted') return unlistedMealTitle[locale];
  return getCatalogDish(moment.mealSelection)?.[locale] ?? moment.title;
};


export const mealFullnessLabels = {
  ar: { 'not-full': 'لم أشبع', 'comfortably-full': 'شعرت بشبع مريح', 'very-full': 'شعرت بشبع شديد' },
  en: { 'not-full': 'Not full', 'comfortably-full': 'Comfortably full', 'very-full': 'Very full' },
} satisfies Record<'ar' | 'en', Record<MealFullness, string>>;
