import type { AppLanguage } from '../i18n';
import type { FoodMoment } from '../types';

const copy = {
  en: { unspecified: 'Not specified', label: 'Meal location (optional)', home: 'At home', away: 'Away from home' },
  de: { unspecified: 'Nicht angegeben', label: 'Ort der Mahlzeit (optional)', home: 'Zu Hause', away: 'Außer Haus' },
  fr: { unspecified: 'Non précisé', label: 'Lieu du repas (facultatif)', home: 'À la maison', away: 'Hors de chez soi' },
  ar: { unspecified: 'غير محدد', label: 'مكان الوجبة (اختياري)', home: 'في المنزل', away: 'خارج المنزل' },
} satisfies Record<AppLanguage, Record<'unspecified'|'label'|'home'|'away', string>>;

const normalize = (location: string) => location.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const placeholders = new Set(Object.values(copy).map(value => normalize(value.unspecified)));

export function getKnownMealLocation(location: string | undefined): string | undefined {
  if (typeof location !== 'string') return undefined;
  const key = normalize(location);
  return key && !placeholders.has(key) ? location : undefined;
}

export const mealLocationCopy = (language: AppLanguage) => copy[language];

export const displayMealLocation = (location: string | undefined, language: AppLanguage) =>
  getKnownMealLocation(location) ?? copy[language].unspecified;

export type MealLocationChoice =
  | { type: 'category'; category: 'home' | 'away' }
  | { type: 'suggested'; location: string };

type LocationFields = Pick<FoodMoment, 'location' | 'locationCategory'>;

export function resolveMealCaptureLocation(
  editing: LocationFields | null | undefined,
  choice: MealLocationChoice | null,
  language: AppLanguage,
): LocationFields {
  // A title, note or image edit is not a location edit, including legacy data.
  if (editing) return { location: editing.location, locationCategory: editing.locationCategory };
  if (choice?.type === 'category') return { location: copy[language][choice.category], locationCategory: choice.category };
  return { location: choice?.type === 'suggested' ? getKnownMealLocation(choice.location) ?? '' : '' };
}

export function summarizeMealLocations(moments: LocationFields[]) {
  let home = 0, away = 0;
  for (const moment of moments) {
    if (!getKnownMealLocation(moment.location)) continue;
    if (moment.locationCategory === 'home') home++;
    if (moment.locationCategory === 'away' || moment.locationCategory === 'restaurant' || moment.locationCategory === 'cafe' || moment.locationCategory === 'travel' || moment.locationCategory === 'takeaway') away++;
  }
  return { home, away, unknown: moments.length - home - away };
}
