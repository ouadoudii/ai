import { expect, test } from './support/scopedTest';

test('Today saves a second snack without replacing the first in the journal', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });
  await page.goto('/');

  async function saveSnack(action: RegExp, food: string) {
    await page.getByRole('button', { name: action }).click();
    await page.getByPlaceholder('ابدأ بالكتابة… مثلاً طاجين').fill(food);
    await page.getByRole('button', { name: 'تأكيد', exact: true }).click();
    await page.getByRole('button', { name: 'حفظ الوجبة', exact: true }).click();
  }

  await saveSnack(/أضف وجبة خفيفة إذا/, 'تفاح');
  await expect(page.getByRole('button', { name: /أضف وجبة خفيفة أخرى/ })).toBeVisible();
  await page.reload();
  await saveSnack(/أضف وجبة خفيفة أخرى/, 'موز');
  await expect(page.getByRole('button', { name: /أضف وجبة خفيفة أخرى/ })).toBeVisible();
  await page.reload();

  if (isMobile) await page.getByTestId('mobile-moments-nav').click();
  else await page.getByRole('button', { name: 'لحظات', exact: true }).click();
  await page.getByTestId('timeline-category-snack').click();
  const entries = page.getByTestId('moments-timeline').getByTestId(/^timeline-moment-/);
  await expect(entries).toHaveCount(2);
  await expect(entries.filter({ hasText: 'تفاح' })).toBeVisible();
  await expect(entries.filter({ hasText: 'موز' })).toBeVisible();
});
