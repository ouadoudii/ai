import { expect, test } from './support/scopedTest';

test('Arabic workspace keeps capture, check-in, discoveries and saved moments reachable', async ({ page }, info) => {
  const desktop = info.project.name === 'desktop-arabic';
  await page.setViewportSize(desktop ? {width: 1440, height: 900} : {width: 390, height: 844});
  await page.addInitScript(() => {
    localStorage.setItem('rhythm_language_v1', 'fr');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const nav = page.getByRole('navigation', { name: 'التنقل الرئيسي' });
  const today = nav.getByRole('button', { name: 'اليوم', exact: true });
  const discoveries = nav.getByRole('button', { name: 'اكتشافاتك', exact: true });
  const moments = nav.getByRole('button', { name: desktop ? 'لحظات' : 'لحظاتي', exact: true });
  const capture = nav.getByTestId(desktop ? 'desktop-capture-button' : 'primary-capture-button');
  await expect(nav).toHaveCount(1);
  await expect(today).toHaveAttribute('aria-current', 'page');
  await expect(capture).toHaveAccessibleName('سجّل لحظة');

  await capture.click();
  await page.getByRole('button', { name: 'صورة', exact: true }).click();
  const input = page.getByPlaceholder('ابدأ بالكتابة… مثلاً طاجين');
  await input.fill('«tirami»');
  await page.getByRole('button', { name: /^Tiramisu/ }).click();
  await page.getByRole('button', { name: 'حفظ الوجبة', exact: true }).click();
  await expect(page.getByText('تيراميسو', {exact: true}).first()).toBeVisible();
  await page.getByTestId('today-phase-midday').click();
  const checkIn = page.getByRole('dialog');
  await expect(checkIn).toBeVisible();
  await checkIn.getByRole('button', { name: 'خطوة أخيرة', exact: true }).click();
  await checkIn.getByRole('button', { name: 'تم', exact: true }).click();
  await expect(page.getByTestId('today-phase-midday')).toHaveAttribute('data-completed', 'true');

  await discoveries.click();
  await expect(discoveries).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('main h1')).toBeVisible();
  await moments.click();
  await expect(moments).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', {name: 'Tiramisu', exact: true})).toBeVisible();
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await page.reload();
  await expect(today).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('today-phase-midday')).toHaveAttribute('data-completed', 'true');
  await expect(page.getByText('تيراميسو', {exact: true}).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(desktop ? 1440 : 390);
});
