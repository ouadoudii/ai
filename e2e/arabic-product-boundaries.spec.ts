import { expect, test } from './support/scopedTest';

test('Arabic account validation and first-run welcome do not use the browser locale', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('rhythm_language_v1', 'de');
    localStorage.removeItem('cary_access_mode_v1');
    localStorage.removeItem('cary_onboarding_v2_complete');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: /تسجيل الدخول.*استخدم حساباً/ }).click();
  const email = page.getByRole('textbox', { name: 'البريد الإلكتروني' });
  const password = page.getByLabel('كلمة المرور');
  const submit = page.getByRole('button', { name: 'تسجيل الدخول', exact: true });
  await submit.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription('أدخل بريدك الإلكتروني.');
  await expect.poll(() => email.evaluate(input => (input as HTMLInputElement).validationMessage))
    .toBe('أدخل بريدك الإلكتروني.');
  await email.fill('not-an-email');
  await submit.click();
  await expect.poll(() => email.evaluate(input => (input as HTMLInputElement).validationMessage))
    .toBe('أدخل بريداً إلكترونياً صالحاً.');
  await email.fill('qa@example.invalid');
  await submit.click();
  await expect(password).toBeFocused();
  await expect.poll(() => password.evaluate(input => (input as HTMLInputElement).validationMessage))
    .toBe('أدخل كلمة المرور.');
  await page.getByRole('button', { name: 'رجوع' }).click();
  await page.getByRole('button', { name: /ابدأ على هذا الجهاز/ }).click();
  await expect(page.getByRole('heading', { name: 'اكتشف ما يساعدك لتشعر بأفضل حال.' })).toBeVisible();
  await expect(page.getByText('ريثم', { exact: true })).toBeVisible();
  await expect(page.getByText('Rhythm', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'ابدأ اكتشاف إيقاعي' }).click();
  await expect(page.getByRole('heading', { name: 'اكتشف ما يساعدك لتشعر بأفضل حال.' })).toHaveCount(0);
});

test('Arabic Coach shows legacy meals without injecting old interface labels or rewriting titles', async ({ page }, testInfo) => {
  const title = 'نص tajine poulet';
  const id = 'legacy-arabic-boundary';
  await page.addInitScript(({ id, title }) => {
    localStorage.setItem('rhythm_language_v1', 'fr');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    if (sessionStorage.getItem(id)) return;
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    localStorage.setItem('nimmapp_checkins_v2', '[]');
    localStorage.setItem('rhythm_e2e_coach_fixture', JSON.stringify([
      { id: 'old-user', sender: 'user', text: 'Was passt zu tajine الدجاج?', timestamp: '11:00 AM' },
      { id: 'old-coach', sender: 'coach', text: 'Alte Antwort', timestamp: '11:01 AM', suggestions: ['Alte Frage', null, 12] },
      { id: 'irregular-coach', sender: 'coach', text: 'ملاحظة سابقة', timestamp: '11:02 AM', suggestions: { text: 'invalid' } },
    ]));
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify([{
      id, title, date, time: '11:45', category: 'lunch', label: 'Altes Mittagessen',
      notes: 'ma note personnelle', tags: [], createdAt: Date.now(),
      coachFeedback: { title: 'Alter Hinweis', message: 'Alte Bewertung für طاجين', badge: 'Genuss', type: 'praise' },
    }]));
    sessionStorage.setItem(id, 'true');
  }, { id, title });
  await page.goto('/');
  const nav = page.getByTestId(testInfo.project.name === 'android-arabic' ? 'mobile-coach-nav' : 'desktop-coach-nav');
  await nav.click();
  await expect(page.getByTestId('coach-chat-user-message')).toHaveText('Was passt zu tajine الدجاج?');
  await expect(page.getByTestId('coach-chat-coach-message')).toHaveText(['هذه الرسالة السابقة غير متاحة بالعربية.', 'ملاحظة سابقة']);
  await expect(page.getByText('Alte Frage', { exact: true })).toHaveCount(0);
  const card = page.getByRole('button', { name: new RegExp(title) });
  await expect(card).toBeVisible();
  await expect(card).toContainText('غداء');
  await expect(card).not.toContainText(/Altes Mittagessen|Alte Bewertung|Genuss/);
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText(title);
  await expect(page.getByRole('dialog')).toContainText('ma note personnelle');
  await page.reload();
  await nav.click();
  await expect(card).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('moment.coach.session.v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation)))).toContain('Alte Antwort');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]'));
  expect(stored[0]).toMatchObject({ id, title, label: 'Altes Mittagessen', notes: 'ma note personnelle',
    coachFeedback: { message: 'Alte Bewertung für طاجين', badge: 'Genuss' } });
});
