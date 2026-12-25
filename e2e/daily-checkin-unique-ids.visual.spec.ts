import { expect, test } from './support/scopedTest';

test('daily check-in persists distinct collision-resistant linked entity ids', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('rhythm_language_v1', 'de');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    if (localStorage.getItem('nimmapp_moments_v2') === null) localStorage.setItem('nimmapp_moments_v2', '[]');
    if (localStorage.getItem('nimmapp_checkins_v2') === null) localStorage.setItem('nimmapp_checkins_v2', '[]');
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify({
      summary: 'Profile', priorities: ['meal'], preferences: ['simple'], rawIntro: 'Midday rhythm', confirmedAt: Date.now(),
      firstPlan: { title: 'Plan', rationale: 'Rationale', focusAreas: ['meal'], firstStep: 'Check in', phase: 'midday' }
    }));
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('personal-plan-start').click();
  const dialog = page.getByRole('dialog');
  const mealInput = dialog.getByPlaceholder('ماذا أكلت؟ ابحث أو اكتب…');
  await mealInput.fill('Unique id meal');
  await mealInput.press('Enter');
  await dialog.getByRole('button', { name: 'خطوة أخيرة', exact: true }).click();
  await dialog.getByRole('button', { name: 'تم', exact: true }).click();

  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]').length)).toBe(1);
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]').length)).toBe(1);

  const persisted = await page.evaluate(() => ({
    checkIn: JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]')[0],
    moment: JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]')[0]
  }));

  expect(persisted.checkIn.id).toMatch(/^user-checkin-\d+-[0-9a-z-]+$/i);
  expect(persisted.moment.id).toMatch(/^moment-\d+-[0-9a-z-]+$/i);
  expect(persisted.moment.id).not.toBe(persisted.checkIn.id);
  expect(persisted.moment.tags).toContain(`source-checkin:${persisted.checkIn.id}`);

  await page.reload();
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]').length)).toBe(1);
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]').length)).toBe(1);
  const afterReload = await page.evaluate(() => ({
    checkIn: JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]')[0],
    moment: JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]')[0]
  }));
  expect(afterReload.checkIn.id).toBe(persisted.checkIn.id);
  expect(afterReload.moment.id).toBe(persisted.moment.id);
  expect(afterReload.moment.tags).toContain(`source-checkin:${persisted.checkIn.id}`);
  await page.screenshot({ path: testInfo.outputPath('daily-checkin-unique-ids.png'), fullPage: true });
});
