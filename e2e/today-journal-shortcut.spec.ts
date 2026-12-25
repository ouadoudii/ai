import { expect, test, type Page } from './support/scopedTest';

type Locale = 'ar' | 'en';
const copy = {
  ar: { shortcut: 'افتح اليوميات', journal: 'اليوميات والتسلسل الزمني', today: 'اليوم', add: 'إضافة تدوينة' },
  en: { shortcut: 'Open journal', journal: 'Journal & timeline', today: 'Today', add: 'Add entry' },
};

async function setUp(page: Page, locale: Locale, withEntry: boolean, photoGuest = false) {
  await page.addInitScript(({ locale, withEntry, photoGuest }) => {
    if (sessionStorage.getItem('today-journal-seeded')) return;
    sessionStorage.setItem('today-journal-seeded', 'true');
    localStorage.setItem('rhythm_ui_language_v2', locale);
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_guest_meal_first_v1', String(photoGuest));
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify(withEntry ? [{
      id: 'shortcut-archive-meal', title: 'بيض مسلوق + pain complet', category: 'breakfast',
      date: '2026-09-20', time: '08:15', location: '', imageUrl: '', tags: [], createdAt: 1,
    }] : []));
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, { locale, withEntry, photoGuest });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
}

for (const locale of ['ar', 'en'] as const) {
  test(`Today opens the existing journal by keyboard or touch in ${locale}`, async ({ page, isMobile }) => {
    await setUp(page, locale, true);
    const shortcut = page.getByRole('button', { name: copy[locale].shortcut, exact: true });
    const heading = page.getByRole('heading', { name: copy[locale].journal, exact: true });
    const row = page.getByTestId('timeline-moment-shortcut-archive-meal');
    const progress = page.getByTestId('today-phase-progress').getByRole('status');
    const before = await progress.textContent();

    for (const width of isMobile ? [320, 390] : [1440]) {
      await page.setViewportSize({ width, height: 900 });
      await shortcut.scrollIntoViewIfNeeded();
      const box = await shortcut.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      const nav = isMobile
        ? page.getByRole('navigation').filter({ has: page.getByTestId('mobile-moments-nav') })
        : page.getByTestId('rhythm-navigation-shell').getByRole('navigation');
      const today = nav.getByRole('button', { name: copy[locale].today, exact: true });

      await shortcut.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(shortcut).toBeFocused();
      await expect(shortcut).toHaveCSS('outline-style', 'solid');
      if (width === 320) await shortcut.tap();
      else await page.keyboard.press('Enter');
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      if (width !== 320) await expect(heading).toHaveCSS('outline-style', 'solid');
      await expect(row).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await today.click();
      await expect(shortcut).toBeVisible();
      await expect(progress).toHaveText(before!);
    }

    await shortcut.click();
    await row.click();
    const detail = page.getByTestId('moment-detail-modal');
    await expect(detail).toBeVisible();
    await detail.getByTestId('moment-detail-repeat').click();
    await expect(shortcut).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]').length)).toBe(2);
    await shortcut.click();
    await page.getByRole('button', { name: copy[locale].add, exact: true }).click();
    await expect(page.locator('[aria-labelledby="capture-choice-title"]')).toBeVisible();
  });
}

test('the shortcut opens an empty archive and normal navigation does not steal focus', async ({ page, isMobile }) => {
  await setUp(page, 'en', false);
  await page.getByTestId('today-open-journal').click();
  const heading = page.getByTestId('timeline-heading');
  await expect(heading).toBeFocused();
  await expect(page.getByTestId('timeline-empty-journal')).toBeVisible();
  const nav = isMobile
    ? page.getByRole('navigation').filter({ has: page.getByTestId('mobile-moments-nav') })
    : page.getByTestId('rhythm-navigation-shell').getByRole('navigation');
  await nav.getByRole('button', { name: 'Today', exact: true }).click();
  const moments = isMobile ? nav.getByTestId('mobile-moments-nav') : nav.getByRole('button', { name: 'moments', exact: true });
  await moments.click();
  await expect(heading).not.toBeFocused();
});

test('photo-first guests keep their existing journal action', async ({ page }) => {
  await setUp(page, 'ar', false, true);
  await expect(page.getByTestId('today-open-journal')).toHaveCount(0);
  await page.getByTestId('today-visual-journal').click();
  await expect(page.getByTestId('timeline-empty-journal')).toBeVisible();
  await expect(page.getByTestId('timeline-heading')).not.toBeFocused();
});
