import { expect, test } from '@playwright/test';
import type { FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });
const key = 'nimmapp_moments_v2';
const copy = {
  ar: { language: 'العربية', first: /سجّل أول وجبة/, save: 'احفظ الوجبة', unlisted: 'طبقي ليس هنا', breakfast: 'فطور', own: 'صورتي الخاصة', edit: 'تعديل' },
  en: { language: 'English', first: /Log your first meal/, save: 'Save meal', unlisted: 'My dish isn’t here', breakfast: 'Breakfast', own: 'Your own photo', edit: 'Edit' },
} as const;

for (const locale of ['ar', 'en'] as const) {
  const c = copy[locale];
  test(`guest ${locale}: responsive square photo tiles, explicit keyboard choice, and no writes on cancel`, async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.language, exact: true }).click();
    await page.getByRole('button', { name: c.first }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    const hub = page.getByTestId('guest-meal-breakfast');
    await hub.click();
    const dialog = page.getByTestId('visual-meal-dialog');
    const grid = dialog.getByTestId('visual-dish-grid');
    const cards = grid.getByRole('button');
    await expect(cards).toHaveCount(4);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const geometry = await grid.evaluate(node => ({
        columns: getComputedStyle(node).gridTemplateColumns.split(' ').length,
        overflow: Math.max(node.scrollWidth - node.clientWidth, node.closest('dialog')!.scrollWidth - node.closest('dialog')!.clientWidth),
        cards: Array.from(node.querySelectorAll('button')).map(card => {
          const photo = card.querySelector('img')!;
          const label = card.lastElementChild as HTMLElement;
          return {
            width: card.clientWidth,
            height: card.clientHeight,
            square: Math.abs(photo.getBoundingClientRect().width - photo.getBoundingClientRect().height) < 2,
            labelFits: label.scrollWidth <= label.clientWidth && label.scrollHeight <= label.clientHeight,
            label: label.textContent,
          };
        }),
      }));
      expect(geometry.columns).toBe(width === 320 ? 2 : 3);
      expect(geometry.overflow).toBeLessThanOrEqual(1);
      for (const card of geometry.cards) {
        expect(card.width).toBeGreaterThanOrEqual(44);
        expect(card.height).toBeGreaterThanOrEqual(44);
        expect(card.square).toBe(true);
        expect(card.labelFits).toBe(true);
        expect(card.label?.trim()).toBeTruthy();
      }
    }
    const one = grid.getByTestId('visual-dish-shakshuka');
    const two = grid.getByTestId('visual-dish-vegetable-couscous');
    await one.focus();
    await page.keyboard.press('Space');
    await expect(one).toHaveAttribute('aria-pressed', 'true');
    await expect(one.getByTestId('visual-dish-selected')).toBeVisible();
    await expect(dialog.getByRole('button', { name: c.breakfast, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(two).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(two).toHaveAttribute('aria-pressed', 'true');
    await expect(two.getByTestId('visual-dish-selected')).toBeVisible();
    await expect(one).toHaveAttribute('aria-pressed', 'false');
    await expect(one.getByTestId('visual-dish-selected')).toHaveCount(0);
    await expect(grid.getByTestId('visual-dish-selected')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(hub).toBeFocused();
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), key)).toEqual([]);
  });

  test(`guest ${locale}: delayed local photo cannot overwrite a subsequent catalog or unlisted choice`, async ({ page }) => {
    // Stop real browser decoding at a controlled boundary until another explicit
    // choice wins. No mock image payload reaches persistence or a service.
    await page.addInitScript(() => {
      const original = HTMLImageElement.prototype.decode;
      const waiting: (() => Promise<void>)[] = [];
      HTMLImageElement.prototype.decode = function () {
        if (!this.src.startsWith('blob:')) return original.call(this);
        return new Promise<void>((resolve, reject) => {
          waiting.push(() => original.call(this).then(resolve, reject));
        });
      };
      Object.defineProperty(window, '__releaseMatrixPhoto', { value: () => Promise.all(waiting.splice(0).map(release => release())) });
    });
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.language, exact: true }).click();
    await page.getByRole('button', { name: c.first }).click();
    const dialog = page.getByTestId('visual-meal-dialog');
    const bytes = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      canvas.getContext('2d')!.fillRect(0, 0, 32, 32);
      return canvas.toDataURL('image/png').split(',')[1];
    }), 'base64');
    const file = dialog.getByTestId('visual-meal-file');
    const stock = dialog.getByTestId('visual-dish-shakshuka');
    const unlisted = dialog.getByRole('button', { name: c.unlisted, exact: true });
    const save = dialog.getByRole('button', { name: c.save });
    const preview = dialog.getByTestId('visual-meal-photo-preview');
    const release = () => page.evaluate(() => (window as unknown as { __releaseMatrixPhoto: () => Promise<void[]> }).__releaseMatrixPhoto());
    for (const winner of [stock, unlisted]) {
      await file.setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: bytes });
      await expect(dialog.getByRole('status')).toBeVisible();
      await expect(save).toBeDisabled();
      await winner.click();
      await expect(dialog.getByRole('status')).toHaveCount(0);
      await release();
      // The original decode is now allowed to resolve; wait for decoding
      // completion via a real frame (rather than inventing another photo).
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(winner).toHaveAttribute('aria-pressed', 'true');
      await expect(preview).toHaveCount(0);
      await expect(save).toBeEnabled();
    }
    await save.click();
    await expect(dialog).toHaveCount(0);
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]') as FoodMoment[], key);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ mealSelection: { kind: 'unlisted' }, imageUrl: '', time: '', category: 'meal' });
  });
}

test('guest editing a malformed catalog selection requires an explicit valid replacement and preserves original date/time/id', async ({ page }) => {
  const malformed = {
    id: 'matrix-unknown', title: 'Existing meal', label: '', category: 'lunch', date: '2026-01-01',
    time: '13:20', location: '', imageUrl: '', tags: [], createdAt: 123,
    mealSelection: {kind: 'catalog', id: 'unknown'},
  };
  await page.goto('/');
  await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('button', { name: /Log your first meal/ }).click();
  await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(({ key, malformed }) => localStorage.setItem(key, JSON.stringify([malformed])), { key, malformed });
  await page.reload();
  await page.getByTestId('today-visual-journal').click();
  await page.getByTestId('timeline-moment-matrix-unknown').click();
  await page.getByTestId('moment-detail-modal').getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByTestId('visual-meal-dialog');
  const save = dialog.getByRole('button', { name: 'Save meal', exact: true });
  await expect(save).toBeDisabled();
  await expect(dialog.getByTestId('visual-dish-selected')).toHaveCount(0);
  await dialog.getByTestId('visual-dish-shakshuka').click();
  await save.click();
    await expect(dialog).toHaveCount(0);
  const [saved] = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]') as FoodMoment[], key);
  expect(saved).toMatchObject({ id: malformed.id, date: malformed.date, time: malformed.time, createdAt: malformed.createdAt, mealSelection: { kind: 'catalog', id: 'shakshuka' } });
});

for (const locale of ['ar', 'en'] as const) {
  const c = copy[locale];
  test(`guest ${locale}: corrupt persisted JPEG remains unmodified until explicit valid replacement`, async ({ page }) => {
    const invalid = {
      id: 'matrix-corrupt-import', title: 'Imported invalid photograph', label: '', category: 'lunch',
      date: '2026-01-01', time: '13:20', location: '', imageUrl: 'data:image/jpeg;base64,AAAA',
      tags: [], createdAt: 123, mealSelection: { kind: 'own-photo' },
    };
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.language, exact: true }).click();
    await page.getByRole('button', { name: c.first }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(({ key, invalid }) => localStorage.setItem(key, JSON.stringify([invalid])), { key, invalid });
    await page.reload();
    await page.getByTestId('today-visual-journal').click();
    const records = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]') as FoodMoment[], key);
    const open = async () => {
      await page.getByTestId('timeline-moment-matrix-corrupt-import').click();
      await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.edit, exact: true }).click();
    };
    const dialog = page.getByTestId('visual-meal-dialog');
    const save = dialog.getByRole('button', { name: c.save, exact: true });
    await open();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(dialog.getByTestId('visual-meal-photo-preview')).toHaveCount(0);
    await expect(dialog.getByTestId('visual-dish-selected')).toHaveCount(0);
    await expect(save).toBeDisabled();
    expect(await records()).toEqual([invalid]);
    await page.keyboard.press('Escape');
    expect(await records()).toEqual([invalid]);
    await open();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(save).toBeDisabled();
    const choice = dialog.getByTestId('visual-dish-shakshuka');
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await save.click();
    await expect(dialog).toHaveCount(0);
    const [saved] = await records();
    expect(saved).toMatchObject({ id: invalid.id, date: invalid.date, time: invalid.time, createdAt: invalid.createdAt, mealSelection: { kind: 'catalog', id: 'shakshuka' }, imageUrl: '' });
  });

  test(`guest ${locale}: valid imported photo waits for actual decoding, preserves bytes, and ignores stale decode on cancel or reselect`, async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLImageElement.prototype.decode;
      const waiting: (() => Promise<void>)[] = [];
      HTMLImageElement.prototype.decode = function () {
        if (!this.src.startsWith('data:image/jpeg;base64,')) return original.call(this);
        return new Promise<void>((resolve, reject) => {
          waiting.push(() => original.call(this).then(resolve, reject));
        });
      };
      Object.defineProperty(window, '__releaseImportedPhoto', { value: () => Promise.all(waiting.splice(0).map(release => release())) });
    });
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.language, exact: true }).click();
    await page.getByRole('button', { name: c.first }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    const photo = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 32;
      canvas.getContext('2d')!.fillRect(0, 0, 48, 32);
      return canvas.toDataURL('image/jpeg', 0.8);
    });
    const valid = {
      id: 'matrix-valid-import', title: 'Imported photograph', label: '', category: 'lunch',
      date: '2026-01-01', time: '13:20', location: '', imageUrl: photo,
      tags: [], createdAt: 123, mealSelection: { kind: 'own-photo' },
    };
    await page.evaluate(({ key, valid }) => localStorage.setItem(key, JSON.stringify([valid])), { key, valid });
    await page.reload();
    await page.getByTestId('today-visual-journal').click();
    const records = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]') as FoodMoment[], key);
    const open = async () => {
      await page.getByTestId('timeline-moment-matrix-valid-import').click();
      await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.edit, exact: true }).click();
    };
    const release = () => page.evaluate(() => (window as unknown as { __releaseImportedPhoto: () => Promise<void[]> }).__releaseImportedPhoto());
    const dialog = page.getByTestId('visual-meal-dialog');
    const save = dialog.getByRole('button', { name: c.save, exact: true });
    const preview = dialog.getByTestId('visual-meal-photo-preview');
    const pending = async () => {
      await expect(dialog.getByRole('status')).toBeVisible();
      await expect(save).toBeDisabled();
      await expect(preview).toHaveCount(0);
    };
    await open();
    await pending();
    expect(await records()).toEqual([valid]);
    await page.keyboard.press('Escape');
    await release();
    await expect(dialog).toHaveCount(0);
    expect(await records()).toEqual([valid]);
    await open();
    await pending();
    const another = dialog.getByTestId('visual-dish-shakshuka');
    await another.click();
    await release();
    await expect(another).toHaveAttribute('aria-pressed', 'true');
    await expect(preview).toHaveCount(0);
    await expect(save).toBeEnabled();
    await page.keyboard.press('Escape');
    expect(await records()).toEqual([valid]);
    await open();
    await pending();
    await release();
    await expect(preview).toHaveAttribute('src', photo);
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([48, 32]);
    await expect(dialog.getByRole('status')).toHaveCount(0);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toHaveCount(0);
    const [saved] = await records();
    expect(saved).toMatchObject({ id: valid.id, date: valid.date, time: valid.time, createdAt: valid.createdAt, mealSelection: { kind: 'own-photo' }, imageUrl: photo });
  });
}
