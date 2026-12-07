import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider, useLanguage } from '../../src/i18n';
import { UI_LANGUAGE_KEY } from '../../src/utils/uiLanguage';

describe('bilingual document metadata', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('applies saved English and restores Arabic metadata after a language choice', () => {
    const values = new Map<string, string>([[UI_LANGUAGE_KEY, 'en']]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    vi.stubGlobal('localStorage', storage);

    const metadata = new Map([
      ['meta[name="description"]', 'يساعدك ريثم على تسجيل الطعام والنوم والطاقة والعافية بسهولة، ثم يوضح الأنماط عندما تتكرر فعلاً.'],
      ['meta[property="og:title"]', 'ريثم'],
      ['meta[property="og:description"]', 'اكتشف ما يؤثر في إيقاع حياتك اليومية بدون أن تتحول حياتك إلى مشروع للتتبع.'],
    ]);
    const doc = {
      documentElement: { lang: 'ar', dir: 'rtl' },
      body: { dir: 'rtl' },
      title: 'ريثم — الطعام والنوم وإيقاع الحياة اليومية',
      querySelector: (selector: string) => metadata.has(selector) ? {
        setAttribute: (name: string, value: string) => {
          if (name === 'content') metadata.set(selector, value);
        },
      } : null,
    };
    vi.stubGlobal('document', doc);

    // SSR does not execute effects. Capture the real provider effect and run
    // it explicitly against the document double; browser tests cover live
    // switching and the pre-hydration CSP path.
    const effects: Array<() => void> = [];
    vi.spyOn(React, 'useEffect').mockImplementation(effect => {
      effects.push(() => { effect(); });
    });

    let chooseArabic: (() => void) | undefined;
    function Probe() {
      const { language, setLanguage } = useLanguage();
      chooseArabic = () => setLanguage('ar');
      return <span>{language}</span>;
    }

    function mountFromStorage() {
      const html = renderToString(<LanguageProvider><Probe /></LanguageProvider>);
      expect(effects).toHaveLength(1);
      effects.splice(0).forEach(effect => effect());
      return html;
    }

    expect(mountFromStorage()).toContain('<span>en</span>');
    expect(doc.documentElement).toEqual({ lang: 'en', dir: 'ltr' });
    expect(doc.body.dir).toBe('ltr');
    expect(doc.title).toBe('Rhythm — Food, sleep and your everyday rhythm');
    expect(metadata.get('meta[name="description"]')).toBe('Rhythm helps you easily log food, sleep, energy and well-being, then reveals patterns when they really repeat.');
    expect(metadata.get('meta[property="og:title"]')).toBe('Rhythm');
    expect(metadata.get('meta[property="og:description"]')).toBe('Discover what shapes your everyday rhythm without turning your life into a tracking project.');

    expect(chooseArabic).toBeTypeOf('function');
    chooseArabic?.();
    expect(storage.getItem(UI_LANGUAGE_KEY)).toBe('ar');
    expect(mountFromStorage()).toContain('<span>ar</span>');
    expect(doc.documentElement).toEqual({ lang: 'ar', dir: 'rtl' });
    expect(doc.body.dir).toBe('rtl');
    expect(doc.title).toBe('ريثم — الطعام والنوم وإيقاع الحياة اليومية');
    expect(metadata.get('meta[name="description"]')).toBe('يساعدك ريثم على تسجيل الطعام والنوم والطاقة والعافية بسهولة، ثم يوضح الأنماط عندما تتكرر فعلاً.');
    expect(metadata.get('meta[property="og:title"]')).toBe('ريثم');
    expect(metadata.get('meta[property="og:description"]')).toBe('اكتشف ما يؤثر في إيقاع حياتك اليومية بدون أن تتحول حياتك إلى مشروع للتتبع.');
  });
});
