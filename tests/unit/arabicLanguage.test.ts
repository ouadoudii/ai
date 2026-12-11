import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { UI_LANGUAGE_KEY, migrateUiLanguage, readUiLanguage } from '../../src/utils/uiLanguage';
import { isSupportedUiLanguage, LanguageProvider, useLanguage } from '../../src/i18n';

function makeStorage(values: Record<string, string> = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
  };
}

describe('bilingual language initialization', () => {
  it.each(['ar', 'en', 'fr', 'de', 'fr-FR', 'unknown'])('resolves and persists legacy locale %s', saved => {
    for (const key of ['rhythm_language_v1', 'cary_app_lang']) {
      const storage = makeStorage({ [key]: saved, journal: 'Café مع خبز' });
      const expected = saved === 'ar' ? 'ar' : 'en';
      expect(readUiLanguage(storage)).toBe(expected);
      migrateUiLanguage(storage);
      migrateUiLanguage(storage);
      expect(readUiLanguage(storage)).toBe(expected);
      expect(storage.setItem.mock.calls).toEqual([[UI_LANGUAGE_KEY, expected]]);
      expect(storage.getItem(key)).toBe(saved);
      expect(storage.getItem('journal')).toBe('Café مع خبز');
    }
  });

  it('keeps the Arabic default without creating a preference', () => {
    for (const storage of [makeStorage(), makeStorage({ [UI_LANGUAGE_KEY]: '', rhythm_language_v1: '' })]) {
      expect(readUiLanguage(storage)).toBe('ar');
      migrateUiLanguage(storage);
      expect(storage.setItem).not.toHaveBeenCalled();
    }
  });

  it.each(['ar', 'en'])('keeps the current explicit %s choice ahead of older values', saved => {
    const storage = makeStorage({ [UI_LANGUAGE_KEY]: saved, rhythm_language_v1: 'de', cary_app_lang: 'ar' });
    expect(readUiLanguage(storage)).toBe(saved);
    migrateUiLanguage(storage);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('normalizes an unsupported v2 value and prefers Rhythm history to Cary history', () => {
    const current = makeStorage({ [UI_LANGUAGE_KEY]: 'fr', rhythm_language_v1: 'ar' });
    const older = makeStorage({ rhythm_language_v1: 'ar', cary_app_lang: 'en' });
    expect(readUiLanguage(current)).toBe('en');
    expect(readUiLanguage(older)).toBe('ar');
    migrateUiLanguage(current);
    expect(current.setItem.mock.calls).toEqual([[UI_LANGUAGE_KEY, 'en']]);
  });

  it('keeps startup safe when storage cannot be read or written', () => {
    const unreadable = { ...makeStorage(), getItem: () => { throw new Error('unavailable'); } };
    expect(readUiLanguage(unreadable)).toBe('ar');
    migrateUiLanguage(unreadable);
    expect(unreadable.setItem).not.toHaveBeenCalled();

    const readOnly = {
      ...makeStorage({ rhythm_language_v1: 'fr' }),
      setItem: () => { throw new Error('quota'); },
    };
    migrateUiLanguage(readOnly);
    expect(readUiLanguage(readOnly)).toBe('en');
  });

  it('allows Arabic and English as explicit choices', () => {
    expect(isSupportedUiLanguage('ar')).toBe(true);
    expect(isSupportedUiLanguage('en')).toBe(true);
    expect(isSupportedUiLanguage('de')).toBe(false);
    expect(isSupportedUiLanguage('fr')).toBe(false);
  });

  it('uses English context translations for a historical French preference', () => {
    vi.stubGlobal('localStorage', makeStorage({ rhythm_language_v1: 'fr' }));
    try {
      const Probe = () => React.createElement('span', null, useLanguage().t('today'));
      const html = renderToString(
        React.createElement(LanguageProvider, null, React.createElement(Probe)),
      );
      expect(html).toContain('Today');
      expect(html).not.toContain('اليوم');
      expect(html).not.toContain('Aujourd');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
