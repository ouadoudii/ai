import { expect, test } from './support/scopedTest';

test('generic daily check-in uses midday policy at 17:00', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const RealDate = Date;
    const fixedNow = new RealDate(2026, 8, 24, 17, 0, 0, 0).getTime();
    class FixedDate extends RealDate {
      constructor(...args: ConstructorParameters<typeof Date>) {
        super(args.length ? args[0] : fixedNow);
      }
      static now() { return fixedNow; }
    }
    Object.setPrototypeOf(FixedDate, RealDate);
    // @ts-expect-error Browser regression test intentionally fixes the wall clock.
    window.Date = FixedDate;

    localStorage.setItem('rhythm_language_v1', 'de');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('nimmapp_moments_v2', '[]');
    localStorage.setItem('nimmapp_checkins_v2', '[]');
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify({
      summary: 'Profile', priorities: ['meal'], preferences: ['simple'], rawIntro: 'Phase policy', confirmedAt: fixedNow,
      firstPlan: { title: 'Plan', rationale: 'Rationale', focusAreas: ['meal'], firstStep: 'Check in', phase: 'midday' }
    }));
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });

  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('personal-plan-start').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('منتصف يومك · 1/2', { exact: true })).toBeVisible();
  await expect(dialog.locator('#daily-checkin-title')).toHaveText('كيف يسير يومك؟');
  await page.screenshot({ path: testInfo.outputPath('daily-checkin-shared-phase-policy.png'), fullPage: true });
});
