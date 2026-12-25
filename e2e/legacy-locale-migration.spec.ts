import { expect, test } from './support/scopedTest';
import type { FoodMoment } from '../src/types';

const historical = {
  id: 'locale-history',
  title: 'طاجين Crème brûlée',
  label: 'Abendessen',
  category: 'dinner',
  date: '2026-01-01',
  time: '19:00',
  notes: 'مع خبز · café au lait · ohne Zucker',
  location: 'الرباط',
  imageUrl: '',
  tags: ['avec pain'],
  createdAt: 1,
} satisfies FoodMoment;

test('a legacy preference migrates on the bookmarked account landing path and the journal works offline', async ({ context, page }, testInfo) => {
  await page.addInitScript(record => {
    if (sessionStorage.getItem('legacy-locale-history-seeded')) return;
    sessionStorage.setItem('legacy-locale-history-seeded', 'true');
    localStorage.removeItem('rhythm_ui_language_v2');
    localStorage.setItem('rhythm_language_v1', 'fr');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify([record]));
    localStorage.setItem('nimmapp_checkins_v2', '[]');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, historical);

  await page.route('**/api/**', route => route.abort());
  const response = await page.goto('/?auth=confirmed#rhythm-main');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/\?auth=confirmed#rhythm-main$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('body')).toHaveAttribute('dir', 'ltr');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const journal = navigation.getByRole('button', { name: /^(my )?moments$/i });
  const language = page.getByTestId('ui-language-choice').filter({ visible: true });
  const row = page.getByTestId('timeline-moment-locale-history');
  const readJournal = () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]'));

  await context.setOffline(true);
  await journal.click();
  await expect(row).toContainText(historical.title);
  await row.click();
  const detail = page.getByRole('dialog', { name: historical.title });
  await expect(detail).toContainText(historical.notes);
  await detail.getByRole('button', { name: 'Close', exact: true }).click();
  const mixedTitle = 'طاجين café mit Brot';
  const mixedNote = 'ملحوظة · sans sucre · without sugar';
  await page.getByTestId(testInfo.project.name === 'android-arabic' ? 'primary-capture-button' : 'desktop-capture-button').click();
  await page.locator('[data-capture-method="text"]').click();
  const input = page.getByPlaceholder('Start typing… e.g. chicken pasta');
  await input.fill(mixedTitle);
  await input.press('Enter');
  await page.getByRole('button', { name: 'Add a note', exact: true }).click();
  await page.getByPlaceholder('Optional context…').fill(mixedNote);
  await page.getByRole('button', { name: 'Save meal', exact: true }).click();
  await expect.poll(readJournal).toEqual(expect.arrayContaining([
    historical,
    expect.objectContaining({ title: mixedTitle, notes: mixedNote }),
  ]));
  const journalAfterCapture = await readJournal();
  expect(journalAfterCapture).toHaveLength(2);

  await expect(language.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  await language.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('body')).toHaveAttribute('dir', 'rtl');
  await expect(row).toContainText(historical.title);
  expect(await readJournal()).toEqual(journalAfterCapture);

  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('body')).toHaveAttribute('dir', 'rtl');
  expect(await page.evaluate(() => localStorage.getItem('rhythm_ui_language_v2'))).toBe('ar');
  expect(await page.evaluate(() => localStorage.getItem('rhythm_language_v1'))).toBe('fr');
  expect(await readJournal()).toEqual(journalAfterCapture);
});
