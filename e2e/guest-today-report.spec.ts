import { expect, test, type Page, type Locator } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] }, timezoneId: 'Pacific/Auckland' });
const today = '2026-01-09', yesterday='2026-01-08', tomorrow='2026-01-10';
const keys = ['nimmapp_moments_v2', 'nimmapp_checkins_v2'];
const meal = (id: string, date = today, extra: Partial<FoodMoment> = {}): FoodMoment => ({ id, date, title: 'Recorded meal', category: 'breakfast', time: '', label: '', location: '', imageUrl: '', tags: [], createdAt: 1, ...extra });
const check = (extra: Partial<DailyCheckIn> = {}): DailyCheckIn => ({ id: 'visual-checkin:' + today + ':morning', date: today, timeOfDay: 'morning', time: '', createdAt: 1, wellbeing: {}, sleep: {wakeFeeling:'normal'}, visualObservedAt: {'sleep.wakeFeeling':10}, ...extra });
const copy = {
  ar: {lang:'العربية',first:/سجّل أول وجبة/,today:'اليوم',journal:'اليوميات',back:'العودة إلى اليوم',backJournal:'العودة إلى اليوميات',open:'راجع تسجيلات اليوم',wake:'الشعور عند الاستيقاظ',edit:'تعديل',dinner:'عشاء',save:'احفظ الوجبة',remove:'حذف'},
  en: {lang:'English',first:/Log your first meal/,today:'Today',journal:'Journal',back:'Back to Today',backJournal:'Back to journal',open:'Review today’s entries',wake:'Feeling on waking',edit:'Edit',dinner:'Dinner',save:'Save meal',remove:'Delete'},
} as const;
const storage = (page: Page) => page.evaluate(keys => keys.map(k=>localStorage.getItem(k)),keys);
async function seed(page:Page, rows:FoodMoment[], checks:DailyCheckIn[]) {
  await page.evaluate(({keys,rows,checks})=>{localStorage.setItem(keys[0],JSON.stringify(rows));localStorage.setItem(keys[1],JSON.stringify(checks));},{keys,rows,checks});
  await page.reload();
}
async function observeWrites(page:Page) {
  await page.evaluate(keys=>{
    const original=Storage.prototype.setItem, writes:string[]=[];
    Object.defineProperty(window,'__reportWrites',{value:writes});
    Storage.prototype.setItem=function(k,v){if(keys.includes(k))writes.push(k);return original.call(this,k,v);};
  },keys);
}
const writes=(page:Page)=>page.evaluate(()=>(window as unknown as {__reportWrites:string[]}).__reportWrites);
const report=(page:Page)=>page.getByTestId('guest-day-review');
const shortcut=(page:Page)=>page.getByTestId('guest-today-review');
async function checkGeometry(page:Page, target:Locator, width:number) {
  const b=await target.boundingBox();expect(b?.width).toBeGreaterThanOrEqual(44);expect(b?.height).toBeGreaterThanOrEqual(44);
  expect(b!.x).toBeGreaterThanOrEqual(-1);expect(b!.x+b!.width).toBeLessThanOrEqual(width+1);
  expect(await target.evaluate(node=>{const box=node.getBoundingClientRect();const range=document.createRange();range.selectNodeContents(node);return [...range.getClientRects()].filter(r=>r.width>0).every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1)})).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
}
for (const locale of ['ar','en'] as const) {
  const c=copy[locale];
  const ready=async(page:Page)=>{
    await page.clock.install({time:new Date('2026-01-09T01:00:00Z')});
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:c.lang,exact:true}).click();
    await page.getByRole('button',{name:c.first}).click();await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');
    await expect(page.getByTestId('guest-day-hub')).toBeVisible();
  };
  test(`guest direct Today report ${locale}: exact observed day, responsive target, local data and origin isolation`,async({page})=>{
    await ready(page);await expect(shortcut(page)).toHaveCount(0);
    const invalid=[meal('older',yesterday),meal('future',tomorrow),meal('moment-1'),meal('duplicate'),meal('duplicate',yesterday),meal('blank',today,{title:' '}),meal('bad-date','2026-02-30'),meal('wrong-catalog',today,{mealSelection:{kind:'catalog',id:'unknown' as never}})];
    await seed(page,invalid, [check({id:'legacy'})]);await expect(shortcut(page)).toHaveCount(0);
    await seed(page,[...invalid,meal('today-real')],[check()]);
    const before=await storage(page), beforeUx=await page.evaluate(()=>localStorage.getItem('rhythm_ux_session_v1'));
    const external:string[]=[];await page.route('**/rest/v1/ux_events',route=>{external.push(route.request().postData()??'');return route.abort();});
    await observeWrites(page);
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});await expect(shortcut(page)).toHaveText(c.open);
      await checkGeometry(page,shortcut(page),width);await shortcut(page).focus();await page.keyboard.press('Enter');
      await expect(report(page)).toBeVisible();await expect(page.getByTestId('guest-review-heading')).toBeFocused();
      await expect(report(page).locator('[data-testid^="guest-review-meal-"]')).toHaveCount(1);
      await expect(report(page).getByTestId('guest-review-meal-today-real')).toBeVisible();
      await expect(report(page)).toContainText(c.wake);await expect(page.getByTestId('guest-review-back')).toHaveText(c.back);
      await checkGeometry(page,page.getByTestId('guest-review-back'),width);
      expect(await report(page).evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
      await page.getByTestId('guest-review-back').click();await expect(shortcut(page)).toBeFocused();
    }
    await shortcut(page).click();await page.getByRole('button',{name:c.today,exact:true}).filter({visible:true}).click();
    await page.getByTestId('today-visual-journal').click();await page.getByTestId('guest-history-card-'+today).click();
    await expect(page.getByTestId('guest-review-back')).toHaveText(c.backJournal);await page.getByTestId('guest-review-back').click();
    await expect(page.getByTestId('guest-history-card-'+today)).toBeFocused();
    await page.getByRole('button',{name:c.today,exact:true}).filter({visible:true}).click();await page.getByTestId('today-visual-discoveries').click();
    await page.getByTestId('guest-insights-review').click();await expect(page.getByTestId('guest-review-back')).toHaveText(c.backJournal);
    await page.getByTestId('guest-review-back').click();await expect(page.getByTestId('guest-review-open')).toBeFocused();
    expect(await storage(page)).toEqual(before);expect(await writes(page)).toEqual([]);expect(external).toEqual([]);
    expect(await page.evaluate(()=>localStorage.getItem('rhythm_ux_session_v1'))).toEqual(beforeUx);
  });
  test(`guest direct Today report ${locale}: check-in-only partial evidence and stale midnight do not redirect`,async({page})=>{
    await ready(page);await seed(page,[meal('other',yesterday),meal('next-date',tomorrow)],[check()]);
    await expect(shortcut(page)).toBeVisible();await shortcut(page).click();await expect(report(page)).toContainText(c.wake);
    await expect(report(page).locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);
    await page.getByTestId('guest-review-back').click();await expect(shortcut(page)).toBeFocused();
    const before=await storage(page);await observeWrites(page);
    await page.clock.setSystemTime(new Date('2026-01-09T10:59:00Z'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(shortcut(page)).toBeVisible();await page.clock.setSystemTime(new Date('2026-01-09T11:00:00Z'));
    // Detached clock tick: click must refresh rather than opening another date.
    await shortcut(page).evaluate((el:HTMLElement)=>el.click());await expect(report(page)).toHaveCount(0);
    await expect(page.getByTestId('guest-day-hub')).toBeVisible();await expect(shortcut(page)).toBeVisible();
    await shortcut(page).click();await expect(report(page).getByTestId('guest-review-meal-next-date')).toBeVisible();
    await expect(report(page)).not.toContainText(c.wake);await page.getByTestId('guest-review-back').click();
    expect(await storage(page)).toEqual(before);expect(await writes(page)).toEqual([]);
  });
  test(`guest direct Today report ${locale}: edit and delete last evidence return safely, reload and archive remain correct`,async({page})=>{
    await ready(page);await seed(page,[meal('only',today,{mealSelection:{kind:'unlisted'}}),meal('older',yesterday)],[]);
    await shortcut(page).click();const entry=report(page).getByTestId('guest-review-meal-only');await entry.click();
    await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.edit,exact:true}).click();
    const editor=page.getByTestId('visual-meal-dialog');
    await editor.getByRole('button',{name:c.dinner,exact:true}).click();await editor.getByRole('button',{name:c.save,exact:true}).click();
    await expect(entry).toContainText(c.dinner);await entry.click();page.once('dialog',d=>d.accept());
    await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.remove,exact:true}).click();
    await expect(report(page)).toHaveCount(0);await expect(page.getByTestId('guest-day-hub')).toBeVisible();
    await expect(shortcut(page)).toHaveCount(0);await expect(page.getByTestId('guest-today-heading')).toBeFocused();
    await page.reload();await expect(shortcut(page)).toHaveCount(0);await page.getByTestId('today-visual-journal').click();
    await expect(page.getByTestId('guest-history-card-'+yesterday)).toBeVisible();
    await expect(page.getByTestId('guest-history-card-'+today)).toHaveCount(0);
  });
}
