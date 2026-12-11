import {expect, test, type Page} from '@playwright/test';

test.use({storageState: {cookies: [], origins: []}});

const copy = {
  ar: {dir: 'rtl', language: 'العربية', first: /سجّل أول وجبة/, editor: 'سجّل وجبة', dish: 'شكشوكة', save: 'احفظ الوجبة', account: 'فتح الحساب'},
  en: {dir: 'ltr', language: 'English', first: /Log your first meal/, editor: 'Log a meal', dish: 'Shakshuka', save: 'Save meal', account: 'Open account'},
};

for (const locale of ['ar', 'en'] as const) {
  test(`guest ${locale}: offline reload and new tab reopen the app with the local journal`, async ({context, page, baseURL}) => {
    const t = copy[locale];
    const origin = new URL(baseURL!).origin;
    await context.route(url => url.origin !== origin, route => route.abort());
    const online = await page.goto('/');
    expect(online?.ok()).toBe(true);
    expect(online?.fromServiceWorker()).toBe(false);
    await page.getByTestId('ui-language-choice').filter({visible: true}).getByRole('button', {name: t.language}).click();
    await page.getByRole('button', {name: t.first}).click();
    const editor = page.getByRole('dialog', {name: t.editor});
    await editor.getByRole('button', {name: t.dish, exact: true}).click();
    await editor.getByRole('button', {name: t.save, exact: true}).click();
    await expect(page.getByRole('button', {name: t.dish, exact: true})).toBeVisible();

    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
      .toBe(origin + '/rhythm-offline.js');
    const onlineFiles = await page.evaluate(() => [
      ...Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]'), node => node.src),
      ...Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'), node => node.href),
    ].filter(url => new URL(url).origin === location.origin));
    const cached = await page.evaluate(async () => {
      const names = await caches.keys();
      return (await Promise.all(names.map(async name => (await (await caches.open(name)).keys()).map(request => request.url)))).flat().sort();
    });
    expect(cached).toEqual([origin + '/index.html', ...onlineFiles].sort());

    const journal = (tab: Page) => tab.evaluate(() => localStorage.getItem('nimmapp_moments_v1'));
    const saved = await journal(page);
    expect(saved).toContain(t.dish);
    const control = (tab: Page) => tab.evaluate(async () => {
      const online = navigator.onLine;
      const reachable = await fetch('/?offline-network-control=1', {cache: 'no-store'}).then(response => response.ok, () => false);
      return {online, reachable};
    });
    expect(await control(page)).toEqual({online: true, reachable: true});
    await context.setOffline(true);
    expect(await control(page)).toEqual({online: false, reachable: false});

    const verify = async (tab: Page) => {
      await expect(tab.locator('html')).toHaveAttribute('lang', locale);
      await expect(tab.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(tab.locator('#rhythm-boot')).toHaveCount(0);
      await expect(tab.getByRole('button', {name: t.account})).toBeVisible();
      expect(await journal(tab)).toBe(saved);
      await tab.getByTestId('today-visual-journal').click();
      await expect(tab.getByTestId('moments-timeline').getByRole('button', {name: t.dish})).toBeVisible();
    };

    const reload = await page.reload();
    expect(reload?.fromServiceWorker()).toBe(true);
    await verify(page);
    await page.close();
    const freshTab = await context.newPage();
    const restart = await freshTab.goto('/');
    expect(restart?.fromServiceWorker()).toBe(true);
    await verify(freshTab);
    expect(await control(freshTab)).toEqual({online: false, reachable: false});
    await expect(freshTab.goto('/?auth=confirmed')).rejects.toThrow('ERR_INTERNET_DISCONNECTED');
  });
}
