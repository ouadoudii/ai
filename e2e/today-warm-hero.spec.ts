import { expect, test } from './support/scopedTest';

test.use({ timezoneId: 'UTC' });

for (const language of ['ar', 'en'] as const) {
  test(`Today uses a compact, readable warm hero in ${language}`, async ({ page, isMobile }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-12-09T12:00:00Z'));
    await page.addInitScript(locale => {
      localStorage.setItem('rhythm_ui_language_v2', locale);
      localStorage.setItem('cary_access_mode_v1', 'guest');
      localStorage.setItem('cary_onboarding_v2_complete', 'true');
      localStorage.setItem('rhythm_heart_note_seed_v1', 'rhythm-visual-smoke');
      sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    }, language);
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');

    const hero = page.getByTestId('today-organic-hero');
    const voice = hero.getByTestId('voice-home-mic');
    await expect(hero.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(hero.getByTestId('daily-heart-note')).toBeVisible();
    await expect(hero.getByTestId('personal-plan-home-card')).toBeVisible();
    await expect(voice).toHaveAccessibleName(/\S/);

    const design = await hero.evaluate(element => {
      const button = element.querySelector('[data-testid="voice-home-mic"]')!;
      const heading = element.querySelector('h1')!;
      const canvas = getComputedStyle(element);
      const luminance = (color: string) => {
        const channels = color.match(/\d+/g)!.slice(0, 3).map(value => {
          const channel = Number(value) / 255;
          return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
        });
        return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
      };
      const canvasLight = luminance(canvas.backgroundColor);
      return {
        canvasLight,
        inkContrast: (canvasLight + .05) / (luminance(getComputedStyle(heading).color) + .05),
        voiceOffset: button.getBoundingClientRect().top - element.getBoundingClientRect().top,
        voiceHeight: button.getBoundingClientRect().height,
        fitsViewport: document.documentElement.scrollWidth <= window.innerWidth + 1,
      };
    });
    expect(design.canvasLight).toBeGreaterThan(.8);
    expect(design.inkContrast).toBeGreaterThanOrEqual(4.5);
    expect(design.voiceOffset).toBeLessThan(isMobile ? 350 : 180);
    expect(design.voiceHeight).toBeGreaterThanOrEqual(44);
    expect(design.fitsViewport).toBe(true);
    if (isMobile) {
      const date = await hero.locator('.rhythm-today-date').boundingBox();
      const languageChoice = await page.getByRole('group').and(page.getByTestId('ui-language-choice')).boundingBox();
      const account = await page.getByRole('button', { name: language === 'ar' ? 'فتح الحساب' : 'Open account', exact: true }).boundingBox();
      expect(date).not.toBeNull();
      expect(languageChoice).not.toBeNull();
      expect(account).not.toBeNull();
      expect(date!.y).toBeGreaterThanOrEqual(Math.max(languageChoice!.y + languageChoice!.height, account!.y + account!.height) + 4);
    }
    await page.screenshot({ path: testInfo.outputPath(`warm-hero-${language}.png`) });
  });
}
