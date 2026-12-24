import { expect, test, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ storageState: { cookies: [], origins: [] }, timezoneId: 'Pacific/Auckland' });
const copy = {
  ar: { lang: 'العربية', first: /سجّل أول وجبة/, today: 'اليوم', journal: 'اليوميات', discoveries: 'اكتشافاتك', back: 'العودة إلى اليوم' },
  en: { lang: 'English', first: /Log your first meal/, today: 'Today', journal: 'Journal', discoveries: 'Discoveries', back: 'Back to Today' },
};
const widths = [320,390,768,1440];
const keys = ['nimmapp_moments_v2','nimmapp_checkins_v2'];
const meals = [{ id: 'guest-nav-meal', date: '2026-01-09', title: 'Recorded meal', category: 'breakfast', time: '', label: '', location: '', imageUrl: '', tags: [], createdAt: 1, mealSelection: {kind:'catalog',id:'shakshuka'} }];
const checks = [{ id:'visual-checkin:2026-01-08:morning', date:'2026-01-08', timeOfDay:'morning', time:'', createdAt:1, wellbeing:{}, sleep:{durationHours:7}, visualObservedAt:{'sleep.durationHours':10} }];

async function assertTextFits(button: Locator) {
  expect(await button.evaluate(el => {
    const bounds=el.getBoundingClientRect();
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let node:Node|null; const rects:DOMRect[]=[];
    while((node=walker.nextNode())) {
      if(!node.textContent?.trim()) continue;
      const range=document.createRange(); range.selectNodeContents(node);
      rects.push(...Array.from(range.getClientRects()));
    }
    return rects.filter(r=>r.width>0).every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1);
  })).toBe(true);
}

for(const locale of ['ar','en'] as const) {
  for (const width of widths) {
    test(`guest permanent navigation ${locale} at ${width}: real routes, focus, geometry, capture, export and data integrity`, async ({page}) => {
      const c=copy[locale];
      await page.setViewportSize({width,height:844});
      await page.clock.install({time:new Date('2026-01-09T01:00:00Z')});
      await page.goto('/');
      await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:c.lang,exact:true}).click();
      await page.getByRole('button',{name:c.first}).click(); await expect(page.getByTestId('visual-meal-dialog')).toBeVisible(); await page.keyboard.press('Escape');
      await page.evaluate(({meals,checks,keys}) => {localStorage.setItem(keys[0],JSON.stringify(meals));localStorage.setItem(keys[1],JSON.stringify(checks));},{meals,checks,keys});
      await page.reload();
      await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      const snapshot=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
      const before=await snapshot();
      const beforeUx=await page.evaluate(()=>localStorage.getItem('rhythm_ux_session_v1'));
      const events:string[]=[];
      await page.route('**/rest/v1/ux_events',route=>{events.push(route.request().postData()??'');return route.abort();});
      await page.evaluate(keys=>{
        const writes:string[]=[];const original=Storage.prototype.setItem;
        Object.defineProperty(window,'__navWrites',{value:writes});
        Storage.prototype.setItem=function(k,v){if(keys.includes(k)) writes.push(k);return original.call(this,k,v);};
      },keys);
      const desktop=width>=768;
      const prefix=desktop?'desktop':'mobile';
      const nav=page.getByRole('navigation').filter({has:page.getByTestId(prefix+'-discoveries-nav')}).filter({visible:true});
      const today=nav.getByTestId(prefix+'-today-nav'), journal=nav.getByTestId(prefix+'-moments-nav'), discoveries=nav.getByTestId(prefix+'-discoveries-nav');
      const capture=nav.getByTestId(desktop?'desktop-capture-button':'primary-capture-button');
      const exportButton=page.getByTestId('personal-data-export').filter({visible:true});
      await expect(nav).toHaveCount(1); await expect(exportButton).toHaveCount(1);
      await expect(today).toHaveText(c.today);await expect(journal).toHaveText(c.journal);await expect(discoveries).toHaveText(c.discoveries);
      await expect(page.getByTestId('desktop-coach-nav')).toHaveCount(0);
      await expect(page.getByTestId('mobile-bottom-coach-nav')).toHaveCount(0);
      await expect(page.getByTestId('mobile-coach-nav')).toHaveCount(0);
      await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
      await page.addStyleTag({content:'[data-testid="guest-mobile-navigation"] button, [data-testid="rhythm-navigation-shell"] button { font-family: "DejaVu Sans", Arial, sans-serif !important; }'});
      await page.evaluate(()=>document.fonts.ready);
      const assertCurrent=async(item:Locator)=>{
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
        await expect(item).toHaveAttribute('aria-current','page');
        for(const target of [today,journal,capture,discoveries,exportButton]) {
          await expect(target).toBeVisible(); const b=await target.boundingBox(); expect(b).not.toBeNull();
          expect(b!.width).toBeGreaterThanOrEqual(44);expect(b!.height).toBeGreaterThanOrEqual(44);
          expect(b!.x).toBeGreaterThanOrEqual(-1);expect(b!.x+b!.width).toBeLessThanOrEqual(width+1);
          await assertTextFits(target);
        }
        const rects=await Promise.all([today,journal,capture,discoveries,exportButton].map(b=>b.boundingBox()));
        for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++) {
          const a=rects[i]!,b=rects[j]!; const overlapX=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
          const overlapY=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y); expect(overlapX<=1||overlapY<=1).toBe(true);
        }
        if(!desktop) {expect(Math.abs(rects[2]!.x+rects[2]!.width/2-width/2)).toBeLessThanOrEqual(2); expect(rects[2]!.y+rects[2]!.height).toBeLessThanOrEqual(844);}
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      };
      await assertCurrent(today);
      await journal.focus();await page.keyboard.press('Tab');await expect(capture).toBeFocused();
      await page.keyboard.press('Tab');await expect(discoveries).toBeFocused();
      await expect(discoveries).toHaveCSS('outline-style','solid');
      await page.keyboard.press('Enter');await expect(page.getByTestId('guest-sleep-energy-heading')).toBeFocused();await assertCurrent(discoveries);
      await expect(page.getByTestId('guest-insights-overview')).toHaveAttribute('data-observed-days','2');
      await capture.click();await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
      await page.keyboard.press('Escape');await expect(capture).toBeFocused();await assertCurrent(discoveries);
      await page.getByTestId('guest-insights-review').click();await expect(page.getByTestId('guest-review-heading')).toBeFocused();
      await expect(page.getByTestId('guest-review-meal-guest-nav-meal')).toBeVisible();await assertCurrent(journal);
      // The active Journal tab does not discard an already selected day.
      await journal.click();await expect(page.getByTestId('guest-day-review')).toBeVisible();
      await capture.click();await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
      await page.keyboard.press('Escape');await expect(capture).toBeFocused();await expect(page.getByTestId('guest-day-review')).toBeVisible();
      await page.getByTestId('guest-review-back').click();await expect(page.getByTestId('guest-review-open')).toBeFocused();
      await expect(page.getByTestId('guest-review-date')).toHaveValue('2026-01-09');
      await discoveries.click();await assertCurrent(discoveries);
      await journal.click();await expect(page.getByTestId('timeline-heading')).toBeFocused();await expect(page.getByTestId('guest-day-review')).toHaveCount(0);
      await assertCurrent(journal);await today.click();await expect(page.locator('#rhythm-main')).toBeFocused();
      await assertCurrent(today);await journal.click();await expect(page.getByTestId('timeline-heading')).toBeFocused();
      await discoveries.click();
      await page.getByRole('button',{name:c.back,exact:true}).click();await expect(page.getByTestId('today-visual-discoveries')).toBeFocused();await assertCurrent(today);
      await page.getByTestId('today-visual-discoveries').click();await expect(page.getByTestId('guest-sleep-energy-heading')).toBeFocused();
      await today.click();await expect(page.locator('#rhythm-main')).toBeFocused();expect(await page.evaluate(()=>window.scrollY)).toBe(0);
      await capture.click(); await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(capture).toBeFocused();
      const downloadPromise=page.waitForEvent('download');await exportButton.click();const download=await downloadPromise;
      const payload=JSON.parse(await readFile((await download.path())!,'utf8'));
      expect(payload.moments.map((m:{id:string})=>m.id)).toEqual(['guest-nav-meal']);
      expect(payload.checkIns.map((r:{id:string})=>r.id)).toEqual([checks[0].id]);
      expect(await snapshot()).toEqual(before);expect(await page.evaluate(()=> (window as unknown as {__navWrites:string[]}).__navWrites)).toEqual([]);
      expect(await page.evaluate(()=>localStorage.getItem('rhythm_ux_session_v1'))).toEqual(beforeUx);expect(events).toEqual([]);
      const languageToggle=page.getByTestId('ui-language-choice').filter({visible:true});
      await languageToggle.getByRole('button',{name:locale==='ar'?'English':'العربية',exact:true}).click();
      await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'ltr':'rtl');
      await expect(journal).toHaveText(copy[locale==='ar'?'en':'ar'].journal);await assertCurrent(today);
      expect(await snapshot()).toEqual(before);
    });
  }
}
