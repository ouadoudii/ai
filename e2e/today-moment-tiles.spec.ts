import { expect, test } from './support/scopedTest';
import type { DailyCheckIn } from '../src/types';

test.use({ timezoneId: 'UTC' });

const date = '2026-12-09';
const allDone = (['morning', 'midday', 'evening'] as const).map((timeOfDay, index) => ({
  id: `tile-${timeOfDay}`, date, timeOfDay, time: ['08:00', '12:00', '18:00'][index],
  wellbeing: { energyLevel: 3 }, createdAt: index + 1,
})) satisfies DailyCheckIn[];

for (const language of ['ar', 'en'] as const) {
  test(`Today moment tiles stay compact, readable and keyboard-accessible in ${language}`, async ({ page, isMobile }, testInfo) => {
    await page.clock.setFixedTime(new Date(`${date}T18:30:00Z`));
    await page.addInitScript(({ locale, checkIns }) => {
      localStorage.setItem('rhythm_ui_language_v2', locale);
      localStorage.setItem('cary_access_mode_v1', 'guest');
      localStorage.setItem('cary_onboarding_v2_complete', 'true');
      if (!sessionStorage.getItem('nimmapp_checkin_auto_opened')) {
        localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(checkIns));
        localStorage.setItem('nimmapp_moments_v2', '[]');
      }
      sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    }, { locale: language, checkIns: allDone });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');

    const grid = page.locator('.rhythm-today-phases');
    const morning = grid.getByTestId('today-phase-morning');
    const midday = grid.getByTestId('today-phase-midday');
    const evening = grid.getByTestId('today-phase-evening');
    const snack = grid.getByTestId('today-snack');
    const savedText = language === 'ar' ? /راجع أو عدّل/ : /Review or edit/;
    await expect(grid.getByRole('button')).toHaveCount(4);
    for (const tile of [morning, midday, evening]) {
      await expect(tile).toHaveAttribute('data-completed', 'true');
      await expect(tile).toHaveAccessibleName(savedText);
      await expect(tile.locator('.rhythm-moment-action > svg.lucide-check')).toBeVisible();
    }
    await expect(snack).toHaveAccessibleName(language === 'ar' ? /أضف وجبة خفيفة إذا/ : /Add a snack if/);
    const [a, b, c, d] = await Promise.all([morning, midday, evening, snack].map(tile => tile.boundingBox()));
    for (const rect of [a, b, c, d]) {
      expect(rect).not.toBeNull();
      expect(rect!.width).toBeGreaterThanOrEqual(44);
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      expect(rect!.height).toBeLessThan(110);
    }
    if (isMobile) {
      expect(b!.y).toBeGreaterThan(a!.y + a!.height);
      expect(c!.y).toBeGreaterThan(b!.y + b!.height);
      expect(d!.y).toBeGreaterThan(c!.y + c!.height);
    } else {
      expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
      const [start, end] = language === 'ar' ? [b!, a!] : [a!, b!];
      expect(start.x + start.width).toBeLessThan(end.x);
      await morning.focus();
      await page.keyboard.press('Tab');
      await expect(midday).toBeFocused();
      await expect(midday).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Tab');
      await expect(evening).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(snack).toBeFocused();
    }
    await grid.screenshot({ path: testInfo.outputPath(`tiles-${language}.png`) });
    if (isMobile) await page.setViewportSize({ width: 320, height: 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1);

    await page.clock.setFixedTime(new Date(`${date}T13:00:00Z`));
    await page.evaluate(checkIn => localStorage.setItem('nimmapp_checkins_v2', JSON.stringify([checkIn])), allDone[0]);
    await page.reload();
    await expect(midday).toHaveAttribute('data-completed', 'false');
    await expect(midday).not.toHaveAccessibleName(savedText);
    await expect(midday.locator('.rhythm-moment-action > svg.lucide-plus')).toBeVisible();
    await expect(evening).toHaveCount(0);
  });
}
