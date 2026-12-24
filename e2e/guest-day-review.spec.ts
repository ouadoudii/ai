import { expect, test } from '@playwright/test';
import type { FoodMoment, DailyCheckIn } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });
const mealsKey = 'nimmapp_moments_v2', checksKey = 'nimmapp_checkins_v2';
const copy = {
  ar: { lang: 'العربية', start: /سجّل أول وجبة/, edit: 'تعديل', remove: 'حذف', save: 'احفظ الوجبة', dinner: 'عشاء', unknown: 'الوقت غير معروف', categoryUnknown: 'الفئة غير معروفة', sleep: 'مدة النوم', wake: 'الشعور عند الاستيقاظ', midday: 'طاقة منتصف اليوم', evening: 'طاقة المساء' },
  en: { lang: 'English', start: /Log your first meal/, edit: 'Edit', remove: 'Delete', save: 'Save meal', dinner: 'Dinner', unknown: 'Time unknown', categoryUnknown: 'Category unknown', sleep: 'Sleep duration', wake: 'Feeling on waking', midday: 'Midday energy', evening: 'Evening energy' },
} as const;
const base = (id: string, date: string, extra: Partial<FoodMoment> = {}): FoodMoment => ({ id, date, title: 'Saved meal', label: 'Meal', category: 'lunch', time: '', location: '', imageUrl: '', tags: [], createdAt: 1, ...extra });
const check = (date: string, phase: DailyCheckIn['timeOfDay'], extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({ id: `visual-checkin:${date}:${phase}`, date, timeOfDay: phase, time: '', createdAt: 1, wellbeing: {}, ...extra });

for (const locale of ['en', 'ar'] as const) {
  const c = copy[locale];
  test(`guest day report ${locale}: actual dates, raw evidence, neutral fallback, returning filters, existing edit/delete`, async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.lang, exact: true }).click();
    await page.getByRole('button', { name: c.start }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
    await page.getByTestId('today-visual-journal').click();
    await expect(page.getByTestId('guest-review-picker')).toHaveCount(0);
    await expect(page.getByTestId('guest-history-cards')).toHaveCount(0);
    const photo = await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 12; canvas.getContext('2d')!.fillRect(0, 0, 12, 12); return canvas.toDataURL('image/jpeg'); });
    const rows = [
      base('catalog', '2026-01-02', { mealSelection: { kind: 'catalog', id: 'shakshuka' }, time: '09:15', category: 'breakfast' }),
      base('own', '2026-01-02', { mealSelection: { kind: 'own-photo' }, category: 'meal', imageUrl: photo }),
      base('corrupt', '2026-01-02', { mealSelection: { kind: 'own-photo' }, imageUrl: 'data:image/jpeg;base64,AAAA', time: '25:00' }),
      base('moment-1', '2026-01-02'), base('blank', '2026-01-02', { title: ' ' }), base('bad-date', '2026-02-30'),
      base('other', '2026-01-01', { mealSelection: { kind: 'unlisted' } }),
    ];
    const checks = [check('2026-01-03', 'morning', { sleep: { durationHours: 6.5, wakeFeeling: 'normal' }, visualObservedAt: { 'sleep.durationHours': 10, 'sleep.wakeFeeling': 10 } }),
      check('2026-01-02', 'midday', { wellbeing: { energyLevel: 2 }, visualObservedAt: { 'wellbeing.energyLevel': 20 } }),
      check('2026-01-02', 'midday', { wellbeing: { energyLevel: 3 }, visualObservedAt: { 'wellbeing.energyLevel': 20 } }),
      check('2026-01-02', 'midday', { time: '03:15', wellbeing: { energyLevel: 5 }, visualObservedAt: { 'wellbeing.energyLevel': 999 } }),
      check('2026-01-02', 'evening', { time: '99:99', wellbeing: { energyLevel: 5 }, visualObservedAt: { 'wellbeing.energyLevel': 1000 } }),
      check('2026-01-04', 'midday', { time: '03:15', wellbeing: { energyLevel: 4 }, visualObservedAt: { 'wellbeing.energyLevel': 1001 } }),
      check('2026-01-05', 'evening', { time: '99:99', wellbeing: { energyLevel: 5 }, visualObservedAt: { 'wellbeing.energyLevel': 1002 } }),
      check('2026-01-02', 'morning', { id: 'voice-checkin-1', sleep: { durationHours: 10 }, visualObservedAt: { 'sleep.durationHours': 30 } })];
    await page.evaluate(({ rows, checks, mealsKey, checksKey }) => { localStorage.setItem(mealsKey, JSON.stringify(rows)); localStorage.setItem(checksKey, JSON.stringify(checks)); }, { rows, checks, mealsKey, checksKey });
    await page.reload();
    await page.getByTestId('today-visual-journal').click();
    const picker = page.getByTestId('guest-review-picker'), selector = page.getByTestId('guest-review-date'), open = page.getByTestId('guest-review-open');
    const report = page.getByTestId('guest-day-review');
    const storage = () => page.evaluate(([mk, ck]) => [localStorage.getItem(mk), localStorage.getItem(ck)], [mealsKey, checksKey]);
    const before = await storage();
    await page.evaluate(() => { const original = Storage.prototype.setItem; const writes: string[] = []; Object.defineProperty(window, '__reviewWrites', { value: writes }); Storage.prototype.setItem = function(key, value) { if (key === 'nimmapp_moments_v2' || key === 'nimmapp_checkins_v2') writes.push(key); return original.call(this, key, value); }; });
    expect(await selector.locator('option').evaluateAll(items => items.map(item => (item as HTMLOptionElement).value))).toEqual(['2026-01-03','2026-01-02','2026-01-01']);
    const cards = page.getByTestId('guest-history-cards');
    const card = page.getByTestId('guest-history-card-2026-01-03');
    await expect(cards.locator('[data-testid^="guest-history-card-"]')).toHaveCount(3);
    await expect(card).toContainText(c.sleep); await expect(card).toContainText(c.wake);
    for (const width of [320,390,1440]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await cards.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      for (const button of await cards.getByRole('button').all()) expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId('timeline-filter-favorites').click();
    await card.focus(); await page.keyboard.press('Enter');
    await expect(page.getByTestId('guest-review-heading')).toBeFocused();
    await expect(report.locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);
    await page.getByTestId('guest-review-back').click();
    await expect(card).toBeFocused();
    await expect(page.getByTestId('timeline-filter-favorites')).toHaveAttribute('aria-pressed', 'true');

    await open.focus(); await page.keyboard.press('Enter');
    await expect(page.getByTestId('guest-review-heading')).toBeFocused();
    await expect(report).toContainText(c.sleep); await expect(report).toContainText(c.wake);
    await expect(report.locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);
    await page.getByTestId('guest-review-back').click();
    await expect(open).toBeFocused();
    await expect(page.getByTestId('timeline-filter-favorites')).toHaveAttribute('aria-pressed', 'true');
    await selector.selectOption('2026-01-02'); await open.click();
    await expect(report.locator('[data-testid^="guest-review-meal-"]')).toHaveCount(3);
    await expect(report).toContainText(c.unknown); await expect(report).toContainText(c.categoryUnknown);
    await expect(report).not.toContainText(c.midday); await expect(report).not.toContainText(c.evening); await expect(report).not.toContainText('25:00');
    await expect(report.getByTestId('guest-review-meal-catalog')).toContainText('09:15');
    await expect.poll(async () => report.getByTestId('guest-review-meal-own').locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(report.getByTestId('guest-review-meal-corrupt').locator('img')).toHaveCount(0);
    for (const width of [320,390,1440]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await report.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      for (const button of await report.getByRole('button').all()) expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    expect(await storage()).toEqual(before);
    expect(await page.evaluate(() => (window as unknown as { __reviewWrites: string[] }).__reviewWrites)).toEqual([]);
    await page.getByTestId('guest-review-back').click(); await expect(picker).toBeVisible(); await expect(selector).toHaveValue('2026-01-02');
    await selector.selectOption('2026-01-01'); await open.click();
    await report.getByTestId('guest-review-meal-other').click();
    await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.edit, exact: true }).click();
    const editor = page.getByTestId('visual-meal-dialog'); await editor.getByRole('button', { name: c.dinner, exact: true }).click(); await editor.getByRole('button', { name: c.save, exact: true }).click();
    await expect(report.getByTestId('guest-review-meal-other')).toContainText(c.dinner);
    await report.getByTestId('guest-review-meal-other').click(); page.once('dialog', event => event.accept());
    await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.remove, exact: true }).click();
    await expect(report).toHaveCount(0); await expect(open).toBeFocused();
    await expect(selector.locator('option')).toHaveCount(2);
    await page.reload(); await page.getByTestId('today-visual-journal').click(); await expect(selector.locator('option')).toHaveCount(2);
    expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]').some((row: FoodMoment) => row.id === 'other'), mealsKey)).toBe(false);
  });
}

for (const locale of ['en', 'ar'] as const) {
  const c = copy[locale];
  test(`guest direct history cards ${locale}: cap, fallback focus, actual dates and no writes`, async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.lang, exact: true }).click();
    await page.getByRole('button', { name: c.start }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
    const rows = [
      ...Array.from({ length: 7 }, (_, index) => base(`actual-${index}`, `2025-01-0${index + 1}`, { mealSelection: { kind: 'unlisted' } })),
      base('future', '2999-01-01'), base('bad-date', '2025-02-30'),
      base('moment-1', '2025-02-01'), base('duplicate', '2025-02-02'), base('duplicate', '2025-02-03'),
    ];
    await page.evaluate(({ rows, mealsKey }) => localStorage.setItem(mealsKey, JSON.stringify(rows)), { rows, mealsKey });
    await page.reload();
    await page.getByTestId('today-visual-journal').click();
    const cards = page.getByTestId('guest-history-cards');
    const selector = page.getByTestId('guest-review-date');
    const open = page.getByTestId('guest-review-open');
    const first = page.getByTestId('guest-history-card-2025-01-07');
    const snapshot = () => page.evaluate(([mk, ck]) => [localStorage.getItem(mk), localStorage.getItem(ck)], [mealsKey, checksKey]);
    const before = await snapshot();
    const writes = await page.evaluate(() => { const original = Storage.prototype.setItem; const list: string[] = []; Object.defineProperty(window, '__historyWrites', { value: list }); Storage.prototype.setItem = function(key, value) { if (key === 'nimmapp_moments_v2' || key === 'nimmapp_checkins_v2') list.push(key); return original.call(this, key, value); }; return list; });
    expect(writes).toEqual([]);
    await expect(cards.locator('[data-testid^="guest-history-card-"]')).toHaveCount(5);
    expect(await cards.getByRole('button').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-testid')))).toEqual(['2025-01-07','2025-01-06','2025-01-05','2025-01-04','2025-01-03'].map(date => `guest-history-card-${date}`));
    await expect(selector.locator('option')).toHaveCount(7);
    await selector.selectOption('2025-01-01'); await open.click();
    await expect(page.getByTestId('guest-review-meal-actual-0')).toBeVisible();
    await page.getByTestId('guest-review-back').click(); await expect(open).toBeFocused();
    await first.click(); await expect(page.getByTestId('guest-review-meal-actual-6')).toBeVisible();
    await page.getByTestId('guest-review-back').click(); await expect(first).toBeFocused();
    expect(await snapshot()).toEqual(before);
    expect(await page.evaluate(() => (window as unknown as { __historyWrites: string[] }).__historyWrites)).toEqual([]);
    await first.click();
    await page.getByTestId('guest-review-meal-actual-6').click();
    page.once('dialog', event => event.accept());
    await page.getByTestId('moment-detail-modal').getByRole('button', { name: c.remove, exact: true }).click();
    await expect(first).toHaveCount(0); await expect(open).toBeFocused();
    await expect(page.getByTestId('guest-history-card-2025-01-02')).toBeVisible();
    await expect(page.getByTestId('guest-day-review')).toHaveCount(0);
    await page.reload(); await page.getByTestId('today-visual-journal').click();
    await expect(first).toHaveCount(0); await expect(selector.locator('option')).toHaveCount(6);
  });
}
