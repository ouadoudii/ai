import { test, expect } from '@playwright/test';

for (const { key, saved, expected } of [
  { key: 'rhythm_language_v1', saved: 'fr', expected: 'en' },
  { key: 'rhythm_language_v1', saved: 'de', expected: 'en' },
  { key: 'rhythm_language_v1', saved: 'en', expected: 'en' },
  { key: 'rhythm_language_v1', saved: 'ar', expected: 'ar' },
  { key: 'rhythm_ui_language_v2', saved: 'de', expected: 'en' },
  { key: 'cary_app_lang', saved: 'en', expected: 'en' },
]) {
  test(`startup migrates ${key}=${saved} to ${expected}`, async ({ page }) => {
    await page.addInitScript(({ key, saved }) => {
      if (sessionStorage.getItem('locale-seeded')) return;
      sessionStorage.setItem('locale-seeded', 'true');
      localStorage.removeItem('rhythm_ui_language_v2');
      localStorage.setItem(key, saved);
    }, { key, saved });
    await page.goto('/');
    const direction = expected === 'ar' ? 'rtl' : 'ltr';
    await expect(page.locator('html')).toHaveAttribute('lang', expected);
    await expect(page.locator('html')).toHaveAttribute('dir', direction);
    await expect(page.locator('body')).toHaveAttribute('dir', direction);
    expect(await page.evaluate(() => localStorage.getItem('rhythm_ui_language_v2'))).toBe(expected);
    if (key !== 'rhythm_ui_language_v2') {
      expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(saved);
    }
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('dir', direction);
  });
}

for (const locale of ['en-US', 'fr-FR']) {
  test.describe(`fresh browser configured for ${locale}`, () => {
    test.use({ locale, storageState: { cookies: [], origins: [] } });

    test('starts in Arabic without persisting a language', async ({ page }) => {
      await page.goto('/');
      expect(await page.evaluate(() => navigator.language)).toBe(locale);
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
      await expect(page.locator('body')).toHaveAttribute('dir', 'rtl');
      await expect(page.getByRole('heading', { name: 'أيامك. أنماطك.' })).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('rhythm_ui_language_v2'))).toBeNull();
    });
  });
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test(`an older key cannot override an explicit Arabic choice during ${viewport.name} use`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.addInitScript(() => {
      if (!localStorage.getItem('rhythm_language_v1')) localStorage.setItem('rhythm_language_v1', 'en');
      localStorage.setItem('cary_access_mode_v1', 'guest');
      localStorage.setItem('cary_onboarding_v2_complete', 'true');
      localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
      localStorage.setItem('nimmapp_moments_v1', '[]');
      localStorage.setItem('nimmapp_checkins_v1', '[]');
      sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate(() => {
      localStorage.setItem('rhythm_language_v1', 'de');
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'rhythm_language_v1', newValue: 'de',
      }));
    });
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('body')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByText('سجّل يومك', { exact: true })).toBeVisible();
    await expect(page.locator('[data-language-option]')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByText('سجّل يومك', { exact: true })).toBeVisible();
    await expect(page.locator('[data-language-option]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('rhythm_language_v1'))).toBe('de');
  });
}
