import { expect, test } from "./support/scopedTest";

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`fatal runtime UI is safe Arabic RTL on ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      localStorage.setItem("cary_access_mode_v1", "guest");
      localStorage.setItem("cary_onboarding_v2_complete", "true");
      sessionStorage.setItem("nimmapp_checkin_auto_opened", "true");
    });
    await page.goto("/");
    await page.evaluate(() => {
      window.dispatchEvent(
        new ErrorEvent("error", {
          error: new Error("SECRET_INTERNAL_PROVIDER_DETAIL"),
        }),
      );
    });

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute("lang", "ar");
    await expect(alert).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("heading", { name: "تعذّر تشغيل ريثم" }),
    ).toBeVisible();
    await expect(
      page.getByText("حدث خطأ غير متوقع. أعد تحميل الصفحة وحاول مرة أخرى."),
    ).toBeVisible();
    await expect(page.getByText("SECRET_INTERNAL_PROVIDER_DETAIL")).toHaveCount(
      0,
    );
    await expect(page.getByText("Rhythm could not start")).toHaveCount(0);
  });
}

for (const locale of ['ar', 'en'] as const) {
  for (const stage of ['queued-guest', 'queued-account', 'ready-guest'] as const) {
    test(`one terminal runtime alert ${locale} ${stage} cannot mount or expose journal`, async ({ page, context, baseURL }) => {
      const owned = stage === 'queued-account';
      const queued = stage !== 'ready-guest';
      const cloudRequests: string[] = [];
      await context.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(baseURL!)) return route.continue();
        if (url.includes('/auth/v1/') || url.includes('/rest/v1/cary_memory')) {
          cloudRequests.push(url);
          return route.fulfill({ status: 401, json: { error: 'synthetic-only' } });
        }
        return route.abort();
      });
      await page.addInitScript(({ locale, owned, queued }) => {
        localStorage.setItem('rhythm_ui_language_v2', locale);
        localStorage.setItem('cary_access_mode_v1', owned ? 'account' : 'guest');
        localStorage.setItem('cary_onboarding_v2_complete', 'true');
        localStorage.setItem('rhythm_guest_meal_first_v1', 'true');
        if (owned) {
          localStorage.setItem('nimmapp_journal_scope_v1', JSON.stringify({ generation: 'fatal-test', mode: 'account', accountId: 'fatal-synthetic-account' }));
          localStorage.setItem('cary_auth_session_v1', JSON.stringify({ user: { id: 'fatal-synthetic-account', email: 'fatal@example.invalid' }, access_token: 'synthetic', refresh_token: 'synthetic', expires_at: Math.floor(Date.now()/1000)+3600 }));
        }
        localStorage.setItem('nimmapp_moments_v2','[]');
        localStorage.setItem('nimmapp_checkins_v2','[]');
        if (!owned && queued) localStorage.setItem('nimmapp_moments_v1',JSON.stringify([{ id: 'legacy-fatal', title: 'SYNTHETIC_PRIVATE_JOURNAL', date: '2026-01-09', time: '' }]));
        if (queued) {
          void navigator.locks.request('rhythm-device-journal-v1', async () => {
            await new Promise<void>(release => {
              (window as Window & { releaseFatalLock?: () => void }).releaseFatalLock = release;
            });
          });
        }
      }, {locale,owned,queued});
      await page.goto('/');
      if (queued) {
        await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.some(lock=>lock.name==='rhythm-device-journal-v1'))).toBe(true);
        await expect(page.locator('#rhythm-boot')).toBeVisible();
      } else {
        await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      }
      const raw = () => page.evaluate(() => ['nimmapp_moments_v1','nimmapp_moments_v2','nimmapp_checkins_v2','nimmapp_journal_scope_v1','cary_auth_session_v1'].map(key=>localStorage.getItem(key)));
      const before = await raw();
      // Both global listeners run, including during pending initialization.
      await page.evaluate(() => {
        window.dispatchEvent(new ErrorEvent('error', { error: new Error('SECRET_INTERNAL_PROVIDER_DETAIL') }));
        window.dispatchEvent(new Event('unhandledrejection'));
        window.dispatchEvent(new ErrorEvent('error', { error: new Error('SECRET_SECOND_DETAIL') }));
      });
      if (queued) {
        await page.evaluate(() => (window as Window & { releaseFatalLock?: () => void }).releaseFatalLock?.());
        // FIFO barrier: the startup lock callback has finished or refused to start.
        await page.evaluate(() => navigator.locks.request('rhythm-device-journal-v1', () => undefined));
      }
      // A render or catch callback queued earlier must not replace the fatal owner.
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const alert = page.getByRole('alert');
      await expect(alert).toHaveCount(1);
      await expect(alert).toBeVisible();
      await expect(alert).toHaveAttribute('lang',locale);
      await expect(alert).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
      await expect(alert.getByRole('heading',{name:locale==='ar'?'تعذّر تشغيل ريثم':'Rhythm could not open'})).toBeVisible();
      await expect(alert).toContainText(locale==='ar'?'حدث خطأ غير متوقع. أعد تحميل الصفحة وحاول مرة أخرى.':'Something went wrong. Reload the page and try again.');
      await expect(page.locator('#rhythm-main')).toHaveCount(0);
      await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);
      await expect(page.getByText('SECRET_INTERNAL_PROVIDER_DETAIL')).toHaveCount(0);
      await expect(page.getByText('SECRET_SECOND_DETAIL')).toHaveCount(0);
      await expect(page.getByText('SYNTHETIC_PRIVATE_JOURNAL')).toHaveCount(0);
      expect(await raw()).toEqual(before);
      expect(cloudRequests).toEqual([]);
    });
  }
}
