import { expect, test, type Locator } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] }, timezoneId: 'Pacific/Auckland' });
const copy = {
  en: { lang:'English',first:/Log your first meal/, dish:'Shakshuka', breakfast:'Breakfast', lunch:'Lunch', dinner:'Dinner', save:'Save meal', edit:'Edit', remove:'Delete', wake:'As usual', saveAnswers:'Save answers', duration:'How long did you sleep? (optional)' },
  ar: { lang:'العربية',first:/سجّل أول وجبة/,dish:'شكشوكة',breakfast:'فطور',lunch:'غداء',dinner:'عشاء',save:'احفظ الوجبة',edit:'تعديل',remove:'حذف',wake:'عادي',saveAnswers:'احفظ الإجابات',duration:'كم ساعة نمت؟ (اختياري)' },
} as const;
const keys = ['nimmapp_moments_v2','nimmapp_checkins_v2'];

async function expectWholeLabels(journey: Locator) {
  // Real browser line boxes: do not allow a whole-word label to split or
  // overflow its own column, including with differing CI font metrics.
  for (const label of await journey.getByTestId('journey-step-label').all()) {
    const rects = await label.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return Array.from(range.getClientRects()).filter(r=>r.width>0).map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}));});
    expect(rects).toHaveLength(1);
    const labelBox = await label.boundingBox();
    expect(rects[0].left).toBeGreaterThanOrEqual(labelBox!.x-1);
    expect(rects[0].right).toBeLessThanOrEqual(labelBox!.x+labelBox!.width+1);
  }
}

async function expectResponsivePhaseGrid(journey: Locator) {
  const grid=journey.getByTestId('journey-phase-grid');
  const layout=await grid.evaluate(el=>{
    const cols=(node:Element)=>getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length;
    return {width:el.getBoundingClientRect().width,columns:cols(el),slotColumns:Array.from(el.querySelectorAll('ul')).map(cols)};
  });
  const wide = layout.width>=400;
  expect(layout.columns).toBe(wide?3:1);
  expect(layout.slotColumns).toEqual([wide?1:2,wide?1:2,wide?1:2]);
  expect(await journey.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
}

for (const locale of ['ar','en'] as const) {
  const c = copy[locale];
  test(`guest guided day ${locale}: real action, partial sleep, optional skip, quota and local day rollover`, async ({ page }) => {
    // NZ summer UTC+13. Calendar day in the actual browser differs from UTC.
    await page.clock.install({time:new Date('2026-01-08T15:59:30Z')});
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:c.lang,exact:true}).click();
    await page.getByRole('button',{name:c.first}).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    const journey = page.getByTestId('guest-day-journey'), start = page.getByTestId('guest-journey-continue');
    const step = (id:string) => page.getByTestId(`journey-step-${id}`);
    const snapshot = () => page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),keys);
    const original = await snapshot();
    await page.evaluate(()=>{const old=Storage.prototype.setItem;const writes:string[]=[];Object.defineProperty(window,'__journeyWrites',{value:writes});Storage.prototype.setItem=function(k,v){if(k==='nimmapp_moments_v2'||k==='nimmapp_checkins_v2')writes.push(k);return old.call(this,k,v);};});
    await expect(journey).toHaveAttribute('data-journey-date','2026-01-09');
    await expect(journey).toHaveAttribute('data-journey-next','journal');
    await expect(step('sleep')).toHaveAttribute('data-state','later');
    await page.clock.fastForward(31_000);
    await expect(journey).toHaveAttribute('data-journey-next','sleep');
    await start.focus(); await page.keyboard.press('Enter');
    const check = page.getByTestId('visual-check-in-dialog');
    await expect(check).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(start).toBeFocused();
    expect(await snapshot()).toEqual(original);
    expect(await page.evaluate(()=>(window as unknown as {__journeyWrites:string[]}).__journeyWrites)).toEqual([]);
    await start.click(); await check.getByRole('button',{name:c.wake,exact:true}).click();
    await check.getByRole('button',{name:c.saveAnswers,exact:true}).click();
    await expect(step('sleep')).toHaveAttribute('data-state','partial');
    await expect(journey).toHaveAttribute('data-journey-next','breakfast');
    const afterCheck = await snapshot();
    const writesAfterCheck = await page.evaluate(()=>(window as unknown as {__journeyWrites:string[]}).__journeyWrites.slice());
    await page.getByTestId('guest-journey-skip').click();
    await expect(page.getByTestId('guest-review-picker')).toBeVisible();
    await expect(page.getByTestId('timeline-heading')).toBeFocused();
    // Existing nav back, no synthetic write or skip persistence.
    await page.getByRole('button',{name:locale==='ar'?'اليوم':'Today',exact:true}).filter({visible:true}).click();
    expect(await snapshot()).toEqual(afterCheck);
    expect(await page.evaluate(()=>(window as unknown as {__journeyWrites:string[]}).__journeyWrites)).toEqual(writesAfterCheck);
    await start.click();
    const editor = page.getByTestId('visual-meal-dialog');
    await editor.getByRole('button',{name:c.dish,exact:true}).click();
    await expect(editor.getByRole('button',{name:c.breakfast,exact:true})).toHaveAttribute('aria-pressed','true');
    await page.evaluate(()=>{const original=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k==='nimmapp_moments_v2')throw new DOMException('test quota','QuotaExceededError');return original.call(this,k,v);};});
    await editor.getByRole('button',{name:c.save,exact:true}).click();
    await expect(editor).toBeVisible();
    await expect(editor.getByRole('alert')).toBeVisible();
    expect(await snapshot()).toEqual(afterCheck);
    await page.keyboard.press('Escape'); await page.reload();
    await expect(journey).toHaveAttribute('data-journey-next','breakfast');
    await start.click(); await editor.getByRole('button',{name:c.dish,exact:true}).click();
    await editor.getByRole('button',{name:c.save,exact:true}).click();
    await expect(step('breakfast')).toHaveAttribute('data-state','recorded');
    await expect(journey).toHaveAttribute('data-journey-next','morning-focus');
    await expect(step('sleep')).toHaveAttribute('data-state','partial');
    // A real edit and delete change the guide, not a separate progress ledger.
    await page.locator('[data-visual-moment-id]').first().click();
    await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.edit,exact:true}).click();
    await editor.getByRole('button',{name:c.lunch,exact:true}).click();
    await editor.getByRole('button',{name:c.save,exact:true}).click();
    await expect(step('breakfast')).toHaveAttribute('data-state','not-recorded');
    await expect(step('lunch')).toHaveAttribute('data-state','recorded');
    await expect(journey).toHaveAttribute('data-journey-next','breakfast');
    await page.reload();
    await expect(step('lunch')).toHaveAttribute('data-state','recorded');
    await page.locator('[data-visual-moment-id]').first().click();
    page.once('dialog',prompt=>prompt.accept());
    await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.remove,exact:true}).click();
    await expect(step('lunch')).toHaveAttribute('data-state','later');
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});
      expect(await journey.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      expect((await start.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await expectWholeLabels(journey);
      await expectResponsivePhaseGrid(journey);
    }
    await page.clock.setSystemTime(new Date('2026-01-08T22:00:00Z')); // 11 local
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(journey).toHaveAttribute('data-journey-next','lunch');
    await start.click(); await editor.getByRole('button',{name:c.dish,exact:true}).click();
    await expect(editor.getByRole('button',{name:c.lunch,exact:true})).toHaveAttribute('aria-pressed','true');
    await editor.getByRole('button',{name:c.save,exact:true}).click();
    await expect(journey).toHaveAttribute('data-journey-next','afternoon');
    await start.click();
    await expect(page.getByTestId('journey-observation-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await journey.getByTestId('journey-select-midday').click();
    await expect(check.getByTestId('visual-energy-check-in')).toBeVisible();
    await expect(check.getByTestId('visual-energy-check-in')).toContainText(locale==='ar'?'كيف طاقتك الآن في منتصف اليوم؟':'How is your energy this afternoon?');
    await page.keyboard.press('Escape');
    await page.clock.setSystemTime(new Date('2026-01-09T05:00:00Z')); // 18 local
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(journey).toHaveAttribute('data-journey-next','homecoming');
    await page.clock.setSystemTime(new Date('2026-01-09T11:00:00Z')); // midnight local; deliberately without focus
    await start.click(); // stale action must not launch any dialog
    await expect(editor).toHaveCount(0);
    await expect(journey).toHaveAttribute('data-journey-date','2026-01-10');
    await expect(step('breakfast')).toHaveAttribute('data-state','later');
  });
  test(`guest guided day ${locale}: actual container breakpoints and wide fallback fonts preserve whole labels`, async ({page})=>{
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:c.lang,exact:true}).click();
    await page.getByRole('button',{name:c.first}).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    const journey=page.getByTestId('guest-day-journey');
    await expect(journey).toBeVisible();
    await page.addStyleTag({content:'[data-testid="journey-step-label"] {font-family:"DejaVu Sans", Arial, sans-serif !important;font-size:15px !important;font-weight:800 !important;letter-spacing:0.04em !important}'});
    await page.evaluate(()=>document.fonts.ready);
    for(const width of [320,390,480,1440]){
      await page.setViewportSize({width,height:844});
      await expectResponsivePhaseGrid(journey);
      await expectWholeLabels(journey);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
      expect((await page.getByTestId('guest-journey-continue').boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    // A narrow actual card inside a wide viewport must still stack phases.
    await journey.evaluate((el:HTMLElement)=>{el.style.maxWidth='280px';});
    await expectResponsivePhaseGrid(journey);
    await expectWholeLabels(journey);
    expect(await journey.getByTestId('journey-phase-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)).toBe(1);
  });
}
