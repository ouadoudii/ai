import { expect, test, type Page } from '@playwright/test';

const copy = {
  en: { discover: 'Discoveries', journal: 'Open journal', zero: 'No observation days yet',
    count: (n: number) => `Based on ${n} observed ${n === 1 ? 'day' : 'days'}`, remove: 'Delete' },
  ar: { discover: 'اكتشافاتك', journal: 'افتح اليوميات', zero: 'لا توجد أيام مسجّلة بعد',
    count: (n: number) => `بناءً على أيام الملاحظة المسجّلة: ${n}`, remove: 'حذف' },
};

const meals = [
  { id: 'observed-a', title: 'Harira', label: 'Meal', category: 'lunch', date: '2026-09-20', time: '13:00', location: '', imageUrl: '', tags: [], createdAt: 1 },
  { id: 'observed-b', title: 'Salad', label: 'Meal', category: 'dinner', date: '2026-09-20', time: '19:00', location: '', imageUrl: '', tags: [], createdAt: 2 },
  { id: 'moment-1', title: 'Demo sample', label: 'Meal', category: 'lunch', date: '2026-09-22', time: '13:00', location: '', imageUrl: '', tags: [], createdAt: 3 },
];
const checks = [
  { id: 'observed-check', date: '2026-09-21', time: '13:00', timeOfDay: 'midday', wellbeing: { energyLevel: 4 }, createdAt: 1 },
  { id: 'observed-empty', date: '2026-09-23', time: '13:00', timeOfDay: 'midday', wellbeing: {}, createdAt: 2 },
];

async function seed(page: Page, locale: 'ar' | 'en', empty = false) {
  await page.addInitScript(({ locale, meals, checks }) => {
    if (sessionStorage.getItem('observed-days-seeded')) return;
    sessionStorage.setItem('observed-days-seeded', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    localStorage.setItem('rhythm_ui_language_v2', locale);
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_guest_meal_first_v1', 'false');
    localStorage.setItem('nimmapp_moments_v1', JSON.stringify(meals));
    localStorage.setItem('nimmapp_checkins_v1', JSON.stringify(checks));
  }, { locale, meals: empty ? [] : meals, checks: empty ? [] : checks });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
}

const stored = (page: Page) => page.evaluate(() => [
  localStorage.getItem('nimmapp_moments_v1'), localStorage.getItem('nimmapp_checkins_v1'),
]);
const navFor = (page: Page, mobile: boolean) => mobile
  ? page.getByRole('navigation').filter({ has: page.getByTestId('mobile-moments-nav') })
  : page.getByTestId('rhythm-navigation-shell').getByRole('navigation');

for (const locale of ['ar', 'en'] as const) {
  test(`observed day count is honest, readable, and reactive in ${locale}`, async ({ page, isMobile }) => {
    await seed(page, locale);
    const before = await stored(page);
    const nav = navFor(page, isMobile);
    const discoveries = nav.getByRole('button', { name: copy[locale].discover, exact: true });
    const badge = page.getByTestId('insights-observed-days');
    await discoveries.click();
    await expect(badge).toHaveText(copy[locale].count(2));
    for (const width of isMobile ? [320, 390] : [1440]) {
      await page.setViewportSize({ width, height: 900 });
      await badge.scrollIntoViewIfNeeded();
      const box = await badge.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(await badge.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    expect(await stored(page)).toEqual(before);
    const picker = page.getByTestId('ui-language-choice').filter({ visible: true });
    const otherLocale = locale === 'ar' ? 'en' : 'ar';
    await picker.getByRole('button', { name: otherLocale === 'ar' ? 'العربية' : 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', otherLocale === 'ar' ? 'rtl' : 'ltr');
    await expect(badge).toHaveText(copy[otherLocale].count(2));
    await picker.getByRole('button', { name: locale === 'ar' ? 'العربية' : 'English' }).click();
    await expect(badge).toHaveText(copy[locale].count(2));
    expect(await stored(page)).toEqual(before);

    const today = nav.getByRole('button', { name: locale === 'ar' ? 'اليوم' : 'Today', exact: true });
    await today.click();
    await page.getByRole('button', { name: copy[locale].journal, exact: true }).click();
    await page.getByTestId('timeline-moment-observed-a').click();
    await page.getByTestId('moment-detail-repeat').click();
    await discoveries.click();
    await expect(badge).toHaveText(copy[locale].count(3));

    await today.click();
    await page.getByRole('button', { name: copy[locale].journal, exact: true }).click();
    for (const id of ['observed-a', 'observed-b']) {
      await page.getByTestId(`timeline-moment-${id}`).click();
      page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: copy[locale].remove, exact: true }).click();
    }
    await discoveries.click();
    await expect(badge).toHaveText(copy[locale].count(2));
    expect((await stored(page))[1]).toBe(before[1]);
  });

  test(`empty discoveries show a neutral zero state in ${locale}`, async ({ page, isMobile }) => {
    await seed(page, locale, true);
    await navFor(page, isMobile).getByRole('button', { name: copy[locale].discover, exact: true }).click();
    await expect(page.getByTestId('insights-observed-days')).toHaveText(copy[locale].zero);
  });
}
