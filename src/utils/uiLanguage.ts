export const UI_LANGUAGE_KEY = 'rhythm_ui_language_v2';
export type UiLanguage = 'ar' | 'en';

export const isUiLanguage = (value: unknown): value is UiLanguage => value === 'ar' || value === 'en';

export function readUiLanguage(storage?: Pick<Storage, 'getItem'>): UiLanguage {
  try { return (storage ?? localStorage).getItem(UI_LANGUAGE_KEY) === 'en' ? 'en' : 'ar'; }
  catch { return 'ar'; }
}

export const getUiLanguage = () => readUiLanguage();

export const uiDirection = (language: UiLanguage) => language === 'en' ? 'ltr' : 'rtl';
