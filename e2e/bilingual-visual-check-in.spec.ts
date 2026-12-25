import { expect, test, type Page } from './support/scopedTest';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });
const ui = {
  en: { gate: /Log your first meal/, mealSave: 'Save meal', dish: 'Shakshuka', unlisted: 'My dish isn’t here', check: 'Quick check-in', save: 'Save answers', energyLater: 'You can record your energy from midday.', low: 'Low', high: 'High', sleep: 'How long did you sleep? (optional)', remove: 'Remove my answer', hunger: 'Moderately hungry', fullness: 'Comfortably full' },
  ar: { gate: /سجّل أول وجبة/, mealSave: 'احفظ الوجبة', dish: 'شكشوكة', unlisted: 'طبقي ليس هنا', check: 'اطمئنان سريع', save: 'احفظ الإجابات', energyLater: 'يمكنك تسجيل الطاقة ابتداءً من منتصف اليوم.', low: 'منخفضة', high: 'مرتفعة', sleep: 'كم ساعة نمت؟ (اختياري)', remove: 'احذف إجابتي', hunger: 'جوع متوسط', fullness: 'شعرت بشبع مريح' },
};
const freeze = async (page: Page, hour: number) => {
  const stamp = await page.evaluate(hour => new Date(2026, 10, 30, hour).valueOf(), hour);
  await page.clock.setFixedTime(stamp);
};
const read = (page: Page) => page.evaluate(() => ({
  checkIns: JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]') as DailyCheckIn[],
  meals: JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]') as FoodMoment[],
}));
const setLanguage = (page: Page, locale: 'ar' | 'en') =>
  page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: locale === 'en' ? 'English' : 'العربية' }).click();
const newer = '2026-11-30';

for (const locale of ['ar', 'en'] as const) {
  test(`visual guest ${locale} records only explicit same-day sleep, later energy and a chosen pictured meal, then edits without duplicates`, async ({ page, context }) => {
    const copy = ui[locale];
    const requests: string[] = [];
    await page.route(/(supabase\.co|huggingface\.co|hf\.co)\//, route => route.abort());
    page.on('request', request => { if (!['GET','HEAD','OPTIONS'].includes(request.method()) || /\/api\//.test(request.url())) requests.push(request.url()); });
    await page.goto('/');
    await freeze(page, 9);
    await setLanguage(page, locale);
    await page.getByRole('button', { name: copy.gate }).click();
    const mealDialog = page.getByTestId('visual-meal-dialog');
    await mealDialog.getByRole('button', { name: copy.dish, exact: true }).click();
    await mealDialog.getByRole('button', { name: copy.mealSave }).click();
    await expect(mealDialog).toHaveCount(0);
    await page.getByTestId('today-visual-meal').click();
    await mealDialog.getByRole('button', { name: copy.unlisted }).click();
    await mealDialog.getByRole('button', { name: copy.mealSave }).click();
    await expect(mealDialog).toHaveCount(0);
    const [notListed, pictured] = (await read(page)).meals;
    const older: DailyCheckIn = {
      id: 'voice-checkin-earlier', date: newer, time: '07:00', timeOfDay: 'morning', createdAt: 1,
      sleep: { durationHours: 7.25, wakeFeeling: 'exhausted' },
      wellbeing: { note: 'Historical note', energyLevel: 2 }, voiceExplicitFields: ['sleep.durationHours'],
    };
    await page.evaluate(({ older, pictured }) => {
      localStorage.setItem('nimmapp_checkins_v2', JSON.stringify([older]));
      const meals = JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]');
      localStorage.setItem('nimmapp_moments_v2', JSON.stringify([...meals, { ...pictured, id: 'yesterday-pictured', date: '2026-11-29' }]));
    }, { older, pictured });
    await page.reload();
    await freeze(page, 9);
    await context.setOffline(true);
    const opener = page.getByTestId('today-visual-check-in');
    const dialog = page.getByTestId('visual-check-in-dialog');
    const duration = dialog.getByRole('combobox', { name: copy.sleep });
    await opener.click();
    await expect(dialog).toHaveAccessibleName(copy.check);
    await expect(dialog.locator('input, textarea, [contenteditable]')).toHaveCount(0);
    await expect(dialog.getByText(copy.energyLater)).toBeVisible();
    await expect(dialog.getByRole('button', { name: copy.save })).toBeDisabled();
    await expect(duration).toHaveValue('7.25');
    await expect(dialog.getByTestId(`check-in-meal-${notListed.id}`)).toHaveCount(0);
    await expect(dialog.getByTestId('check-in-meal-yesterday-pictured')).toHaveCount(0);
    await duration.selectOption('6');
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    expect((await read(page)).checkIns).toEqual([older]);
    await page.keyboard.press('Enter');
    await duration.selectOption('6.5');
    await dialog.getByRole('button', { name: copy.save }).click();
    await expect(dialog).toHaveCount(0);
    const morning = (await read(page)).checkIns.find(row => row.id.startsWith('visual-checkin:'))!;
    expect(morning.sleep).toEqual({ durationHours: 6.5 });
    expect(morning.wellbeing).toEqual({});

    await freeze(page, 14);
    await opener.click();
    await expect(dialog.getByText(copy.energyLater)).toHaveCount(0);
    const energy = dialog.getByTestId('visual-energy-check-in');
    await energy.getByRole('button', { name: new RegExp(`· ${copy.low}$`) }).click();
    await expect(dialog.getByText(copy.fullness)).toHaveCount(0);
    await dialog.getByTestId(`check-in-meal-${pictured.id}`).click();
    await dialog.getByRole('button', { name: new RegExp(`· ${copy.hunger}$`) }).click();
    await dialog.getByRole('button', { name: copy.fullness, exact: true }).click();
    await dialog.getByRole('button', { name: copy.save }).click();
    await expect(dialog).toHaveCount(0);
    const reported = await read(page);
    expect(reported.checkIns).toHaveLength(3);
    expect(reported.checkIns).toContainEqual(older);
    expect(reported.checkIns.find(row => row.timeOfDay === 'midday')?.wellbeing).toEqual({ energyLevel: 2 });
    expect(reported.meals.find(item => item.id === pictured.id)).toMatchObject({ hungerLevel: 3, mealFullness: 'comfortably-full' });
    expect(reported.meals.find(item => item.id === notListed.id)).toEqual(notListed);

    await context.setOffline(false);
    await page.reload();
    await freeze(page, 15);
    const other = locale === 'ar' ? 'en' : 'ar';
    const alternate = ui[other];
    await setLanguage(page, other);
    await expect(page.locator('html')).toHaveAttribute('dir', other === 'ar' ? 'rtl' : 'ltr');
    await opener.click();
    await expect(dialog.getByRole('combobox', { name: alternate.sleep })).toHaveValue('6.5');
    await expect(energy.getByRole('button', { name: new RegExp(`· ${alternate.low}$`) })).toHaveAttribute('aria-pressed', 'true');
    await energy.getByRole('button', { name: new RegExp(`· ${alternate.high}$`) }).click();
    await dialog.getByTestId('visual-sleep-check-in').getByRole('button', { name: alternate.remove }).click();
    await dialog.getByRole('button', { name: alternate.save }).click();
    await expect(dialog).toHaveCount(0);
    const edited = await read(page);
    expect(edited.checkIns).toHaveLength(2);
    expect(edited.checkIns).toContainEqual(older);
    expect(edited.checkIns.find(row => row.timeOfDay === 'midday')?.wellbeing).toEqual({ energyLevel: 4 });
    expect(edited.meals).toEqual(reported.meals);
    await opener.click();
    await expect(dialog.getByRole('combobox', { name: alternate.sleep })).toHaveValue('7.25');
    await expect(energy.getByRole('button', { name: new RegExp(`· ${alternate.high}$`) })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    expect(requests).toEqual([]);
  });
}

test('Discoveries in both languages does not inflate real evidence after correcting one earlier voice answer', async ({ page }) => {
  await page.route(/(supabase\.co|huggingface\.co|hf\.co)\//, route => route.abort());
  const earlier: DailyCheckIn[] = [
    { id: 'voice-checkin-proof', date: newer, time: '07:30', timeOfDay: 'morning',
      createdAt: 100, sleep: { durationHours: 8 }, wellbeing: {}, voiceExplicitFields: ['sleep.durationHours'] },
    { id: 'independent-earlier-check', date: newer, time: '11:15', timeOfDay: 'midday', createdAt: 200, wellbeing: { energyLevel: 2 } },
    { id: 'independent-later-check', date: newer, time: '14:00', timeOfDay: 'midday', createdAt: 300, wellbeing: { energyLevel: 4 } },
  ];
  const unstamped: DailyCheckIn = {
    id: `visual-checkin:${newer}:morning`, date: newer, time: '', timeOfDay: 'morning',
    createdAt: 500, visualObservedAt: {}, sleep: { durationHours: 5 }, wellbeing: {},
  };
  await page.addInitScript(({ earlier, unstamped }) => {
    if (localStorage.getItem('b02-evidence-seeded')) return;
    localStorage.setItem('b02-evidence-seeded', 'yes');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify({ summary: 'Synthetic browser guest', confirmedAt: 1 }));
    localStorage.setItem('nimmapp_checkins_v2', JSON.stringify([...earlier, unstamped]));
  }, { earlier, unstamped });
  await page.goto('/');
  await freeze(page, 9);
  const verifyEvidence = async () => {
    await page.getByRole('navigation').getByRole('button', { name: 'اكتشافاتك', exact: true }).click();
    await expect(page.getByTestId('orientation-data-basis')).toContainText('سجّلت 3 من اللحظات حتى الآن');
    await expect(page.locator('[data-pattern-id="learning"]')).toContainText('3 لحظات');
    await setLanguage(page, 'en');
    await expect(page.getByTestId('orientation-data-basis')).toContainText('3 moments recorded so far');
    await expect(page.locator('[data-pattern-id="learning"]')).toContainText('3 moments');
    await setLanguage(page, 'ar');
  };
  await verifyEvidence();
  await page.evaluate(() => localStorage.setItem('rhythm_guest_meal_first_v1', 'true'));
  await page.reload();
  await freeze(page, 9);
  await page.getByTestId('today-visual-check-in').click();
  const dialog = page.getByTestId('visual-check-in-dialog');
  const duration = dialog.getByRole('combobox', { name: ui.ar.sleep });
  await expect(duration).toHaveValue('8');
  await duration.selectOption('6.5');
  await dialog.getByRole('button', { name: ui.ar.save }).click();
  await expect(dialog).toHaveCount(0);
  const written = (await read(page)).checkIns;
  expect(written).toHaveLength(4);
  expect(written.filter(row => !row.id.startsWith('visual-checkin:'))).toEqual(earlier);
  expect(written.find(row => row.id === unstamped.id)).toMatchObject({
    sleep: { durationHours: 6.5 },
    visualObservedAt: { 'sleep.durationHours': expect.any(Number) },
  });
  await page.evaluate(() => localStorage.removeItem('rhythm_guest_meal_first_v1'));
  await page.reload();
  await verifyEvidence();
});

for (const locale of ['ar', 'en'] as const) {
  for (const intervening of [false, true]) {
    test(`visual guest ${locale} reports verified partial save and ${intervening ? 'refuses intervening cross-tab journal changes' : 'retries only missing answers'}`, async ({ page, context, baseURL }) => {
      const copy = ui[locale];
      await context.route('**/*', route => route.request().url().startsWith(baseURL!) ? route.continue() : route.abort());
      await page.goto('/');
      await freeze(page, 14);
      await setLanguage(page, locale);
      await page.getByRole('button', { name: copy.gate }).click();
      const mealDialog = page.getByTestId('visual-meal-dialog');
      await mealDialog.getByRole('button', { name: copy.dish, exact: true }).click();
      await mealDialog.getByRole('button', { name: copy.mealSave }).click();
      await expect(mealDialog).toHaveCount(0);
      const before = await read(page);
      expect(before.meals[0].mealFullness).toBeUndefined();
      expect(before.checkIns).toEqual([]);
      await page.getByTestId('today-visual-check-in').click();
      const dialog = page.getByTestId('visual-check-in-dialog');
      await dialog.getByTestId('visual-energy-check-in').getByRole('button', { name: new RegExp(`· ${copy.low}$`) }).click();
      await dialog.getByTestId(`check-in-meal-${before.meals[0].id}`).click();
      await dialog.getByRole('button', { name: copy.fullness, exact: true }).click();
      await page.evaluate(() => {
        const set = Storage.prototype.setItem;
        let mealWritten = false;
        Storage.prototype.setItem = function(key, value) {
          if (key === 'nimmapp_checkins_v2') throw new DOMException('synthetic check-in denial', 'QuotaExceededError');
          if (key === 'nimmapp_moments_v2') {
            if (mealWritten) throw new DOMException('synthetic rollback denial', 'QuotaExceededError');
            mealWritten = true;
          }
          return set.call(this, key, value);
        };
        (window as Window & { restoreSyntheticStorage?: () => void }).restoreSyntheticStorage = () => { Storage.prototype.setItem = set; };
      });
      await dialog.getByRole('button', { name: copy.save }).click();
      await expect(dialog.getByRole('alert')).toHaveText(locale === 'ar'
        ? 'حُفظت بعض الإجابات فقط على هذا الجهاز. يمكنك إعادة محاولة حفظ الإجابات نفسها أو الإغلاق ومراجعة السجل.'
        : 'Only some answers were saved on this device. Retry the same answers, or close and review your journal.');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: copy.fullness, exact: true })).toBeDisabled();
      const partial = await read(page);
      expect(partial.meals).toEqual([{ ...before.meals[0], mealFullness: 'comfortably-full' }]);
      expect(partial.checkIns).toEqual([]);
      await page.evaluate(() => (window as Window & { restoreSyntheticStorage?: () => void }).restoreSyntheticStorage?.());

      // A real second tab and reload observe identical durable data, including
      // the answer that survived the failed rollback.
      const other = await context.newPage();
      await other.goto('/');
      await freeze(other, 14);
      await other.reload();
      await expect(other.getByTestId('guest-day-hub')).toBeVisible();
      expect(await read(other)).toEqual(partial);
      await other.getByTestId('today-visual-check-in').click();
      const otherDialog = other.getByTestId('visual-check-in-dialog');
      await otherDialog.getByTestId(`check-in-meal-${before.meals[0].id}`).click();
      await expect(otherDialog.getByRole('button', { name: copy.fullness, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await other.keyboard.press('Escape');
      await expect(otherDialog).toHaveCount(0);
      if (intervening) {
        await other.getByTestId('today-visual-meal').click();
        const secondMeal = other.getByTestId('visual-meal-dialog');
        await secondMeal.getByRole('button', { name: copy.unlisted }).click();
        await secondMeal.getByRole('button', { name: copy.mealSave }).click();
        await expect(secondMeal).toHaveCount(0);
      }
      const retryBefore = await read(other);
      await dialog.getByRole('button', { name: copy.save }).click();
      if (intervening) {
        await expect(dialog.getByRole('alert')).toHaveText(locale === 'ar'
          ? 'تعذّر التأكد مما حُفظ على هذا الجهاز. أغلق النافذة وأعد تحميل الصفحة وراجع السجل قبل المحاولة من جديد.'
          : 'We could not confirm which answers were saved on this device. Close, reload and review your journal before trying again.');
        await expect(dialog.getByRole('button', { name: copy.save })).toBeDisabled();
        expect(await read(page)).toEqual(retryBefore);
      } else {
        await expect(dialog).toHaveCount(0);
        const committed = await read(page);
        expect(committed.meals).toEqual(partial.meals);
        expect(committed.checkIns).toHaveLength(1);
        expect(committed.checkIns[0].wellbeing.energyLevel).toBe(2);
        await page.reload();
        await expect(page.getByTestId('guest-day-hub')).toBeVisible();
        expect(await read(page)).toEqual(committed);
      }
      await other.close();
    });
  }
}
