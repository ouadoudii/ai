import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const copies = {
  ar: { lang: 'العربية', first: /سجّل أول وجبة/, dialog: 'سجّل وجبة', skip: 'تخطَّ', dish: 'شكشوكة', save: 'احفظ الوجبة', pin: 'ثبّت الوجبة', insights: 'ملاحظات مفيدة' },
  en: { lang: 'English', first: /Log your first meal/, dialog: 'Log a meal', skip: 'Skip', dish: 'Shakshuka', save: 'Save meal', pin: 'Pin meal', insights: 'Helpful insights' },
} as const;

for (const locale of ['ar', 'en'] as const) {
  test(`picture-first Today prioritizes actions and preserves local meals in ${locale}`, async ({ page }) => {
    const copy = copies[locale];
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: copy.lang, exact: true }).click();
    await page.getByRole('button', { name: copy.first }).click();
    const mealDialog = page.getByRole('dialog', { name: copy.dialog });
    await expect(mealDialog).toBeVisible();
    await page.keyboard.press('Escape');
    const areas = page.getByTestId('today-primary-areas');
    const meal = areas.getByTestId('today-visual-meal');
    const check = areas.getByTestId('today-visual-check-in');
    const insights = areas.getByRole('region', { name: copy.insights });
    const discoveries = insights.getByRole('button');
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(meal).toBeFocused();
    for (const category of ['breakfast', 'lunch', 'dinner']) {
      await page.keyboard.press('Tab');
      await expect(areas.getByTestId(`guest-meal-${category}`)).toBeFocused();
    }
    // The journey is now directly selectable. Preserve the existing
    // capture → journey → check-in → discoveries sequence and assert every
    // added focus stop (including explained, temporarily unavailable slots).
    for (const step of ['sleep', 'breakfast', 'morning-focus', 'lunch', 'afternoon', 'homecoming', 'dinner', 'evening-routine', 'day-end', 'midday', 'evening']) {
      await page.keyboard.press('Tab');
      await expect(areas.getByTestId(`journey-select-${step}`)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(areas.getByTestId('guest-journey-continue')).toBeFocused();
    if (await areas.getByTestId('guest-journey-skip').count()) {
      await page.keyboard.press('Tab');
      await expect(areas.getByTestId('guest-journey-skip')).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(check).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(discoveries).toBeFocused();
    const [m, c] = await Promise.all([meal.boundingBox(), check.boundingBox()]);
    expect(m).not.toBeNull();
    expect(c).not.toBeNull();
    expect(c!.y).toBeGreaterThan(m!.y + m!.height - 1);
    const hub = await page.getByTestId('guest-day-hub').boundingBox();
    expect(hub!.width).toBeLessThanOrEqual(512);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));

    await page.keyboard.press('Enter');
    await expect(page.getByTestId('guest-sleep-energy-heading')).toBeFocused();
    if (await page.getByTestId('guest-sleep-energy-heading').isVisible()) {
      await page.getByTestId('guest-sleep-energy-discoveries').getByRole('button').first().click();
    }
    await meal.focus();
    await page.keyboard.press('Enter');
    await expect(mealDialog).toBeVisible();
    await mealDialog.getByRole('button', { name: copy.dish, exact: true }).click();
    await mealDialog.getByRole('button', { name: copy.skip, exact: true }).last().click();
    await mealDialog.getByRole('button', { name: copy.save, exact: true }).click();
    await expect(mealDialog).toHaveCount(0);
    const recent = page.getByRole('button', { name: copy.dish, exact: true });
    await recent.click();
    await page.getByRole('button', { name: copy.pin, exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pinned-meals-shortcuts')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('pinned-meals-shortcuts')).toBeVisible();
    await expect(recent).toBeVisible();
    await expect(page.getByTestId('meal-day-coverage')).toHaveCount(0);
    await page.getByTestId('pinned-meals-shortcuts').getByRole('button').click();
    await expect(recent).toHaveCount(2);
  });
}
