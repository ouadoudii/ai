import { expect, test, type Page } from './support/scopedTest';

const copy = {
  ar: { open: 'افتح اليوميات', jump: 'انتقل إلى يوم' },
  en: { open: 'Open journal', jump: 'Jump to a day' },
};
const meals = Array.from({ length: 7 }, (_, index) => ({
  id: `jump-${index}`, title: index > 4 ? `Harira day ${index}` : `Salad day ${index}`, category: 'lunch',
  date: `2026-09-${20 + index}`, time: '12:00', location: '', imageUrl: '', tags: [], createdAt: index,
  isFavorite: index === 4,
}));

async function seed(page: Page, locale: 'ar' | 'en', count: number, photo = false) {
  await page.addInitScript(({ locale, moments, photo }) => {
    if (sessionStorage.getItem('journal-day-jump-seeded')) return;
    sessionStorage.setItem('journal-day-jump-seeded', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    localStorage.setItem('rhythm_ui_language_v2', locale);
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_guest_meal_first_v1', String(photo));
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify(moments));
  }, { locale, moments: meals.slice(0, count), photo });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
}
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('nimmapp_moments_v2'));

for (const locale of ['ar', 'en'] as const) {
  test(`journal day jumps are localized, fit and reach the unchanged heading in ${locale}`, async ({ page, isMobile }) => {
    await seed(page, locale, 7);
    const before = await stored(page);
    await page.getByRole('button', { name: copy[locale].open, exact: true }).click();
    await expect(page.getByTestId('timeline-heading')).toBeFocused();
    const group = page.getByRole('group', { name: copy[locale].jump, exact: true });
    const jumps = group.getByRole('button');
    const timeline = page.getByTestId('moments-timeline');
    const headings = timeline.getByRole('heading', { level: 3 });
    await expect(headings).toHaveCount(7);
    await expect(jumps).toHaveText((await headings.allTextContents()).slice(0, 5));

    for (const width of isMobile ? [320, 390] : [1440]) {
      await page.setViewportSize({ width, height: 790 });
      const jump = jumps.nth(4);
      await jump.scrollIntoViewIfNeeded();
      expect(await group.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(await group.evaluate(el => el.clientWidth));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await jump.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await jumps.nth(3).focus();
      await page.keyboard.press('Tab');
      await expect(jump).toBeFocused();
      await expect(jump).toHaveCSS('outline-style', 'solid');
      if (width === 320) await jump.tap();
      else await page.keyboard.press('Enter');
      await expect(headings.nth(4)).toBeFocused();
      await expect(headings.nth(4)).toBeInViewport({ ratio: 1 });
      await expect(headings.nth(4)).toHaveCSS('outline-style', 'solid');
    }

    const original = await headings.allTextContents();
    await page.getByTestId('timeline-sort-oldest').click();
    await expect(jumps).toHaveText([...original].reverse().slice(0, 5));
    await page.getByTestId('timeline-search').fill('Harira');
    await expect(jumps).toHaveText(original.slice(0, 2).reverse());
    await expect(headings).toHaveCount(2);
    await page.getByTestId('timeline-search').fill('');
    await page.getByTestId('timeline-filter-favorites').click();
    await expect(group).toHaveCount(0);
    await expect(headings).toHaveCount(1);
    await page.getByTestId('timeline-filter-all').click();
    await expect(jumps).toHaveCount(5);
    await expect.poll(() => stored(page)).toBe(before);
  });
}
test('no jump list for empty and one-day archives', async ({ page }) => {
  const group = page.getByRole('group', { name: copy.en.jump, exact: true });
  await seed(page, 'en', 1);
  await page.getByRole('button', { name: copy.en.open, exact: true }).click();
  await expect(page.getByTestId('moments-timeline').getByRole('heading', { level: 3 })).toHaveCount(1);
  await expect(group).toHaveCount(0);
  await page.getByTestId('timeline-search').fill('no matching meal');
  await expect(page.getByTestId('timeline-search-empty')).toBeVisible();
  await expect(group).toHaveCount(0);
});
test('photo-first guest keeps its selection route without jump list', async ({ page }) => {
  await seed(page, 'ar', 7, true);
  await page.getByTestId('today-visual-journal').click();
  await expect(page.getByTestId('moments-timeline').getByRole('heading', { level: 3 })).toHaveCount(7);
  await expect(page.getByRole('group', { name: copy.ar.jump, exact: true })).toHaveCount(0);
  await expect(page.getByTestId('timeline-moment-jump-0')).toHaveAttribute('data-visual-moment-id', 'jump-0');
});
