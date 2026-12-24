import { expect, test, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';
test.use({ storageState:{cookies:[],origins:[]}, timezoneId:'Pacific/Auckland' });
const copy = {
  en:{ lang:'English',first:/Log your first meal/,dish:'Shakshuka',breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',skip:'Skip',cancel:'Cancel',saveMeal:'Save meal',save:'Save answers',refresh:'As usual',duration:'How long did you sleep? (optional)',energy:'Low',midday:'How is your energy this afternoon?',evening:'How is your energy this evening?',add:'Add another',edit:'Edit',remove:'Delete',quick:'Quick check-in',today:'Today' },
  ar:{ lang:'العربية',first:/سجّل أول وجبة/,dish:'شكشوكة',breakfast:'فطور',lunch:'غداء',dinner:'عشاء',skip:'تخطَّ',cancel:'إلغاء',saveMeal:'احفظ الوجبة',save:'احفظ الإجابات',refresh:'عادي',duration:'كم ساعة نمت؟ (اختياري)',energy:'منخفضة',midday:'كيف طاقتك الآن في منتصف اليوم؟',evening:'كيف طاقتك الآن هذا المساء؟',add:'أضف وجبة أخرى',edit:'تعديل',remove:'حذف',quick:'اطمئنان سريع',today:'اليوم' },
} as const;
const ts = (h:number,m=0,day=9) => new Date(Date.UTC(2026,0,day-1,h+11,m)); // local NZ summer UTC+13
const data = (page:Page)=>page.evaluate(()=>({
  meals:JSON.parse(localStorage.getItem('nimmapp_moments_v2')||'[]') as FoodMoment[],
  checks:JSON.parse(localStorage.getItem('nimmapp_checkins_v2')||'[]') as DailyCheckIn[],
}));
for(const locale of ['ar','en'] as const){
  const c=copy[locale];
  const ready=async(page:Page,h:number,m=0)=>{
    await page.clock.install({time:ts(h,m)});
    await page.goto('/');
    await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:c.lang,exact:true}).click();
    await page.getByRole('button',{name:c.first}).click();
    await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    return page.getByTestId('guest-day-journey');
  };
  const time=async(page:Page,h:number,m=0,day=9)=>{
    await page.clock.setSystemTime(ts(h,m,day));
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  };
  test(`guest direct journey ${locale}: all nine moments and separate energy controls, optional meal selection and scoped sleep persist only explicit answers`,async({page})=>{
    const j=await ready(page,4,59);
    const select=(id:string)=>j.getByTestId(`journey-select-${id}`);
    const check=page.getByTestId('visual-check-in-dialog'),meal=page.getByTestId('visual-meal-dialog');
    const before=await data(page);
    const writes=async()=>page.evaluate(()=> (window as unknown as {__writes:string[]}).__writes);
    await page.evaluate(()=>{const original=Storage.prototype.setItem;const keys:string[]=[];Object.defineProperty(window,'__writes',{value:keys});Storage.prototype.setItem=function(k,v){if(k==='nimmapp_moments_v2'||k==='nimmapp_checkins_v2')keys.push(k);return original.call(this,k,v);};});
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});
      await expect(j.locator('button[data-testid^="journey-select-"]')).toHaveCount(11);
      await expect(j.getByTestId("journey-phase-grid").locator("button")).toHaveCount(9);
      for(const id of ['sleep','breakfast','lunch','midday','dinner','evening']){
        const box=await select(id).boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);expect(box?.width).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    }
    for(const id of ['sleep','midday','evening']){
      await expect(select(id)).toBeDisabled();
      // Direct DOM click challenges the callback as well as native/ARIA handling.
      await select(id).evaluate((el:HTMLElement)=>el.click()); await expect(check).toHaveCount(0);
    }
    for(const id of ['breakfast','lunch','dinner'] as const){
      await expect(select(id)).toBeEnabled();await select(id).focus();await page.keyboard.press('Enter');
      await expect(meal).toBeVisible();await meal.getByRole('button',{name:c.dish,exact:true}).click();
      await expect(meal.getByRole('button',{name:c[id],exact:true})).toHaveAttribute('aria-pressed','true');
      await page.keyboard.press('Escape');await expect(select(id)).toBeFocused();
    }
    expect(await data(page)).toEqual(before);expect(await writes()).toEqual([]);
    await time(page,5);await expect(select('sleep')).toBeEnabled();await select('sleep').click();
    await expect(check.getByTestId('visual-sleep-check-in')).toBeVisible();
    await expect(check.getByTestId('visual-energy-check-in')).toHaveCount(0);
    await expect(check.getByTestId('visual-meal-check-in')).toHaveCount(0);
    await expect(check.getByRole('button',{name:c.save,exact:true})).toBeDisabled();
    await check.getByRole('button',{name:c.refresh,exact:true}).click();
    await page.keyboard.press('Escape');await expect(select('sleep')).toBeFocused();expect(await writes()).toEqual([]);
    await select('sleep').click();await check.getByRole('button',{name:c.refresh,exact:true}).click();
    await check.getByRole('button',{name:c.save,exact:true}).click();
    await expect(select('sleep')).toBeFocused();await expect(j.getByTestId('journey-step-sleep')).toHaveAttribute('data-state','partial');
    expect((await data(page)).checks).toEqual([expect.objectContaining({date:'2026-01-09',timeOfDay:'morning',sleep:{wakeFeeling:'normal'},wellbeing:{}})]);
    await select('dinner').click();await meal.getByRole('button',{name:c.dish,exact:true}).click();
    await meal.getByRole('button',{name:c.breakfast,exact:true}).click();
    await meal.getByRole('button',{name:c.saveMeal,exact:true}).click();await expect(meal).toHaveCount(0);
    await expect(j.getByTestId('journey-step-breakfast')).toHaveAttribute('data-state','recorded');
    await expect(select('breakfast')).toContainText(c.add);
    await select('breakfast').click();await meal.getByRole('button',{name:c.dish,exact:true}).click();
    await expect(meal.getByRole('button',{name:c.breakfast,exact:true})).toHaveAttribute('aria-pressed','true');
    await meal.getByRole('button',{name:c.saveMeal,exact:true}).click();await expect(meal).toHaveCount(0);
    expect((await data(page)).meals).toHaveLength(2);
    await page.reload();await expect(j.getByTestId('journey-step-breakfast')).toHaveAttribute('data-state','recorded');
    await page.locator('[data-visual-moment-id]').first().click();await page.once('dialog',d=>d.accept());
    await page.getByTestId('moment-detail-modal').getByRole('button',{name:c.remove,exact:true}).click();await expect(page.getByTestId('moment-detail-modal')).toHaveCount(0);
    expect((await data(page)).meals).toHaveLength(1);
    await expect(j.getByTestId('journey-step-breakfast')).toHaveAttribute('data-state','recorded');
    await select('lunch').click();await meal.getByRole('button',{name:c.dish,exact:true}).click();
    await meal.getByRole('button',{name:c.skip,exact:true}).first().click();
    await meal.getByRole('button',{name:c.saveMeal,exact:true}).click();await expect(meal).toHaveCount(0);
    expect((await data(page)).meals).toEqual(expect.arrayContaining([expect.objectContaining({category:'meal',time:''})]));
    await expect(j.getByTestId('journey-step-lunch')).toHaveAttribute('data-state','later');
    await page.getByTestId('today-visual-check-in').click();
    await expect(check.getByTestId('visual-sleep-check-in')).toBeVisible();await expect(check.getByTestId('visual-energy-check-in')).toBeVisible();await expect(check.getByTestId('visual-meal-check-in')).toBeVisible();
  });
  test(`guest direct journey ${locale}: exact energy phase, stale boundary, invalid clock refresh, quota and local midnight`,async({page})=>{
    const j=await ready(page,10,59);
    const select=(id:string)=>j.getByTestId(`journey-select-${id}`), check=page.getByTestId('visual-check-in-dialog');
    const initial=await data(page);
    await page.clock.setSystemTime(ts(11)); // deliberately no focus/timer event
    await select('breakfast').evaluate((el:HTMLElement)=>el.click());
    await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);await expect(j).toHaveAttribute('data-journey-phase','midday');
    await expect(select('midday')).toBeEnabled();await expect(select('evening')).toBeDisabled();
    await select('midday').focus();await page.keyboard.press('Enter');
    await expect(check.getByTestId('visual-energy-check-in')).toContainText(c.midday);
    await expect(check.getByTestId('visual-sleep-check-in')).toHaveCount(0);await expect(check.getByTestId('visual-meal-check-in')).toHaveCount(0);
    await check.getByRole('button',{name:new RegExp(`· ${c.energy}$`)}).click();
    await page.keyboard.press('Escape');await expect(select('midday')).toBeFocused();expect(await data(page)).toEqual(initial);
    const bad:DailyCheckIn={id:'visual-checkin:2026-01-09:midday',date:'2026-01-09',timeOfDay:'midday',time:'16:30',createdAt:100,wellbeing:{energyLevel:2},visualObservedAt:{'wellbeing.energyLevel':1000}};
    await page.evaluate(row=>localStorage.setItem('nimmapp_checkins_v2',JSON.stringify([row])),bad);await page.reload();await time(page,11);
    await select('midday').click();await expect(check.locator('[aria-pressed="true"]')).toHaveCount(0);
    await check.getByRole('button',{name:new RegExp(`· ${c.energy}$`)}).click();
    await page.evaluate(()=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='nimmapp_checkins_v2')throw new DOMException('test quota','QuotaExceededError');return old.call(this,k,v);};});
    await check.getByRole('button',{name:c.save,exact:true}).click();await expect(check.getByRole('alert')).toBeVisible();expect((await data(page)).checks).toEqual([bad]);
    await page.keyboard.press('Escape');await page.reload();await time(page,11);
    await select('midday').click();await check.getByRole('button',{name:new RegExp(`· ${c.energy}$`)}).click();await check.getByRole('button',{name:c.save,exact:true}).click();
    await expect(check).toHaveCount(0);
    const noon=await data(page);expect(noon.checks).toEqual([expect.objectContaining({time:'11:00',timeOfDay:'midday',wellbeing:{energyLevel:2}})]);
    await expect(j.getByTestId('journey-step-midday')).toHaveAttribute('data-state','recorded');
    await time(page,17,59);await select('midday').click();await check.getByRole('button',{name:/· /}).last().click();
    await page.clock.setSystemTime(ts(18));
    await check.getByRole('button',{name:c.save,exact:true}).click();await expect(check.getByRole('alert')).toBeVisible();expect(await data(page)).toEqual(noon);
    await page.keyboard.press('Escape');await time(page,18);
    await expect(select('midday')).toBeDisabled();await select('midday').evaluate((el:HTMLElement)=>el.click());await expect(check).toHaveCount(0);
    await select('evening').click();await expect(check.getByTestId('visual-energy-check-in')).toContainText(c.evening);
    await check.getByRole('button',{name:new RegExp(`· ${c.energy}$`)}).click();await check.getByRole('button',{name:c.save,exact:true}).click();
    await expect(check).toHaveCount(0);
    const evening=await data(page);expect(evening.checks).toHaveLength(2);expect(evening.checks).toContainEqual(noon.checks[0]);
    await time(page,23,59);await page.clock.setSystemTime(ts(0,0,10));
    await select('evening').evaluate((el:HTMLElement)=>el.click());await expect(check).toHaveCount(0);
    await expect(j).toHaveAttribute('data-journey-date','2026-01-10');await expect(select('evening')).toBeDisabled();expect(await data(page)).toEqual(evening);
    await time(page,23,59,10);await select('sleep').click();
    await expect(check.getByTestId('visual-sleep-check-in')).toBeVisible();
    await expect(check.getByTestId('visual-energy-check-in')).toHaveCount(0);
    await check.getByRole('button',{name:c.refresh,exact:true}).click();
    await page.clock.setSystemTime(ts(0,0,11));await check.getByRole('button',{name:c.save,exact:true}).click();
    await expect(check.getByRole('alert')).toBeVisible();expect(await data(page)).toEqual(evening);
  });
}
