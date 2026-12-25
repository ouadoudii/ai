import { expect, test } from './support/scopedTest';
import { readFileSync } from 'node:fs';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
  headers: Array<{ headers: Array<{ key: string; value: string }> }>;
};
const productionCsp = vercel.headers.flatMap(entry => entry.headers)
  .find(header => header.key.toLowerCase() === 'content-security-policy')?.value;
if (!productionCsp) throw new Error('Missing production CSP');


for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  test(`Arabic RTL first paint survives a blocked app bundle on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    // Vite preview lacks Vercel headers. Enforce the exact production CSP here.
    await page.route(/127\.0\.0\.1:4173\/(?:\?.*)?$/, async route => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy': productionCsp },
      });
    });

    let blockedEntryUrl = '';
    await page.route(/\/assets\/index-[^/?]+\.js(?:\?.*)?$/, async route => {
      blockedEntryUrl = route.request().url();
      await route.abort();
    });

    await page.goto('/');

    expect(blockedEntryUrl).toMatch(/\/assets\/index-[^/?]+\.js/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page).toHaveTitle('ريثم — الطعام والنوم وإيقاع الحياة اليومية');
    await expect(page.getByRole('heading', { name: 'يتم تحميل ريثم…' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('Moment');
    await expect(page.getByText('جارٍ تشغيل التطبيق.', { exact: true })).toBeVisible();
    await expect(page.locator('#rhythm-boot-status')).toHaveAttribute('aria-live', 'polite');

    await page.evaluate(() => {
      window.dispatchEvent(new ErrorEvent('error', {
        message: 'Failed to fetch dynamically imported module',
      }));
    });
    await expect(page.locator('#rhythm-boot-status')).toHaveText(
      'تعذر بدء التطبيق. يُرجى تحديث الصفحة والمحاولة مرة أخرى.',
    );
    await expect(page.locator('#rhythm-boot-status')).not.toContainText('Failed to fetch');

    await page.evaluate(() => {
      window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', {
        promise: Promise.resolve(),
        reason: new Error('Sensitive internal rejection detail'),
      }));
    });
    await expect(page.locator('#rhythm-boot-status')).toHaveText(
      'تعذر بدء التطبيق. يُرجى تحديث الصفحة والمحاولة مرة أخرى.',
    );
    await expect(page.locator('#rhythm-boot-status')).not.toContainText('Sensitive internal');
  });
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]) {
  for (const { key, value } of [
    { key: 'rhythm_ui_language_v2', value: 'en' },
    { key: 'rhythm_language_v1', value: 'fr' },
  ]) {
    test(`${key}=${value} keeps startup and metadata English under production CSP on ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.addInitScript(({ key, value }) => {
        localStorage.removeItem('rhythm_ui_language_v2');
        localStorage.setItem(key, value);
      }, { key, value });
      await page.route(/127\.0\.0\.1:4173\/(?:\?.*)?$/, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': productionCsp } });
      });
      let blocked = false;
      await page.route(/\/assets\/index-[^/?]+\.js(?:\?.*)?$/, async route => {
        blocked = true;
        await route.abort();
      });
      await page.goto('/');
      expect(blocked).toBe(true);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
      await expect(page).toHaveTitle('Rhythm — Food, sleep and your everyday rhythm');
      await expect(page.getByRole('heading', { name: 'Opening Rhythm…' })).toBeVisible();
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'Rhythm helps you easily log food, sleep, energy and well-being, then reveals patterns when they really repeat.');
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Rhythm');
      await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', 'Discover what shapes your everyday rhythm without turning your life into a tracking project.');
      await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'Sensitive startup detail' })));
      await expect(page.locator('#rhythm-boot-status')).toHaveText('Rhythm could not start. Reload the page and try again.');
      await expect(page.locator('#rhythm-boot-status')).not.toContainText('Sensitive startup detail');
    });
  }
}
