import { expect, test } from './support/scopedTest';

for (const locale of ['ar', 'en'] as const) {
  for (const mealFirst of [false, true]) {
    for (const width of [320, 390]) {
      test(`mobile dock marks the active destination: ${locale}, ${mealFirst ? 'photo guest' : 'returning guest'}, ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.addInitScript(({ locale, mealFirst }) => {
          localStorage.setItem('rhythm_ui_language_v2', locale);
          localStorage.setItem('cary_access_mode_v1', 'guest');
          localStorage.setItem('cary_onboarding_v2_complete', 'true');
          localStorage.setItem('rhythm_guest_meal_first_v1', String(mealFirst));
          sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
        }, { locale, mealFirst });
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');

        const moments = page.getByTestId('mobile-moments-nav');
        const nav = page.getByRole('navigation').filter({ has: moments });
        const today = nav.getByRole('button', { name: locale === 'ar' ? 'اليوم' : 'Today', exact: true });
        const current = nav.locator('[aria-current="page"]');
        const capture = nav.getByTestId('primary-capture-button');
        const destinations = nav.getByRole('button');

        await expect(nav).toBeVisible();
        await expect(destinations).toHaveCount(mealFirst ? 5 : 6);
        await expect(current).toHaveCount(1);
        await expect(today).toHaveAttribute('aria-current', 'page');
        await expect(today.locator('span[aria-hidden="true"]')).toHaveCSS('background-color', 'rgb(245, 223, 183)');
        await expect(today.locator('svg')).toHaveCSS('stroke-width', '2.75px');
        await expect(moments.locator('svg')).toHaveCSS('stroke-width', '2px');

        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const geometry = await nav.evaluate((element) => ({
          ...{ viewport: window.innerWidth, documentWidth: document.documentElement.scrollWidth },
          bottomPadding: Number.parseFloat(getComputedStyle(element).paddingBottom),
          boxes: [...element.querySelectorAll('button')].map(button => {
            const { left, right, width, height, bottom } = button.getBoundingClientRect();
            return { left, right, width, height, bottom };
          }).sort((a, b) => a.left - b.left),
        }));
        expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewport);
        expect(geometry.bottomPadding).toBeGreaterThanOrEqual(10);
        geometry.boxes.forEach((box, index, boxes) => {
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(geometry.viewport);
          expect(box.bottom).toBeLessThanOrEqual(844 - geometry.bottomPadding);
          if (index > 0) expect(box.left + 0.01).toBeGreaterThanOrEqual(boxes[index - 1].right);
        });

        await capture.focus();
        await page.keyboard.press('Tab');
        if (mealFirst) {
          const discoveries = nav.getByTestId('mobile-discoveries-nav');
          await expect(discoveries).toBeFocused();
          await expect(discoveries).toHaveCSS('outline-style', 'solid');
          await page.keyboard.press('Enter');
          await expect(page.getByTestId('guest-sleep-energy-heading')).toBeFocused();
          await expect(current).toHaveCount(1);
          await expect(discoveries).toHaveAttribute('aria-current', 'page');
          await expect(discoveries.locator('span[aria-hidden="true"]')).toHaveCSS('background-color', 'rgb(245, 223, 183)');
          await expect(discoveries.locator('svg')).toHaveCSS('stroke-width', '2.75px');
          await expect(today.locator('svg')).toHaveCSS('stroke-width', '2px');
          await expect(today.locator('span[aria-hidden="true"]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await today.click();
          await expect(page.getByTestId('guest-day-hub')).toBeVisible();
          await expect(current).toHaveCount(1);
          await expect(today).toHaveAttribute('aria-current', 'page');
          await expect(today.locator('span[aria-hidden="true"]')).toHaveCSS('background-color', 'rgb(245, 223, 183)');
          await expect(today.locator('svg')).toHaveCSS('stroke-width', '2.75px');
          await expect(discoveries.locator('svg')).toHaveCSS('stroke-width', '2px');
        } else {
          await expect(today).toBeFocused();
          await expect(today).toHaveCSS('outline-style', 'solid');
        }
        await moments.click();
        await expect(page.getByTestId('moments-timeline')).toBeVisible();
        await expect(current).toHaveCount(1);
        await expect(moments).toHaveAttribute('aria-current', 'page');
        await expect(moments.locator('span[aria-hidden="true"]')).toHaveCSS('background-color', 'rgb(245, 223, 183)');
        await expect(moments.locator('svg')).toHaveCSS('stroke-width', '2.75px');
        await expect(today.locator('svg')).toHaveCSS('stroke-width', '2px');
        await expect(today.locator('span[aria-hidden="true"]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      });
    }
  }
}
