import { expect, test, type Page } from './support/scopedTest';
import type { DailyCheckIn, TimeOfDayPhase } from '../src/types';

test.use({ timezoneId: 'UTC' });

const today = '2026-12-09';
const check = (timeOfDay: TimeOfDayPhase, id = timeOfDay as string, date = today): DailyCheckIn => ({
  id, date, time: '12:00', timeOfDay, wellbeing: { energyLevel: 3 }, createdAt: 1,
});
const statuses = {
  ar: ['٠ من ٣ تسجيلات', '١ من ٣ تسجيلات', '٢ من ٣ تسجيلات', '٣ من ٣ تسجيلات'],
  en: ['0 of 3 check-ins', '1 of 3 check-ins', '2 of 3 check-ins', '3 of 3 check-ins'],
};
async function setUp(page: Page, locale: 'en' | 'ar', checks: DailyCheckIn[], photoGuest = false) {
  await page.clock.setFixedTime(new Date(`${today}T13:00:00Z`));
  await page.addInitScript(({ locale, checks, photoGuest, today }) => {
    if (sessionStorage.getItem('today-progress-seeded')) return;
    localStorage.setItem('rhythm_ui_language_v2', locale);
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_guest_meal_first_v1', String(photoGuest));
    localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(checks));
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify([
      { id: 'independent-snack', date: today, time: '12:15', title: 'Apple', category: 'snack',
        imageUrl: '', notes: '', tags: [], createdAt: 1 },
    ]));
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    sessionStorage.setItem('today-progress-seeded', 'true');
  }, { locale, checks, photoGuest, today });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
}

for (const locale of ['ar', 'en'] as const) {
  test(`Today progress is localized and fits the regular layout in ${locale}`, async ({ page, isMobile }) => {
    await setUp(page, locale, [check('morning', 'checkin-3'), check('midday', 'old-midday', '2026-12-08')]);
    const row = page.getByTestId('today-phase-progress');
    await expect(row.getByRole('status')).toHaveText(statuses[locale][0]);
    await expect(row.locator('[data-completed="false"]')).toHaveCount(3);
    await expect(row.locator('a,button,input,[tabindex],[contenteditable]')).toHaveCount(0);

    for (const width of isMobile ? [320, 390] : [1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const geometry = await row.evaluate(element => {
        const { left, right } = element.getBoundingClientRect();
        const markers = [...element.querySelectorAll('li')].map(node => node.getBoundingClientRect().left);
        return { left, right, markers, scrollWidth: document.documentElement.scrollWidth };
      });
      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(width);
      expect(geometry.scrollWidth).toBeLessThanOrEqual(width);
      expect(geometry.markers[0] > geometry.markers[1]).toBe(locale === 'ar');
      expect(geometry.markers[1] > geometry.markers[2]).toBe(locale === 'ar');
    }

    const completed = [check('morning'), check('midday'), check('evening')];
    await page.evaluate(checks => localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(checks)), completed);
    await page.clock.setFixedTime(new Date(`${today}T18:30:00Z`));
    await page.reload();
    await expect(row.getByRole('status')).toHaveText(statuses[locale][3]);
    await expect(row.locator('[data-completed="true"] svg.lucide-check')).toHaveCount(3);
    await expect(page.getByTestId('voice-home-mic')).toHaveAttribute('data-full-day-recap', 'false');

    await page.clock.setFixedTime(new Date('2026-12-10T00:01:00Z'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(row.getByRole('status')).toHaveText(statuses[locale][0]);
  });

  test(`Photo-first guests do not see the regular progress row in ${locale}`, async ({ page }) => {
    await setUp(page, locale, [check('morning')], true);
    await expect(page.getByTestId('today-visual-meal')).toBeVisible();
    await expect(page.getByTestId('today-organic-hero')).toHaveCount(0);
    await expect(page.getByTestId('today-phase-progress')).toHaveCount(0);
  });
}

test('A save advances the existing count once, and editing does not add a phase', async ({ page }) => {
  await setUp(page, 'en', [check('morning', 'morning-one'), check('morning', 'morning-duplicate')]);
  const row = page.getByTestId('today-phase-progress');
  const status = row.getByRole('status');
  await expect(status).toHaveText(statuses.en[1]);
  await expect(row.locator('[data-phase="morning"] svg.lucide-check')).toHaveCount(1);
  const midday = page.getByTestId('today-phase-midday');
  const dialog = page.getByRole('dialog', { name: 'How is your day going?' });
  const next = dialog.getByRole('button', { name: 'One more step', exact: true });
  const energy = dialog.getByRole('slider', { name: 'How is your energy right now?' });
  await midday.click();
  await next.click();
  await energy.fill('4');
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(status).toHaveText(statuses.en[2]);
  await expect(row.locator('[data-phase="midday"] svg.lucide-check')).toHaveCount(1);

  await midday.click();
  await next.click();
  await expect(energy).toHaveValue('4');
  await energy.fill('5');
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(status).toHaveText(statuses.en[2]);
  await page.reload();
  await expect(status).toHaveText(statuses.en[2]);
});
