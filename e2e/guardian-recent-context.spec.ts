import { expect, test, type Page } from './support/scopedTest';

// Guardian's time-of-day regressions must not inherit the CI-wide moving timezone.
// Keep the observed local hour equal to the seeded fixture hour on every runner.
test.use({ timezoneId: 'UTC' });

const profile = {
  summary: 'Rhythm', priorities: [], preferences: [], rawIntro: 'Rhythm',
  confirmedAt: 1,
  firstPlan: { title: 'Observe', rationale: 'Notice', focusAreas: [], firstStep: 'Capture', phase: 'midday' },
};

async function seed(page: Page, recent: boolean, wakeFeeling: 'exhausted' | 'refreshed' = 'exhausted', partial = false, recoveredEnergy = false, correctedSleep = false, correctedMeal = false, eveningDinner = false) {
  await page.addInitScript(({ profile, recent, wakeFeeling, partial, recoveredEnergy, correctedSleep, correctedMeal, eveningDinner }) => {
    const now = new Date();
    if (!recent) now.setDate(now.getDate() - 45);
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    localStorage.setItem('rhythm_language_v1', 'ar');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify(profile));
    localStorage.setItem('nimmapp_moments_v2', JSON.stringify(eveningDinner ? [{
      id: 'family-evening-meal', title: 'كسكس مع العائلة', label: 'عشاء',
      category: 'dinner', date, time: '21:30', location: 'الرباط',
      locationCategory: 'home', imageUrl: '', mood: 'comfort',
      tags: ['Darija'], eatingPace: 'slow', distraction: 'mindful',
      fullnessLevel: 5, energyAfter: 'neutral', createdAt: Date.now(),
    }] : correctedMeal ? [
      {
        id: 'older-rushed', title: 'حريرة', label: 'غداء',
        category: 'lunch', date, time: '12:00', location: 'الرباط',
        locationCategory: 'home', imageUrl: '', mood: 'comfort',
        tags: ['Darija'], eatingPace: 'rushed', distraction: 'screen',
        fullnessLevel: 2, createdAt: Date.now(),
      },
      {
        id: 'newer-mindful', title: 'كسكس', label: 'غداء',
        category: 'lunch', date, time: '14:00', location: 'الرباط',
        locationCategory: 'home', imageUrl: '', mood: 'comfort',
        tags: ['Darija'], eatingPace: 'slow', distraction: 'mindful',
        fullnessLevel: 2, createdAt: Date.now() - 60_000,
      },
    ] : [{
      id: 'context-harira', title: 'حريرة Harira', label: 'غداء',
      category: 'lunch', date, time: '12:30', location: 'الرباط',
      locationCategory: 'home', imageUrl: '', mood: 'comfort',
      tags: ['Darija'], eatingPace: 'rushed', distraction: 'screen',
      fullnessLevel: 2, energyAfter: recoveredEnergy ? 'sluggish' : undefined, createdAt: Date.now(),
    }]));
    localStorage.setItem('nimmapp_checkins_v2', JSON.stringify(eveningDinner ? [{
      id: 'rested-evening', date, time: '08:00', timeOfDay: 'morning',
      sleep: { durationHours: 8, quality: 4, wakeFeeling: 'refreshed' },
      wellbeing: { energyLevel: 4 }, createdAt: Date.now(),
    }] : correctedSleep ? [
      { id: 'sleep-old', date, time: '08:00', timeOfDay: 'morning', sleep: { durationHours: 5, quality: 2, wakeFeeling: 'exhausted' }, createdAt: Date.now() - 60_000 },
      { id: 'sleep-corrected', date, time: '09:00', timeOfDay: 'morning', sleep: { durationHours: 8, quality: 4, wakeFeeling: 'refreshed' }, createdAt: Date.now() },
      { id: 'midday-no-sleep', date, time: '13:00', timeOfDay: 'midday', wellbeing: { energyLevel: 4 }, createdAt: Date.now() + 60_000 },
    ] : recoveredEnergy ? [
      { id: 'energy-earlier', date, time: '12:00', timeOfDay: 'midday', wellbeing: { energyLevel: 1 }, createdAt: Date.now() - 60_000 },
      { id: 'energy-recovered', date, time: '14:30', timeOfDay: 'midday', wellbeing: { energyLevel: 4 }, createdAt: Date.now() },
    ] : partial ? [
      { id: 'context-midday', date, time: '13:00', timeOfDay: 'midday', wellbeing: { energyLevel: 4 }, createdAt: Date.now() },
      { id: 'context-sleep', date, time: '08:00', timeOfDay: 'morning', sleep: { durationHours: 5, wakeFeeling: 'refreshed' }, createdAt: Date.now() - 60_000 },
    ] : [{
      id: 'context-sleep', date, time: '08:00', timeOfDay: 'morning',
      sleep: { durationHours: 5, ...(wakeFeeling === 'exhausted' ? { quality: 2 } : {}), wakeFeeling },
      wellbeing: { energyLevel: 1 }, createdAt: Date.now(),
    }]));
    localStorage.removeItem('moment.guardian.acknowledged-occurrences.v1');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, { profile, recent, wakeFeeling, partial, recoveredEnergy, correctedSleep, correctedMeal, eveningDinner });
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test(`P0 Guardian does not revive 45-day-old meal and sleep prompts on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await seed(page, false);
    await page.goto('/');
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('هنا متى احتجت')).toBeVisible();
    await expect(guardian.getByRole('button', { name: /إخفاء الفكرة/ })).toHaveCount(0);
    await expect(guardian).not.toContainText(/فشل|عقاب|إنذار|Überessen|Ghrelin|28%/);
    await expect.poll(() => page.evaluate(() => {
      const meals = JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]');
      const checkins = JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]');
      return [meals[0]?.id, checkins[0]?.id];
    })).toEqual(['context-harira', 'context-sleep']);
  });

  test(`P0 Guardian respects a refreshed wake feeling after short sleep on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await seed(page, true, 'refreshed');
    await page.goto('/');
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText(/شعورك عند الاستيقاظ: منتعش/)).toBeVisible();
    await expect(guardian).not.toContainText(/شعورك عند الاستيقاظ: تعب|undefined|NaN|Ghrelin|28%|فشل|عقاب/);
    await expect(guardian.getByRole('status')).toContainText('أفكار يمكنك تجاهلها');
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    await expect(guardian.getByRole('button', { name: /إخفاء الفكرة/ }).first()).toBeVisible();
  });


  test(`P0 Guardian honors a corrected sleep check-in without old fatigue advice on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await seed(page, true, 'refreshed', false, false, true);
    await page.goto('/');
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('لحظة هدوء بعد وجبتك')).toBeVisible();
    await expect(guardian.getByText('قد تحتاج إلى بعض الراحة اليوم')).toHaveCount(0);
    await expect(guardian).not.toContainText(/شعورك عند الاستيقاظ: مرهق|فشل|عقاب|إنذار|Ghrelin|28%/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]').map((entry: { id: string }) => entry.id)
    )).toEqual(['sleep-old', 'sleep-corrected', 'midday-no-sleep']);
  });

  test(`P0 Guardian keeps a partial morning sleep check-in after a newer midday entry on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await seed(page, true, 'refreshed', true);
    await page.goto('/');
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('قد تحتاج إلى بعض الراحة اليوم')).toBeVisible();
    await expect(guardian.getByText(/شعورك عند الاستيقاظ: منتعش/)).toBeVisible();
    await expect(guardian.getByRole('status')).toContainText('أفكار يمكنك تجاهلها');
    await expect(guardian).not.toContainText(/undefined|NaN|Ghrelin|28%|فشل|عقاب/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]').map((entry: { id: string }) => entry.id)
    )).toEqual(['context-midday', 'context-sleep']);
  });

  test(`P0 Guardian does not repeat stale low-energy advice after recovery on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await seed(page, true, 'refreshed', false, true);
    await page.goto('/');
    expect(await page.evaluate(() => new Date().getHours())).toBe(15);
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('لحظة هدوء بعد وجبتك')).toBeVisible();
    await expect(guardian.getByText('مساحة صغيرة لاستعادة نشاطك')).toHaveCount(0);
    await expect(guardian).not.toContainText(/فشل|عقاب|إنذار|Ghrelin|28%/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('nimmapp_checkins_v2') || '[]').map((entry: { id: string }) => entry.id)
    )).toEqual(['energy-earlier', 'energy-recovered']);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]')[0]?.energyAfter
    )).toBe('sluggish');
  });

  test(`P0 Guardian does not revive an older rushed-meal suggestion after a calmer meal on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    // The calm 14:00 meal must be in the past for this recovery-order regression.
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await seed(page, true, 'refreshed', false, false, false, true);
    await page.goto('/');
    expect(await page.evaluate(() => new Date().getHours())).toBe(15);
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('لحظة هدوء بعد وجبتك')).toHaveCount(0);
    await expect(guardian.getByText('قد تحتاج إلى بعض الراحة اليوم')).toBeVisible();
    await expect(guardian).not.toContainText(/فشل|عقاب|إنذار|Ghrelin|28%|Überessen/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]').map((entry: { id: string }) => entry.id)
    )).toEqual(['older-rushed', 'newer-mindful']);
  });

  test(`P0 Guardian respects an evening family dinner without timing or fullness alarms on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const evening = new Date();
    evening.setUTCHours(22, 15, 0, 0);
    await page.clock.setFixedTime(evening);
    await seed(page, true, 'refreshed', false, false, false, false, true);
    await page.goto('/');
    expect(await page.evaluate(() => new Date().getHours())).toBe(22);
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('هنا متى احتجت')).toBeVisible();
    await expect(guardian.getByRole('button', { name: /إخفاء الفكرة/ })).toHaveCount(0);
    await expect(guardian).not.toContainText(/وجبة مسائية تستحق لحظة راحة|Küchenschluss|Überessen|فشل|عقاب|إنذار|Ghrelin|28%/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => {
      const dinner = JSON.parse(localStorage.getItem('nimmapp_moments_v2') || '[]')[0];
      return [dinner?.id, dinner?.fullnessLevel, dinner?.time];
    })).toEqual(['family-evening-meal', 5, '21:30']);
  });

  test(`P0 Guardian still offers optional Arabic care for today's entries on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await seed(page, true);
    await page.goto('/');
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('قد تحتاج إلى بعض الراحة اليوم')).toBeVisible();
    await expect(guardian.getByText('لحظة هدوء بعد وجبتك')).toBeVisible();
    await expect(guardian.getByRole('status')).toContainText('أفكار يمكنك تجاهلها');
    const dismissButtons = guardian.getByRole('button', { name: /إخفاء الفكرة/ });
    const before = await dismissButtons.count();
    expect(before).toBeGreaterThanOrEqual(2);
    await dismissButtons.first().focus();
    await expect(dismissButtons.first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dismissButtons).toHaveCount(before - 1);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-rose"]')).toHaveCount(0);
  });

  for (const latestEnergy of ['neutral', 'sluggish', 'unreported'] as const) {
    test(`P0 Guardian honors the latest reported meal energy (${latestEnergy}) on ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const afternoon = new Date();
      afternoon.setUTCHours(15, 0, 0, 0);
      await page.clock.setFixedTime(afternoon);
      await page.addInitScript(({ profile, latestEnergy }) => {
        const now = new Date();
        const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
        localStorage.setItem('rhythm_language_v1', 'ar');
        localStorage.setItem('cary_access_mode_v1', 'guest');
        localStorage.setItem('cary_onboarding_v2_complete', 'true');
        localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
        localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify(profile));
        localStorage.setItem('nimmapp_checkins_v2', '[]');
        localStorage.setItem('nimmapp_moments_v2', JSON.stringify([
          {
            id: 'older-sluggish-meal', title: 'حريرة', label: 'غداء', category: 'lunch',
            date, time: '12:30', location: 'البيت', locationCategory: 'home',
            imageUrl: '', tags: [], eatingPace: 'slow', distraction: 'mindful',
            energyAfter: 'sluggish', createdAt: Date.now(),
          },
          {
            id: 'later-energy-meal', title: 'كسكس', label: 'غداء', category: 'lunch',
            date, time: '14:30', location: 'البيت', locationCategory: 'home',
            imageUrl: '', tags: [], eatingPace: 'slow', distraction: 'mindful',
            energyAfter: latestEnergy === 'unreported' ? undefined : latestEnergy, createdAt: Date.now() - 60_000,
          },
        ]));
        sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
      }, { profile, latestEnergy });
      await page.goto('/');
      expect(await page.evaluate(() => ({ hour: new Date().getHours(), offset: new Date().getTimezoneOffset() })))
        .toEqual({ hour: 15, offset: 0 });
      const originalMeals = await page.evaluate(() => localStorage.getItem('nimmapp_moments_v2'));
      await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
      const guardian = page.getByTestId('guardian');
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      if (latestEnergy === 'neutral') {
        await expect(guardian.getByText('هنا متى احتجت')).toBeVisible();
        await expect(guardian.getByText('مساحة صغيرة لاستعادة نشاطك')).toHaveCount(0);
      } else {
        await expect(guardian.getByText('مساحة صغيرة لاستعادة نشاطك')).toBeVisible();
        await expect(guardian.getByRole('button', { name: /إخفاء الفكرة/ })).toHaveCount(1);
      }
      await expect(guardian).not.toContainText(/فشل|عقاب|إنذار|Ghrelin|28%|Überessen/);
      await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('nimmapp_moments_v2'))).toBe(originalMeals);
    });
  }

  test(`P0 Guardian honors a later calm meal after an earlier low-energy check-in on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await page.addInitScript(({ profile }) => {
      const now = new Date();
      const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
      localStorage.setItem('rhythm_language_v1', 'ar');
      localStorage.setItem('cary_access_mode_v1', 'guest');
      localStorage.setItem('cary_onboarding_v2_complete', 'true');
      localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
      localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify(profile));
      localStorage.setItem('nimmapp_checkins_v2', JSON.stringify([{
        id: 'earlier-low-checkin', date, time: '14:00', timeOfDay: 'midday',
        wellbeing: { energyLevel: 1 }, createdAt: Date.now(),
      }]));
      localStorage.setItem('nimmapp_moments_v2', JSON.stringify([{
        id: 'later-steady-couscous', title: 'كسكس', label: 'غداء', category: 'lunch',
        date, time: '14:30', location: 'البيت', locationCategory: 'home',
        imageUrl: '', tags: [], eatingPace: 'slow', distraction: 'mindful',
        energyAfter: 'neutral', createdAt: Date.now() - 60_000,
      }]));
      localStorage.removeItem('moment.guardian.acknowledged-occurrences.v1');
      sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    }, { profile });
    await page.goto('/');
    expect(await page.evaluate(() => new Date().getHours())).toBe(15);
    const before = await page.evaluate(() => [
      localStorage.getItem('nimmapp_moments_v2'),
      localStorage.getItem('nimmapp_checkins_v2'),
    ]);
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('هنا متى احتجت')).toBeVisible();
    await expect(guardian.getByText('مساحة صغيرة لاستعادة نشاطك')).toHaveCount(0);
    await expect(guardian.getByRole('button', { name: /إخفاء الفكرة/ })).toHaveCount(0);
    await expect(guardian).not.toContainText(/فشل|عقاب|إنذار|Ghrelin|28%|Überessen/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    expect(await page.evaluate(() => [
      localStorage.getItem('nimmapp_moments_v2'),
      localStorage.getItem('nimmapp_checkins_v2'),
    ])).toEqual(before);
  });


  test(`P0 Guardian ignores future-clock observations on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const afternoon = new Date();
    afternoon.setUTCHours(15, 0, 0, 0);
    await page.clock.setFixedTime(afternoon);
    await page.addInitScript(({ profile }) => {
      const now = new Date();
      const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
      localStorage.setItem('rhythm_language_v1', 'ar');
      localStorage.setItem('cary_access_mode_v1', 'guest');
      localStorage.setItem('cary_onboarding_v2_complete', 'true');
      localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
      localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify(profile));
      localStorage.setItem('nimmapp_moments_v2', JSON.stringify([
        { id: 'future-rushed', title: 'حريرة', label: 'عشاء', category: 'dinner',
          date, time: '19:00', location: 'البيت', locationCategory: 'home',
          imageUrl: '', tags: [], eatingPace: 'rushed', distraction: 'screen',
          energyAfter: 'sluggish', createdAt: Date.now() },
        { id: 'past-calm', title: 'كسكس', label: 'غداء', category: 'lunch',
          date, time: '14:00', location: 'البيت', locationCategory: 'home',
          imageUrl: '', tags: [], eatingPace: 'slow', distraction: 'mindful',
          energyAfter: 'neutral', createdAt: Date.now() - 60_000 },
      ]));
      localStorage.setItem('nimmapp_checkins_v2', JSON.stringify([
        { id: 'future-tired', date, time: '19:30', timeOfDay: 'evening',
          sleep: { durationHours: 5, quality: 2, wakeFeeling: 'exhausted' },
          wellbeing: { energyLevel: 1 }, createdAt: Date.now() },
        { id: 'past-rested', date, time: '08:00', timeOfDay: 'morning',
          sleep: { durationHours: 8, quality: 4, wakeFeeling: 'refreshed' },
          wellbeing: { energyLevel: 4 }, createdAt: Date.now() - 60_000 },
      ]));
      localStorage.removeItem('moment.guardian.acknowledged-occurrences.v1');
      sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    }, { profile });
    await page.goto('/');
    expect(await page.evaluate(() => new Date().getHours())).toBe(15);
    const before = await page.evaluate(() => [
      localStorage.getItem('nimmapp_moments_v2'),
      localStorage.getItem('nimmapp_checkins_v2'),
    ]);
    await page.getByTestId(viewport.name === 'desktop' ? 'desktop-coach-nav' : 'mobile-coach-nav').click();
    const guardian = page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(guardian.getByText('هنا متى احتجت')).toBeVisible();
    await expect(guardian.getByRole('button', { name: /إخفاء الفكرة/ })).toHaveCount(0);
    await expect(guardian).not.toContainText(/فشل|عقاب|إنذار|Ghrelin|28%|Überessen/);
    await expect(guardian.locator('.animate-pulse, .animate-ping, [class*="bg-red"], [class*="bg-rose"]')).toHaveCount(0);
    expect(await page.evaluate(() => [
      localStorage.getItem('nimmapp_moments_v2'),
      localStorage.getItem('nimmapp_checkins_v2'),
    ])).toEqual(before);
  });

}
