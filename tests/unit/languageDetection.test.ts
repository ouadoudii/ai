import {describe,expect,it,vi} from 'vitest';
import {readUiLanguage} from '../../src/utils/uiLanguage';

describe('Product UI locale resolution', () => {
  it.each([
    [null, ['de-DE','en-US']],
    [null, ['fr-FR','en-US']],
    [null, ['en-US','ar-MA']],
    [null, ['es-ES','it-IT']],
    ['en', ['de-DE']],
    ['de', ['ar-MA']],
    ['fr', ['en-US']],
    ['ar', ['fr-FR']],
  ] as const)('resolves saved %s independently of browser languages %j', (saved, locales) => {
    vi.stubGlobal('navigator', { languages: locales, language: locales[0] });
    try {
      const storage = { getItem: (key: string) => key === 'rhythm_language_v1' ? saved : null };
      expect(readUiLanguage(storage)).toBe(saved === 'ar' || saved === null ? 'ar' : 'en');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
