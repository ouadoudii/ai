import { expect, test } from '@playwright/test';
import type { FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });
const key = 'nimmapp_moments_v2';
const copy = {
  en: { language: 'English', first: /Log your first meal/, breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', skip: 'Skip', save: 'Save meal', edit: 'Edit', remove: 'Delete', dish: 'Shakshuka' },
  ar: { language: 'العربية', first: /سجّل أول وجبة/, breakfast: 'فطور', lunch: 'غداء', dinner: 'عشاء', snack: 'وجبة خفيفة', skip: 'تخطَّ', save: 'احفظ الوجبة', edit: 'تعديل', remove: 'حذف', dish: 'شكشوكة' },
} as const;

for (const language of ['ar', 'en'] as const) {
  test(`guest hub: category choice, truthful statuses, cancel/edit/delete/reload in ${language}`, async ({ page }) => {
    const c = copy[language];
    const records = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]') as FoodMoment[], key);
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.language, exact: true }).click();
    await page.getByRole('button', { name: c.first }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    const dialog = page.getByTestId('visual-meal-dialog');
    const tile = (category: string) => page.getByTestId(`guest-meal-${category}`);
    const categoryButton = (name: string) => dialog.getByRole('button', { name, exact: true });
    const pick = () => dialog.getByRole('button', { name: c.dish, exact: true }).click();
    await expect(tile('snack')).toHaveCount(0);
    for (const category of ['breakfast', 'lunch', 'dinner'] as const) await expect(tile(category)).toHaveAttribute('data-recorded', 'false');

    await tile('breakfast').focus();
    await page.keyboard.press('Enter');
    await pick();
    await expect(categoryButton(c.breakfast)).toHaveAttribute('aria-pressed', 'true');
    await expect(categoryButton(c.lunch)).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
    await expect(tile('breakfast')).toBeFocused();
    expect(await records()).toEqual([]);

    await tile('breakfast').click();
    await pick();
    await categoryButton(c.lunch).click();
    await categoryButton(c.save).click();
    await expect(dialog).toHaveCount(0);
    await expect(tile('lunch')).toHaveAttribute('data-recorded', 'true');
    await expect(tile('breakfast')).toHaveAttribute('data-recorded', 'false');
    const [saved] = await records();
    expect(saved).toMatchObject({ category: 'lunch', time: '' });

    await page.getByTestId('today-visual-meal').click();
    await pick();
    await expect(categoryButton(c.skip).first()).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    expect(await records()).toHaveLength(1);

    await tile('dinner').click();
    await pick();
    await expect(categoryButton(c.dinner)).toHaveAttribute('aria-pressed', 'true');
    await categoryButton(c.skip).first().click();
    await categoryButton(c.save).click();
    await expect(dialog).toHaveCount(0);
    await expect(tile('dinner')).toHaveAttribute('data-recorded', 'false');
    expect((await records()).find(row => row.id !== saved.id)).toMatchObject({ category: 'meal', time: '' });
    await page.reload();
    await expect(tile('lunch')).toHaveAttribute('data-recorded', 'true');

    await page.locator(`[data-visual-moment-id="${saved.id}"]`).click();
    await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.edit, exact: true }).click();
    await categoryButton(c.snack).click();
    await categoryButton(c.save).click();
    await expect(dialog).toHaveCount(0);
    await expect(tile('lunch')).toHaveAttribute('data-recorded', 'false');
    await expect(tile('snack')).toHaveAttribute('data-recorded', 'true');
    expect((await records()).find(row => row.id === saved.id)).toMatchObject({ category: 'snack', time: '' });
    await page.reload();
    await expect(tile('snack')).toHaveAttribute('data-recorded', 'true');
    await page.locator(`[data-visual-moment-id="${saved.id}"]`).click();
    page.once('dialog', prompt => prompt.accept());
    await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.remove, exact: true }).click();
    await expect(tile('snack')).toHaveCount(0);
    await page.reload();
    await expect(tile('snack')).toHaveCount(0);
    expect(await records()).toHaveLength(1);
    await expect(page.getByTestId('today-visual-check-in')).toBeVisible();
    await expect(page.getByTestId('today-visual-discoveries')).toBeVisible();
    await expect(page.getByTestId('today-visual-journal')).toBeVisible();
  });
}
