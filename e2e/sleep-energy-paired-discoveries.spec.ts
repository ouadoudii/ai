import { expect, test, type Page } from './support/scopedTest';
import type { DailyCheckIn } from '../src/types';

const shortNights: DailyCheckIn[] = Array.from({ length: 7 }, (_, i) => ({
  id: `user-sleep-${i}`,
  date: `2026-10-0${i + 1}`,
  time: '08:00',
  timeOfDay: 'morning',
  sleep: { durationHours: 6 },
  wellbeing: { energyLevel: 1 }, // A morning value is not a later measurement.
  createdAt: Date.UTC(2026, 9, i + 1, 8),
}));

function laterEnergy(i: number, energyLevel?: number): DailyCheckIn {
  return {
    id: `user-energy-${i}`,
    date: `2026-10-0${i + 1}`,
    time: '15:00',
    timeOfDay: 'midday',
    wellbeing: { energyLevel },
    createdAt: Date.UTC(2026, 9, i + 1, 15),
  };
}

async function openGuestToday(page: Page, checks: DailyCheckIn[]) {
  await page.addInitScript(seed => {
    localStorage.setItem('nimmapp_moments_v2', '[]');
    localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(seed));
    localStorage.setItem('rhythm_language_v1', 'ar');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, checks);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
}

test('seven short nights without later energy remain learning in Arabic', async ({ page }) => {
  await openGuestToday(page, [...shortNights, laterEnergy(0), laterEnergy(7, 2)]);
  await expect(page.getByText('بدأنا نرى شيئاً يتكرر')).toHaveCount(0);
  await page.getByRole('button', { name: 'اكتشافاتك', exact: true }).click();
  await expect(page.locator('[data-pattern-id="learning"]')).toBeVisible();
  await expect(page.locator('[data-pattern-id="sleep-energy"]')).toHaveCount(0);
  await expect(page.getByText('اكتشاف واضح')).toHaveCount(0);
  await expect(page.getByTestId('ask-cary-sleep-energy')).toHaveCount(0);
});

test('two paired dates count as two and open an editable, unsent Arabic Coach draft', async ({ page }) => {
  const later = laterEnergy(1, 4);
  await openGuestToday(page, [...shortNights, laterEnergy(0, 2), later, { ...later, id: 'same-reading-copy' }]);
  await expect(page.getByRole('heading', { name: 'ملاحظات عن نومك وطاقتك' })).toBeVisible();
  await page.getByRole('button', { name: 'اكتشافاتك', exact: true }).click();
  const card = page.locator('[data-pattern-id="sleep-energy"]');
  await expect(card).toBeVisible();
  await expect(card.getByText('بداية ملاحظة')).toBeVisible();
  await expect(card.getByTestId('pattern-evidence')).toContainText('في 1 من أصل 2');
  await expect(card.getByTestId('pattern-evidence')).toContainText('لا تُثبت أن النوم كان السبب');
  await expect(card.getByTestId('pattern-experiment')).toContainText('إذا أحببت');
  const evidence = await card.getByTestId('pattern-evidence').innerText();

  await card.getByTestId('ask-cary-sleep-energy').click();
  const composer = page.getByTestId('cary-chat-composer');
  const draft = await composer.inputValue();
  expect(draft).toContain(evidence);
  await expect(page.getByText(draft, { exact: true })).toHaveCount(0);
  await composer.fill(`${draft} وماذا أسجّل؟`);
  await expect(composer).toHaveValue(`${draft} وماذا أسجّل؟`);
});

test('seven complete dates with zero low readings describe observations without a clear-discovery claim', async ({ page }) => {
  await openGuestToday(page, [...shortNights, ...shortNights.map((_, index) => laterEnergy(index, 4))]);
  const todayPriorities = page.getByTestId('today-priorities');
  await expect(todayPriorities).toContainText('في 0 من أصل 7');
  await expect(todayPriorities).toContainText('ملاحظات من عدة أيام');
  await expect(todayPriorities.getByTestId('today-priority-next-step')).toContainText('إذا أحببت');
  await expect(page.getByText('نمط متكرر')).toHaveCount(0);
  await expect(page.getByText('بدأت الليالي الأقصر وانخفاض الطاقة لاحقاً تظهر معاً في بياناتك.')).toHaveCount(0);

  await page.getByRole('button', { name: 'اكتشافاتك', exact: true }).click();
  const card = page.locator('[data-pattern-id="sleep-energy"]');
  await expect(card.getByTestId('pattern-evidence')).toContainText('في 0 من أصل 7');
  await expect(card.getByText('ملاحظات من عدة أيام')).toBeVisible();
  await expect(card.getByText('اكتشاف واضح')).toHaveCount(0);
});
