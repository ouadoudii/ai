import { expect, test } from './support/scopedTest';

test('morning check-in saves only explicitly answered sleep fields', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('rhythm_language_v1', 'de');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('nimmapp_moments_v2', '[]');
    localStorage.setItem('nimmapp_checkins_v2', '[]');
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify({
      summary: 'Profile', priorities: ['sleep'], preferences: ['simple'], rawIntro: 'Morning rhythm', confirmedAt: Date.now(),
      firstPlan: { title: 'Plan', rationale: 'Rationale', focusAreas: ['sleep'], firstStep: 'Check in', phase: 'morning' }
    }));
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('personal-plan-start').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('وقت النوم').fill('22:30');
  await dialog.getByRole('button', { name: 'خطوة أخيرة', exact: true }).click();
  await dialog.getByRole('button', { name: 'تم', exact: true }).click();

  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]').length)).toBe(1);
  const sleep = await page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]')[0]?.sleep);
  expect(sleep).toEqual({ bedtime: '22:30' });
  await page.screenshot({ path: testInfo.outputPath('daily-checkin-explicit-sleep.png'), fullPage: true });
});
