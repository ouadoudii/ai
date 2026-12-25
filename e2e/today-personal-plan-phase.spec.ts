import { expect, test, type Page } from './support/scopedTest';
import type { DailyCheckIn } from '../src/types';

test.use({ timezoneId: 'UTC' });

const today = '2026-12-09';
const checks = [
  { id: 'yesterday-midday', date: '2026-12-08', timeOfDay: 'midday', time: '12:00', wellbeing: {}, createdAt: 1 },
  { id: 'today-morning', date: today, timeOfDay: 'morning', time: '08:00', wellbeing: {}, createdAt: 2 },
] satisfies DailyCheckIn[];

async function setUpReturningProfile(page: Page, language: string, checkIns: DailyCheckIn[], phase: DailyCheckIn['timeOfDay']) {
  await page.addInitScript(({ language, checkIns, phase }) => {
    if (sessionStorage.getItem('nimmapp_checkin_auto_opened')) return;
    const profile = JSON.parse(localStorage.getItem('rhythm_e2e_intro_fixture') || '{}');
    profile.firstPlan.phase = phase;
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify(profile));
    localStorage.setItem('rhythm_ui_language_v2', language);
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('nimmapp_moments_v2', '[]');
    localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(checkIns));
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, { language, checkIns, phase });
}

const locales = {
  ar: {
    dir: 'rtl',
    later: 'منتصف يومك · متاح ابتداءً من 11:00',
    pending: 'منتصف يومك · لم يتم التسجيل بعد',
    completed: 'منتصف يومك · تم التسجيل',
    start: 'ابدأ تسجيل منتصف اليوم',
    review: 'راجع وعدّل',
    title: 'كيف يسير يومك؟',
    next: 'خطوة أخيرة',
    energy: 'كيف طاقتك الآن؟',
    done: 'تم',
    save: 'حفظ التعديلات',
  },
  en: {
    dir: 'ltr',
    later: 'Your midday · Available from 11:00',
    pending: 'Your midday · Check-in not yet completed',
    completed: 'Your midday · Check-in completed',
    start: 'Start midday check-in',
    review: 'Review and edit',
    title: 'How is your day going?',
    next: 'One more step',
    energy: 'How is your energy right now?',
    done: 'Done',
    save: 'Save changes',
  },
};

for (const [language, copy] of Object.entries(locales)) {
  test(`Today exposes and updates the personal plan phase in ${language}`, async ({ page, isMobile }, testInfo) => {
    await page.clock.setFixedTime(new Date(`${today}T10:59:00Z`));
    await setUpReturningProfile(page, language, checks, 'midday');

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator('html')).toHaveAttribute('dir', copy.dir);
    await expect(page.getByTestId('today-organic-hero')).toBeVisible();
    const card = page.getByTestId('personal-plan-home-card');
    const status = card.getByRole('status');
    const start = card.getByRole('button', { name: copy.start, exact: true });
    await expect(card).toHaveCount(1);
    await expect(status).toHaveText(copy.later);
    await expect(start).toBeDisabled();
    await expect(start).toHaveAccessibleDescription(copy.later);

    await page.clock.setFixedTime(new Date(`${today}T11:00:00Z`));
    await page.reload();
    await expect(status).toHaveText(copy.pending);
    await expect(start).toBeEnabled();
    await expect(start).toHaveAccessibleDescription(copy.pending);
    await start.focus();
    await start.press('Enter');

    const dialog = page.getByRole('dialog', { name: copy.title });
    const next = dialog.getByRole('button', { name: copy.next, exact: true });
    const energy = dialog.getByRole('slider', { name: copy.energy });
    await next.click();
    await energy.fill('4');
    await dialog.getByRole('button', { name: copy.done, exact: true }).click();

    const review = card.getByRole('button', { name: copy.review, exact: true });
    await expect(dialog).toHaveCount(0);
    await expect(review).toHaveAccessibleDescription(copy.completed);
    await expect(status).toHaveText(copy.completed);
    const readCheckIns = () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]') as DailyCheckIn[]);
    const [saved] = await readCheckIns();
    expect(saved).toMatchObject({ date: today, timeOfDay: 'midday', time: '11:00', wellbeing: { energyLevel: 4 } });

    await page.reload();
    await expect(status).toBeVisible();
    await expect(review).toBeEnabled();
    await expect(review).toHaveAccessibleDescription(copy.completed);
    const bounds = await card.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await card.evaluate(element => element.scrollIntoView({ block: 'center' }));
    await card.screenshot({ path: testInfo.outputPath(`today-plan-${language}.png`) });
    if (isMobile) await review.tap();
    else await review.click();
    await next.click();
    await expect(energy).toHaveValue('4');
    await energy.fill('5');
    await dialog.getByRole('button', { name: copy.save, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(readCheckIns).toEqual([{ ...saved, wellbeing: { ...saved.wellbeing, energyLevel: 5 } }, ...checks]);
  });
}

test('Today can review a saved evening check-in while midday is missing', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${today}T17:30:00Z`));
  await setUpReturningProfile(page, 'en', [
    { id: 'saved-evening', date: today, timeOfDay: 'evening', time: '18:30', wellbeing: { energyLevel: 2 }, createdAt: 3 },
  ], 'evening');
  await page.goto('/');

  const review = page.getByTestId('personal-plan-home-card').getByRole('button', { name: 'Review and edit', exact: true });
  await expect(review).toHaveAccessibleDescription('Your evening · Check-in completed');
  await review.click();
  const dialog = page.getByRole('dialog', { name: 'How did today feel?' });
  await dialog.getByRole('button', { name: 'One more step', exact: true }).click();
  await expect(dialog.getByRole('slider', { name: 'How is your energy right now?' })).toHaveValue('2');
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeEnabled();
});
