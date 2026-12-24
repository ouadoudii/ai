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
    // Both journey mode controls belong in the keyboard sequence. Switch to
    // Express and back with native keyboard activation before visiting every
    // original Standard slot; neither presentation change may write answers.
    const standardMode = areas.getByTestId('journey-mode-standard');
    const expressMode = areas.getByTestId('journey-mode-express');
    const journey = areas.getByTestId('guest-day-journey');
    const journalKeys = ['nimmapp_moments_v2', 'nimmapp_checkins_v2'];
    const snapshot = () => page.evaluate(keys => keys.map(key => localStorage.getItem(key)), journalKeys);
    const beforeModes = await snapshot();
    await page.evaluate(keys => {
      const writes: string[] = [];
      Object.defineProperty(window, '__hierarchyJournalWrites', { value: writes });
      const set = Storage.prototype.setItem, remove = Storage.prototype.removeItem;
      Storage.prototype.setItem = function(key, value) {
        if (this === localStorage && keys.includes(key)) writes.push('set:' + key);
        return set.call(this, key, value);
      };
      Storage.prototype.removeItem = function(key) {
        if (this === localStorage && keys.includes(key)) writes.push('remove:' + key);
        return remove.call(this, key);
      };
    }, journalKeys);
    await page.keyboard.press('Tab');
    await expect(standardMode).toBeFocused();
    await expect(standardMode).toHaveAttribute('aria-pressed', 'true');
    await expect(journey).toHaveAttribute('data-journey-mode', 'standard');
    await page.keyboard.press('Tab');
    await expect(expressMode).toBeFocused();
    await expect(expressMode).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(expressMode).toBeFocused();
    await expect(expressMode).toHaveAttribute('aria-pressed', 'true');
    await expect(standardMode).toHaveAttribute('aria-pressed', 'false');
    await expect(journey).toHaveAttribute('data-journey-mode', 'express');
    const primarySteps = journey.getByTestId('journey-phase-grid').locator('button');
    await expect(primarySteps).toHaveCount(3);
    const expressSteps = ['sleep', 'afternoon', 'day-end'];
    expect(await primarySteps.evaluateAll(buttons => buttons.map(button => button.getAttribute('data-testid'))))
      .toEqual(expressSteps.map(step => 'journey-select-' + step));
    await page.keyboard.press('Shift+Tab');
    await expect(standardMode).toBeFocused();
    await page.keyboard.press('Space');
    await expect(standardMode).toBeFocused();
    await expect(standardMode).toHaveAttribute('aria-pressed', 'true');
    await expect(expressMode).toHaveAttribute('aria-pressed', 'false');
    await expect(journey).toHaveAttribute('data-journey-mode', 'standard');
    await expect(primarySteps).toHaveCount(9);
    expect(await snapshot()).toEqual(beforeModes);
    expect(await page.evaluate(() => (window as unknown as { __hierarchyJournalWrites: string[] }).__hierarchyJournalWrites)).toEqual([]);
    await page.keyboard.press('Tab');
    await expect(expressMode).toBeFocused();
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
