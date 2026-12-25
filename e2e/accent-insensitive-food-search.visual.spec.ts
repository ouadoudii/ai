import { test, expect } from './support/scopedTest';

async function seedLegacyFrenchGuest(page: any) {
  await page.addInitScript(() => {
    localStorage.setItem('rhythm_language_v1', 'fr');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('nimmapp_moments_v2', '[]');
    localStorage.setItem('nimmapp_checkins_v2', '[]');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });
}

test('Arabic meal capture still finds accented French foods typed without accents', async ({ page }) => {
  await seedLegacyFrenchGuest(page);
  await page.route('**/api/locale', async (route: any) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ country: 'FR' }),
  }));
  await page.route('**/api/food-autocomplete', async (route: any) => route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: '{}',
  }));

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: 'سجّل لحظة' }).first().click();
  await page.getByRole('button', { name: 'صورة', exact: true }).click();

  const input = page.getByPlaceholder('ابدأ بالكتابة… مثلاً طاجين');
  await expect(input).toBeVisible();
  await input.fill('«creme bru»');

  const suggestion = page.getByRole('button', { name: /^Crème brûlée/ });
  await expect(suggestion).toBeVisible();
  await suggestion.click();
  await expect(input).toHaveValue('');

  await page.getByRole('button', { name: 'حفظ الوجبة', exact: true }).click();
  await expect(page.getByText('كريم بروليه', { exact: true })).toBeVisible();

  const storedTitle = await page.evaluate(() => {
    const moments = JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]');
    return moments[0]?.title;
  });
  expect(storedTitle).toBe('Crème brûlée');
});
