import { expect, test } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] }, timezoneId: 'Pacific/Auckland' });
const keys = ['nimmapp_moments_v2', 'nimmapp_checkins_v2'];
const meal = (id: string, date: string, extra: Partial<FoodMoment> = {}): FoodMoment => ({ id, date, title: 'Recorded meal', category: 'breakfast', time: '', label: '', location: '', imageUrl: '', tags: [], createdAt: 1, ...extra });
const check = (date: string, phase: DailyCheckIn['timeOfDay'], extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({ id: `visual-checkin:${date}:${phase}`, date, timeOfDay: phase, time: '', createdAt: 1, wellbeing: {}, ...extra });
const copy = { en: { lang: 'English', first: /Log your first meal/, back: 'Back to Today', edit: 'Edit', dinner: 'Dinner', save: 'Save meal', remove: 'Delete', today: 'Today' }, ar: { lang: 'العربية', first: /سجّل أول وجبة/, back: 'العودة إلى اليوم', edit: 'تعديل', dinner: 'عشاء', save: 'احفظ الوجبة', remove: 'حذف', today: 'اليوم' } } as const;

for (const locale of ['ar', 'en'] as const) test(`guest insights ${locale}: real day counts, local dates, direct review, no writes, edit/delete and responsive layout`, async ({ page }) => {
  const c = copy[locale];
  await page.clock.install({ time: new Date('2026-01-09T01:00:00Z') }); // Jan 9, 14:00 Auckland
  await page.goto('/');
  await page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: c.lang, exact: true }).click();
  await page.getByRole('button', { name: c.first }).click(); await expect(page.getByTestId('visual-meal-dialog')).toBeVisible(); await page.keyboard.press('Escape');
  const overview = page.getByTestId('guest-insights-overview'), open = page.getByTestId('today-visual-discoveries'), review = page.getByTestId('guest-insights-review');
  await open.click(); await expect(page.getByTestId('guest-sleep-energy-heading')).toBeFocused();
  await expect(overview).toHaveAttribute('data-observed-days', '0'); await expect(page.getByTestId('guest-insights-empty')).toBeVisible(); await expect(review).toHaveCount(0);
  await page.getByRole('button', { name: c.back }).click(); await expect(open).toBeFocused();
  const rows = [meal('latest', '2026-01-09', {mealSelection:{kind:'catalog',id:'shakshuka'}}), meal('earlier', '2026-01-08'), meal('moment-1','2026-01-07'), meal('future', '2026-01-10'), meal('invalid','2026-01-06',{time:'99:99'}), meal('future-clock','2026-01-09',{time:'14:30'}), meal('dup','2026-01-05'), meal('dup','2026-01-04')];
  const checks = [check('2026-01-08','morning',{sleep:{wakeFeeling:'normal'},visualObservedAt:{'sleep.wakeFeeling':10}}), check('2026-01-08','midday',{time:'12:00',wellbeing:{energyLevel:3},visualObservedAt:{'wellbeing.energyLevel':20}}), check('2026-01-07','morning',{sleep:{durationHours:7},visualObservedAt:{'sleep.durationHours':10}}), check('2026-01-06','midday',{id:'legacy',time:'12:00',wellbeing:{energyLevel:4}})];
  await page.evaluate(({ keys, rows, checks }) => { localStorage.setItem(keys[0], JSON.stringify(rows)); localStorage.setItem(keys[1], JSON.stringify(checks)); }, { keys, rows, checks });
  await page.reload();
  const snapshot = () => page.evaluate(keys => keys.map(k => localStorage.getItem(k)), keys);
  const before = await snapshot();
  await page.evaluate(keys => { const original = Storage.prototype.setItem; const writes: string[] = []; Object.defineProperty(window, '__overviewWrites', { value: writes }); Storage.prototype.setItem = function(k, v) { if(keys.includes(k)) writes.push(k); return original.call(this,k,v); }; }, keys);
  await open.click(); await expect(overview).toHaveAttribute('data-observed-days', '3');
  const numbers = await page.evaluate(locale => [0,1,2].map(n => new Intl.NumberFormat(locale).format(n)), locale);
  await expect(page.getByTestId('guest-insights-count-meal')).toHaveText(numbers[2]); await expect(page.getByTestId('guest-insights-count-sleep')).toHaveText(numbers[2]); await expect(page.getByTestId('guest-insights-count-energy')).toHaveText(numbers[1]);
  await expect(overview.locator('[data-testid^="guest-insights-label-"]')).toHaveCount(3);
  await expect(review).toHaveAttribute('data-review-date', '2026-01-09');
  await page.addStyleTag({ content: '[data-testid^="guest-insights-label-"] span { font-family: "DejaVu Sans", Arial, sans-serif !important; font-size: 15px !important; font-weight: 800 !important; letter-spacing: 0.04em !important }' });
  await page.evaluate(() => document.fonts.ready);
  for(const width of [320,390,1440]) {
    await page.setViewportSize({width,height:844});
    expect(await overview.evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    expect((await review.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    for (const label of await overview.locator('[data-testid^="guest-insights-label-"] span').all()) {
      const lines = await label.evaluate(el => {const range = document.createRange(); range.selectNodeContents(el); const bounds = el.getBoundingClientRect(); return [...range.getClientRects()].filter(r=>r.width>0).every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1);});
      expect(lines).toBe(true);
    }
  }
  await review.focus(); await page.keyboard.press('Enter');
  const report = page.getByTestId('guest-day-review'); await expect(report).toBeVisible(); await expect(page.getByTestId('guest-review-heading')).toBeFocused(); await expect(report.getByTestId('guest-review-meal-latest')).toBeVisible();
  expect(await snapshot()).toEqual(before); expect(await page.evaluate(() => (window as unknown as {__overviewWrites:string[]}).__overviewWrites)).toEqual([]);
  await page.getByTestId('guest-review-back').click(); await expect(page.getByTestId('guest-review-date')).toHaveValue('2026-01-09');
  await page.getByTestId('guest-review-open').click(); await report.getByTestId('guest-review-meal-latest').click();
  await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.edit,exact:true}).click();
  const editor = page.getByTestId('visual-meal-dialog'); await editor.getByRole('button',{name:c.dinner,exact:true}).click(); await editor.getByRole('button',{name:c.save,exact:true}).click();
  await expect(report.getByTestId('guest-review-meal-latest')).toContainText(c.dinner);
  await page.getByRole('button',{name:c.today,exact:true}).filter({visible:true}).click(); await open.click(); await expect(overview).toHaveAttribute('data-observed-days','3'); await expect(review).toHaveAttribute('data-review-date','2026-01-09');
  await review.click(); await report.getByTestId('guest-review-meal-latest').click(); page.once('dialog', d=>d.accept()); await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.remove,exact:true}).click();
  await page.getByRole('button',{name:c.today,exact:true}).filter({visible:true}).click(); await open.click(); await expect(overview).toHaveAttribute('data-observed-days','2'); await expect(review).toHaveAttribute('data-review-date','2026-01-08');
  await page.clock.setSystemTime(new Date('2026-01-09T01:30:00Z'));
  await review.click(); // stale date: refresh rather than silently open another report
  await expect(report).toHaveCount(0); await expect(overview).toHaveAttribute('data-observed-days','3'); await expect(review).toHaveAttribute('data-review-date','2026-01-09');
  await page.clock.setSystemTime(new Date('2026-01-09T11:00:00Z')); await page.evaluate(()=>window.dispatchEvent(new Event('focus'))); await expect(overview).toHaveAttribute('data-observed-days','4'); await expect(review).toHaveAttribute('data-review-date','2026-01-10');
  await review.click(); await expect(report.getByTestId('guest-review-meal-future')).toBeVisible();
  await page.getByRole('button',{name:c.today,exact:true}).filter({visible:true}).click(); await page.getByTestId('today-visual-journal').click(); await expect(report).toHaveCount(0); await expect(page.getByTestId('guest-review-picker')).toBeVisible();
});
