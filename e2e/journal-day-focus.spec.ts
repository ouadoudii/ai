import { expect, test, type Page } from './support/scopedTest';

const phrases = {
  ar: {open:'افتح اليوميات',review:'راجع هذا اليوم',back:'العودة إلى كل الأيام المطابقة',jump:'انتقل إلى يوم',close:'إغلاق',remove:'حذف',add:'إضافة تدوينة'},
  en: {open:'Open journal',review:'Review this day',back:'Return to all matching days',jump:'Jump to a day',close:'Close',remove:'Delete',add:'Add entry'},
};
const dates = ['2026-09-20','2026-09-21','2026-09-22'];
const meals = [
  {id:'focus-a',title:'Harira A',date:dates[0],category:'lunch',isFavorite:true},
  {id:'focus-b',title:'Harira B',date:dates[1],category:'lunch',isFavorite:true},
  {id:'focus-b2',title:'Harira B snack',date:dates[1],category:'snack',isFavorite:false},
  {id:'focus-c',title:'Harira C',date:dates[2],category:'lunch',isFavorite:true},
  {id:'focus-other',title:'Couscous',date:dates[2],category:'dinner',isFavorite:false},
].map((m,i)=>({...m,time:'12:00',location:'',imageUrl:'',tags:[],createdAt:i}));

const stored = (page:Page)=>page.evaluate(()=>localStorage.getItem('nimmapp_moments_v2'));
async function seed(page:Page,locale:'ar'|'en',entries=meals,photo=false){
 await page.addInitScript(({locale,entries,photo})=>{
   if(sessionStorage.getItem('journal-focus-seeded'))return;
   sessionStorage.setItem('journal-focus-seeded','true');
   sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
   localStorage.setItem('rhythm_ui_language_v2',locale);
   localStorage.setItem('cary_access_mode_v1','guest');
   localStorage.setItem('cary_onboarding_v2_complete','true');
   localStorage.setItem('rhythm_guest_meal_first_v1',String(photo));
   localStorage.setItem('nimmapp_moments_v2',JSON.stringify(entries));
 },{locale,entries,photo});
 await page.goto('/');
 await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
 if(photo)await page.getByTestId('today-visual-journal').click();
 else await page.getByRole('button',{name:phrases[locale].open,exact:true}).click();
}
const review=(page:Page,day:string)=>page.getByTestId(`timeline-review-day-${day}`);
const headings=(page:Page)=>page.getByTestId('moments-timeline').getByRole('heading',{level:3});
const reset=(page:Page)=>page.getByTestId('timeline-day-focus-reset');

for(const locale of ['ar','en'] as const){
 test(`focus preserves matched journal filters, date, and data in ${locale}`,async({page,isMobile})=>{
   await seed(page,locale);
   const before=await stored(page);
   await page.getByTestId('timeline-search').fill('Harira');
   await page.getByTestId('timeline-filter-favorites').click();
   await page.getByTestId('timeline-category-lunch').click();
   await page.getByTestId('timeline-sort-oldest').click();
   await expect(headings(page)).toHaveCount(3);
   const original=await headings(page).allTextContents();
   for(const width of isMobile?[320,390]:[1440]){
      await page.setViewportSize({width,height:790});
      const action=review(page,dates[1]);
      await action.scrollIntoViewIfNeeded();
      await expect(action).toHaveAccessibleName(`${phrases[locale].review}: ${original[1]}`);
      expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.getByTestId('timeline-moment-focus-a').focus();
      await page.keyboard.press('Tab');
      await expect(action).toBeFocused();
      await expect(action).toHaveCSS('outline-style','solid');
      await page.keyboard.press('Enter');
      await expect(headings(page)).toHaveText([original[1]]);
      await expect(headings(page).first()).toBeFocused();
      await expect(page.getByTestId('timeline-moment-focus-b')).toBeVisible();
      await expect(page.getByTestId('timeline-moment-focus-b2')).toHaveCount(0);
      await expect(page.getByRole('group',{name:phrases[locale].jump,exact:true})).toHaveCount(0);
      await expect(reset(page)).toHaveAccessibleName(phrases[locale].back);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await reset(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await reset(page).focus();
      await page.keyboard.press('Enter');
      await expect(action).toBeFocused();
      await expect(headings(page)).toHaveText(original);
      await expect(page.getByTestId('timeline-search')).toHaveValue('Harira');
      await expect(page.getByTestId('timeline-filter-favorites')).toHaveAttribute('aria-pressed','true');
      await expect(page.getByTestId('timeline-category-lunch')).toHaveAttribute('aria-pressed','true');
      await expect(page.getByTestId('timeline-sort-oldest')).toHaveAttribute('aria-pressed','true');
      await expect(page.getByRole('group',{name:phrases[locale].jump,exact:true})).toBeVisible();
   }
   await review(page,dates[1]).click();
   await page.getByTestId('timeline-moment-focus-b').click();
   await expect(page.getByRole('dialog',{name:'Harira B',exact:true})).toBeVisible();
   await page.getByTestId('moment-detail-modal').getByRole('button',{name:phrases[locale].close,exact:true}).click();
   await expect(reset(page)).toBeVisible();
   await page.getByRole('button',{name:phrases[locale].add,exact:true}).click();
   const capture=page.locator('[role=dialog][aria-labelledby=capture-choice-title]');
   await expect(capture).toBeVisible();
   await capture.getByRole('button',{name:phrases[locale].close,exact:true}).click();
   await expect(reset(page)).toBeVisible();
   await page.getByTestId('timeline-search').fill('Harira A');
   await expect(reset(page)).toHaveCount(0);
   await expect(headings(page)).toHaveCount(1);
   await expect(page.getByTestId('timeline-moment-focus-a')).toBeVisible();
   await page.getByTestId('timeline-search').fill('Harira');
   await expect(headings(page)).toHaveCount(3);
   await expect(reset(page)).toHaveCount(0);
   await review(page,dates[1]).click();
   await page.getByTestId('timeline-sort-newest').click();
   await expect(headings(page)).toHaveText([original[1]]);
   await reset(page).click();
   await expect(headings(page)).toHaveText([...original].reverse());
   await review(page,dates[1]).click();
   await page.getByTestId('timeline-category-snack').click();
   await expect(reset(page)).toHaveCount(0);
   await expect(headings(page)).toHaveCount(0);
   await page.getByTestId('timeline-category-lunch').click();
   await expect(headings(page)).toHaveCount(3);
   await expect(reset(page)).toHaveCount(0);
   await expect.poll(()=>stored(page)).toBe(before);
 });
}

test('deleting the last meal of the focused day restores remaining matching days',async({page})=>{
 const singleDayMeals=meals.filter(m=>m.id!=='focus-b2');
 await seed(page,'ar',singleDayMeals);
 await review(page,dates[1]).click();
 await page.getByTestId('timeline-moment-focus-b').click();
 page.once('dialog',dialog=>dialog.accept());
 await page.getByTestId('moment-detail-modal').getByRole('button',{name:'حذف',exact:true}).click();
 await expect(reset(page)).toHaveCount(0);
 await expect(headings(page)).toHaveCount(2);
 await expect(page.getByTestId('timeline-moment-focus-b')).toHaveCount(0);
 await expect.poll(async()=>JSON.parse((await stored(page))??'[]').map((m:{id:string})=>m.id).sort()).toEqual(singleDayMeals.filter(m=>m.id!=='focus-b').map(m=>m.id).sort());
});

test('picker, one valid day, and malformed dates never offer review actions',async({page})=>{
 await seed(page,'en',[meals[0],{...meals[1],date:'2026-02-29'}]);
 await expect(page.getByTestId('timeline-moment-focus-a')).toBeVisible();
 await expect(page.getByTestId('timeline-moment-focus-b')).toBeVisible();
 await expect(page.locator('[data-testid^="timeline-review-day-"]')).toHaveCount(0);
});
test('photo-first selection-only picker keeps ordinary meal selection',async({page})=>{
 await seed(page,'ar',meals,true);
 await expect(headings(page)).toHaveCount(3);
 await expect(page.locator('[data-testid^="timeline-review-day-"]')).toHaveCount(0);
 await expect(page.getByTestId('timeline-moment-focus-b')).toHaveAttribute('data-visual-moment-id','focus-b');
});
