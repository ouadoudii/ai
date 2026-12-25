import { expect, test, type Page } from './support/scopedTest';
import type { FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });

const meal = (id: string, extra: Partial<FoodMoment> = {}): FoodMoment => ({
  id, title: 'Synthetic QA meal', label: '', category: 'snack', date: '2026-11-25', time: '', location: '', imageUrl: '', tags: [],
  createdAt: 10, ...extra,
});
const copy = {
  ar: { learning: 'لكل ملاحظة نحتاج إلى وجبتين على الأقل', pace: '1 من أصل 2', context: '0 من أصل 2', noCause: 'هذه السجلات لا تثبت علاقة سببية', contextNames: 'شاشة أو عمل أو صحبة', claimedPattern: 'بدأنا نرى شيئاً يتكرر' },
  en: { learning: 'Each observation needs at least two meals with both answers', pace: '1 of 2', context: '0 of 2', noCause: 'These records do not establish cause and effect', contextNames: 'a screen, work, or company', claimedPattern: 'Something is starting to repeat' },
};
const started = (page: Page) => page.evaluate(() => ({
  moments: JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]'),
  checkIns: JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]'),
}));

function navigationWrites(page: Page): string[] {
  const writes: string[] = [];
  // Start after initial hydration. This checks the read-only path itself; the
  // existing legacy app startup instrumentation is outside this change.
  page.on('request', request => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || /\/api\//.test(request.url())) {
      writes.push(`${request.method()} ${request.url()}`);
    }
  });
  return writes;
}

async function loadLegacyJourney(page: Page, locale: 'ar' | 'en', moments: FoodMoment[]) {
  await page.route(/(supabase\.co|huggingface\.co|hf\.co)\//, route => route.abort());
  await page.addInitScript(({ moments, locale }) => {
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('rhythm_ui_language_v2', locale);
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify({
      summary: 'Synthetic legacy case', rawIntro: 'Synthetic QA only', confirmedAt: 1, priorities: [], preferences: [],
      firstPlan: { title: 'One small step', rationale: 'Fixture', focusAreas: [], firstStep: 'A useful moment', phase: 'midday' },
    }));
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify(moments));
    localStorage.setItem('nimmapp_checkins_v2', '[]');
  }, { moments, locale });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
  await expect(page.getByTestId('personal-plan-home-card')).toBeVisible();
  await expect(page.getByTestId('today-visual-discoveries')).toHaveCount(0);
}

for (const locale of ['ar', 'en'] as const) {
  const text = copy[locale];
  test(`legacy ${locale} Today to Discoveries stays learning when one or both meal outcomes are unknown`, async ({ page }) => {
    const moments = [
      meal('pace1', { eatingPace: 'rushed', energyAfter: 'sluggish' }),
      meal('pace2', { eatingPace: 'rushed' }),
      meal('context1', { distraction: 'screen' }),
      meal('context2', { distraction: 'social', mealFullness: 'very-full' }),
    ];
    await loadLegacyJourney(page, locale, moments);
    const initial = await started(page);
    const link = page.getByTestId('today-discoveries-link');
    await expect(link).toContainText(text.learning);
    await expect(link).not.toContainText(text.claimedPattern);
    await expect(page.getByTestId('today-priorities')).toHaveCount(0);
    const writes = navigationWrites(page);
    await link.focus();
    await link.press('Enter');
    await expect(page.locator('[data-pattern-id="learning"]')).toContainText(text.learning);
    await expect(page.locator('[data-pattern-id="pace-energy"], [data-pattern-id="distraction-fullness"]')).toHaveCount(0);
    expect(await started(page)).toEqual(initial);
    expect(writes).toEqual([]);
  });

  test(`legacy ${locale} Today and Discoveries agree on 1/2 and neutral 0/2 when unknowns are present`, async ({ page }) => {
    const moments = [
      meal('rushed-low', { eatingPace: 'rushed', energyAfter: 'sluggish' }),
      meal('rushed-heavy', { eatingPace: 'rushed', energyAfter: 'heavy' }),
      meal('rushed-unknown', { eatingPace: 'rushed' }),
      meal('screen-low', { distraction: 'screen', fullnessLevel: 3 }),
      meal('social-low', { distraction: 'social', fullnessLevel: 2 }),
      meal('work-unknown', { distraction: 'work' }),
    ];
    await loadLegacyJourney(page, locale, moments);
    const initial = await started(page);
    const today = page.getByTestId('today-priorities');
    const paceText = await today.getByText(text.pace).innerText();
    const contextText = await today.getByText(text.context).innerText();
    expect(paceText).toContain(text.noCause);
    expect(contextText).toContain(text.contextNames);
    expect(contextText).toContain(text.noCause);
    const link = page.getByTestId('today-discoveries-link');
    await expect(link).toContainText(paceText);
    await expect(link).not.toContainText(text.claimedPattern);
    const writes = navigationWrites(page);
    await link.focus();
    await link.press('Enter');
    await expect(page.locator('[data-pattern-id="pace-energy"]').getByTestId('pattern-evidence')).toHaveText(paceText);
    await expect(page.locator('[data-pattern-id="distraction-fullness"]').getByTestId('pattern-evidence')).toHaveText(contextText);
    await expect(page.locator('[data-pattern-id="distraction-fullness"]')).toContainText(locale === 'ar' ? '2 لحظات' : '2 moments');
    expect(await started(page)).toEqual(initial);
    expect(writes).toEqual([]);
  });
}
