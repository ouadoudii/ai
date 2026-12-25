import { test, expect, type Page } from './support/scopedTest';
import { buildCoachFollowUps, type CoachLocale } from '../src/utils/coachFollowUps';

async function verifyChat(page: Page, legacyLocale: CoachLocale, nav: string) {
  await page.addInitScript(({ locale }) => {
    localStorage.setItem('rhythm_language_v1', locale);
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('nimmapp_moments_v2', '[]');
    localStorage.setItem('nimmapp_checkins_v2', '[]');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, { locale: legacyLocale });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId(nav)).toBeVisible();
  await page.getByTestId(nav).click();

  const question = 'How does sleep affect energy?';
  const composer = page.getByTestId('cary-chat-composer');
  await expect(composer).toBeVisible();
  await composer.fill(question);
  await composer.press('Enter');

  const coachReply = page.getByTestId('coach-chat-coach-message').last();
  await expect(coachReply).toBeVisible();
  await expect(coachReply).toContainText(/[\u0600-\u06ff]/);
  await expect(coachReply).not.toContainText(/[A-Za-zÄÖÜäöüß]/);

  const followUps = page.getByTestId('cary-contextual-followups').last();
  await expect(followUps).toBeVisible();
  if (nav === 'mobile-coach-nav') {
    await expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )).toBe(0);
  }
  const next = buildCoachFollowUps(question, 'response', 'ar')[1];
  await expect(followUps.getByRole('button', { name: next, exact: true })).toBeVisible();
  await followUps.getByRole('button', { name: next, exact: true }).click();
  await expect(composer).toHaveValue(next);
}

test.describe('desktop coach', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  for (const legacyLocale of ['de', 'en', 'fr', 'ar'] as const) {
    test('legacy ' + legacyLocale + ' renders Arabic follow-ups in the actual chat', async ({ page }) => {
      await verifyChat(page, legacyLocale, 'desktop-coach-nav');
    });
  }
});

test.describe('mobile coach', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const legacyLocale of ['ar', 'en'] as const) {
    test('legacy ' + legacyLocale + ' renders Arabic follow-ups in the actual chat', async ({ page }) => {
      await verifyChat(page, legacyLocale, 'mobile-coach-nav');
    });
  }
});

for (const { saved, legacy, locale, provider } of [
  { saved: null, legacy: 'fr', locale: 'en', provider: 'ar' },
  { saved: null, legacy: 'de', locale: 'en', provider: 'ar' },
  { saved: 'en', legacy: 'de', locale: 'en', provider: 'ar' },
  { saved: 'en', legacy: 'de', locale: 'en', provider: 'en' },
  { saved: 'ar', legacy: 'fr', locale: 'ar', provider: 'ar' },
  { saved: 'en', legacy: 'fr', locale: 'en', provider: 'fr-with-food' },
  { saved: 'en', legacy: 'ar', locale: 'en', provider: 'en-short' },
  { saved: 'ar', legacy: 'en', locale: 'ar', provider: 'en-with-greeting' },
] as const) {
  test(`coach makes replies actionable for ${saved ?? legacy} → ${locale} (provider ${provider})`, async ({ page }, testInfo) => {
    const question = 'Was passt zu بيض مسلوق + pain complet?';
    const replies = {
      ar: 'يمكنك ملاحظة مستوى طاقتك بعد هذه الوجبة.',
      en: 'You can notice your energy after this meal.',
      'en-short': 'Consider small portions and regular breaks.',
      'fr-with-food': 'Bonjour, comparez votre énergie après chicken bread.',
      'en-with-greeting': 'مرحبا! You can notice your energy after طاجين.',
    };
    const reply = replies[provider];
    const expectedReply = (provider === locale || provider === 'en-short') ? reply
      : locale === 'en' ? 'We can talk about your meals, hunger, fullness or rest today, at a pace that suits you.'
      : undefined;
    const next = locale === 'ar'
      ? 'ما الخطوة الصغيرة التالية التي يمكنني تجربتها؟'
      : 'What is one small next step I could try?';
    const requests: Array<{ query: string; language: string }> = [];
    await page.route('**/api/coach-chat', async route => {
      requests.push(route.request().postDataJSON());
      await route.fulfill({ json: { reply } });
    });
    await page.addInitScript(({ saved, legacy }) => {
      if (saved === null) localStorage.removeItem('rhythm_ui_language_v2');
      else localStorage.setItem('rhythm_ui_language_v2', saved);
      localStorage.setItem('rhythm_language_v1', legacy);
      localStorage.setItem('cary_access_mode_v1', 'guest');
      localStorage.setItem('cary_onboarding_v2_complete', 'true');
      sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    }, { saved, legacy });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('body')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    expect(await page.evaluate(() => localStorage.getItem('rhythm_ui_language_v2'))).toBe(locale);
    const nav = testInfo.project.name === 'android-arabic' ? 'mobile-coach-nav' : 'desktop-coach-nav';
    await page.getByTestId(nav).click();
    const composer = page.getByTestId('cary-chat-composer');
    await composer.fill(question);
    await composer.press('Enter');

    const coachReply = page.getByTestId('coach-chat-coach-message').last();
    if (expectedReply) await expect(coachReply).toHaveText(expectedReply);
    else {
      await expect(coachReply).toContainText(/\p{Script=Arabic}/u);
      await expect(coachReply).not.toContainText(/\p{Script=Latin}/u);
    }
    await expect(coachReply).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(page.getByRole('heading', { name: locale === 'ar' ? 'اسأل المرشد' : 'Ask the Coach' })).toBeVisible();
    await expect(page.getByTestId('coach-chat-user-message')).toHaveText(question);
    const followUps = page.getByTestId('cary-contextual-followups').last();
    await expect(followUps.getByRole('button')).toHaveCount(3);
    const contextualPrompt = followUps.getByRole('button').first();
    await expect(contextualPrompt).toContainText(question);
    await contextualPrompt.click();
    await expect(composer).toHaveValue(await contextualPrompt.innerText());
    await followUps.getByRole('button', { name: next, exact: true }).click();
    await expect(composer).toHaveValue(next);
    await expect(page.getByTestId('coach-chat-user-message')).toHaveCount(1);
    expect(requests).toHaveLength(1);
    expect(requests[0].query.split('\n').at(-1)).toBe(question);
    expect(requests[0].language).toBe(locale);
  });
}
