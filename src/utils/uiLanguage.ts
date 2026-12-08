export const UI_LANGUAGE_KEY = 'rhythm_ui_language_v2';
const LEGACY_LANGUAGE_KEY = 'rhythm_language_v1';
const CARY_LANGUAGE_KEY = 'cary_app_lang';
export type UiLanguage = 'ar' | 'en';

export const isUiLanguage = (value: unknown): value is UiLanguage => value === 'ar' || value === 'en';

function readPreference(storage: Pick<Storage, 'getItem'>): string | null {
  return storage.getItem(UI_LANGUAGE_KEY)
    || storage.getItem(LEGACY_LANGUAGE_KEY)
    || storage.getItem(CARY_LANGUAGE_KEY)
    || null;
}

export function readUiLanguage(storage?: Pick<Storage, 'getItem'>): UiLanguage {
  try {
    const saved = readPreference(storage ?? localStorage);
    return saved === 'ar' || saved === null ? 'ar' : 'en';
  } catch {
    return 'ar';
  }
}

export function migrateUiLanguage(storage?: Pick<Storage, 'getItem' | 'setItem'>): void {
  try {
    const preferences = storage ?? localStorage;
    if (isUiLanguage(preferences.getItem(UI_LANGUAGE_KEY))) return;
    const saved = readPreference(preferences);
    if (saved !== null) preferences.setItem(UI_LANGUAGE_KEY, saved === 'ar' ? 'ar' : 'en');
  } catch {
    // The app can still resolve the original preference if persistence fails.
  }
}

export const getUiLanguage = () => readUiLanguage();

export const uiDirection = (language: UiLanguage) => language === 'en' ? 'ltr' : 'rtl';
