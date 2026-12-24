import { expect, test, type Page } from '@playwright/test';
import type { DailyCheckIn } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });

const copy = {
  en: {
    guest: /Log your first meal/, heading: 'Sleep and energy', learning: 'Still learning', back: 'Back to Today', hide: 'Hide suggestion', show: 'Show suggestion',
    tooEarly: 'You can record your energy from midday.', action: 'Record your energy now', energyDialog: 'Energy check-in', save: 'Save answers', recorded: 'already recorded', low: 'Low',
  },
  ar: {
    guest: /سجّل أول وجبة/, heading: 'النوم والطاقة', learning: 'ما زلنا نتعلّم', back: 'العودة إلى اليوم', hide: 'أخفِ الاقتراح', show: 'أظهر الاقتراح',
    tooEarly: 'يمكنك تسجيل الطاقة ابتداءً من منتصف اليوم.', action: 'سجّل طاقتك الآن', energyDialog: 'تسجيل الطاقة', save: 'احفظ الإجابات', recorded: 'مسجّلة بالفعل', low: 'منخفضة',
  },
};

const date = '2026-11-30';
const pair = (day: string, energyLevel = 4): DailyCheckIn[] => [
  { id: `sleep-${day}`, date: day, timeOfDay: 'morning', time: '', sleep: { durationHours: 6 }, wellbeing: {}, createdAt: 100 },
  { id: `energy-${day}`, date: day, timeOfDay: 'midday', time: '12:30', wellbeing: { energyLevel }, createdAt: 200 },
];
const freeze = async (page: Page, hour: number) => {
  const stamp = await page.evaluate(hour => new Date(2026, 10, 30, hour).valueOf(), hour);
  await page.clock.setFixedTime(stamp);
};
const reads = (page: Page) => page.evaluate(() => ({
  checkIns: JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]') as DailyCheckIn[],
  meals: localStorage.getItem('nimmapp_moments_v2'),
  hidden: localStorage.getItem('rhythm_guest_sleep_energy_suggestion_v1'),
}));
const setLanguage = (page: Page, locale: 'ar' | 'en') =>
  page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: locale === 'en' ? 'English' : 'العربية' }).click();

for (const locale of ['ar', 'en'] as const) {
  const t = copy[locale];
  async function ready(page: Page, hour: number, records: DailyCheckIn[]) {
    const mutations: string[] = [];
    await page.route(/(supabase\.co|huggingface\.co|hf\.co)\//, route => route.abort());
    page.on('request', request => { if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || /\/api\//.test(request.url())) mutations.push(request.url()); });
    await page.goto('/');
    await freeze(page, hour);
    await setLanguage(page, locale);
    await page.getByRole('button', { name: t.guest }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
    await page.evaluate(records => localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(records)), records);
    await page.reload();
    await freeze(page, hour);
    return mutations;
  }

  test(`guest ${locale}: warm-offline local discoveries, neutral zero, reversible hide, no egress or observation write`, async ({ page, context }) => {
    const records = [...pair('2026-11-29'), ...pair('2026-11-28', 3), ...pair('2026-12-01', 1), ...pair(date, 1)];
    const mutations = await ready(page, 9, records);
    const initial = await reads(page);
    await context.setOffline(true);
    const today = page.getByTestId('today-visual-discoveries');
    await today.focus();
    await today.press('Enter');
    const heading = page.getByRole('heading', { name: t.heading });
    await expect(heading).toBeFocused();
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(page.getByTestId('guest-sleep-energy-card')).toHaveCount(1);
    const evidence = page.getByTestId('guest-paired-sleep-energy');
    await expect(evidence).toContainText(locale === 'ar' ? /[٠0] من أصل [٢2]/ : '0 of 2');
    await expect(evidence).toContainText(locale === 'ar' ? 'لا تُثبت' : 'don’t show that sleep caused it');
    await expect(page.getByText(t.tooEarly)).toBeVisible();
    await expect(page.getByRole('button', { name: t.action })).toHaveCount(0);
    const screen = page.getByTestId('guest-sleep-energy-discoveries');
    await expect(screen.locator('input, textarea, [contenteditable]')).toHaveCount(0);
    await expect(screen.getByRole('button', { name: /send|remind|أرسل|تذكير/i })).toHaveCount(0);
    await page.getByRole('button', { name: t.hide }).click();
    const show = page.getByRole('button', { name: t.show });
    await expect(show).toBeFocused();
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText(t.tooEarly)).toBeHidden();
    await expect(evidence).toBeVisible();
    const other = locale === 'ar' ? 'en' : 'ar';
    await setLanguage(page, other);
    await expect(page.getByRole('button', { name: copy[other].show })).toHaveAttribute('aria-expanded', 'false');
    await expect(evidence).toBeVisible();
    await setLanguage(page, locale);
    await page.getByRole('button', { name: t.back }).click();
    await expect(today).toBeFocused();
    expect(await reads(page)).toEqual({ ...initial, hidden: 'hidden' });

    await context.setOffline(false);
    // The previous document used a frozen clock and was offline. Set the
    // expected clock before navigation, and check the newly mounted Arabic/
    // English shell and persisted preference before exercising its pointer
    // navigation. Font completion avoids clicking during RTL layout reflow.
    await freeze(page, 9);
    await page.reload();
    await freeze(page, 9);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect(today).toBeVisible();
    expect(await reads(page)).toEqual({ ...initial, hidden: 'hidden' });
    await today.click();
    await expect(heading).toBeFocused();
    await expect(screen).toBeVisible();
    await expect(show).toBeVisible();
    await expect(show).toHaveAttribute('aria-expanded', 'false');
    await expect(evidence).toBeVisible();
    await expect(page.getByText(t.tooEarly)).toBeHidden();
    await show.click();
    await expect(page.getByRole('button', { name: t.hide })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText(t.tooEarly)).toBeVisible();
    expect(await reads(page)).toEqual({ ...initial, hidden: 'shown' });
    expect(mutations).toEqual([]);
  });

  test(`guest ${locale}: one paired day stays learning; existing energy-only check-in returns without any write until explicit save`, async ({ page, context }) => {
    const records = [...pair('2026-11-29'), { ...pair(date)[0], id: 'morning-today' }];
    const mutations = await ready(page, 14, records);
    await context.setOffline(true);
    const initial = await reads(page);
    await page.getByTestId('today-visual-discoveries').click();
    await expect(page.getByRole('heading', { name: t.learning })).toBeVisible();
    await expect(page.getByTestId('guest-paired-sleep-energy')).toHaveCount(0);
    const action = page.getByRole('button', { name: t.action });
    await action.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: t.energyDialog });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input, textarea, select, [contenteditable]')).toHaveCount(0);
    await expect(dialog.getByTestId('visual-sleep-check-in')).toHaveCount(0);
    await expect(dialog.getByTestId('visual-meal-check-in')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: t.save })).toBeDisabled();
    await dialog.getByRole('button', { name: new RegExp(`· ${t.low}$`) }).click();
    await page.keyboard.press('Escape');
    await expect(action).toBeFocused();
    expect(await reads(page)).toEqual(initial);

    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: new RegExp(`· ${t.low}$`) }).click();
    await dialog.getByRole('button', { name: t.save }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: t.heading })).toBeFocused();
    await expect(page.getByTestId('guest-paired-sleep-energy')).toContainText(locale === 'ar' ? /[١1] من أصل [٢2]/ : '1 of 2');
    await expect(page.getByTestId('discoveries-energy-availability')).toContainText(t.recorded);
    await expect(action).toHaveCount(0);
    const saved = await reads(page);
    expect(saved.meals).toBe(initial.meals);
    expect(saved.checkIns).toHaveLength(initial.checkIns.length + 1);
    expect(saved.checkIns).toContainEqual(expect.objectContaining({ date, timeOfDay: 'midday', wellbeing: { energyLevel: 2 } }));
    expect(mutations).toEqual([]);
  });

  test(`guest ${locale}: invalid energy is not preselected, and saving the same value records it now`, async ({ page, context }) => {
    const base = [...pair('2026-11-29'), { ...pair(date)[0], id: 'morning-today' }];
    const badLegacy = [
      { ...pair(date, 2)[1], id: 'future-local-clock', time: '16:00' },
      { ...pair(date, 2)[1], id: 'malformed-local-clock', time: '31:88' },
    ];
    const badQuick: DailyCheckIn = {
      ...pair(date, 2)[1], id: `visual-checkin:${date}:midday`, time: '16:30',
      visualObservedAt: { 'wellbeing.energyLevel': 1000 },
    };
    const mutations = await ready(page, 14, [...base, ...badLegacy, badQuick]);
    await context.setOffline(true);
    await page.getByTestId('today-visual-discoveries').click();
    await expect(page.getByRole('heading', { name: t.learning })).toBeVisible();
    await page.getByRole('button', { name: t.action }).click();
    const dialog = page.getByRole('dialog', { name: t.energyDialog });
    await expect(dialog.locator('[aria-pressed="true"]')).toHaveCount(0);
    const answer = dialog.getByRole('button', { name: new RegExp(`· ${t.low}$`) });
    await answer.click();
    await expect(answer).toHaveAttribute('aria-pressed', 'true');
    const save = dialog.getByRole('button', { name: t.save });
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('guest-paired-sleep-energy')).toContainText(locale === 'ar' ? /[١1] من أصل [٢2]/ : '1 of 2');
    await expect(page.getByTestId('discoveries-energy-availability')).toContainText(t.recorded);
    const saved = (await reads(page)).checkIns;
    expect(saved.filter(item => item.id === badQuick.id)).toEqual([
      expect.objectContaining({ time: '14:00', wellbeing: { energyLevel: 2 } }),
    ]);
    expect(saved.filter(item => item.id !== badQuick.id)).toEqual([...base, ...badLegacy]);
    expect(mutations).toEqual([]);
  });

}
