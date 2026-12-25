import { expect, test, type Page } from './support/scopedTest';

const copy={
 ar:{review:'راجع وجبات اليوم المسجلة',journal:'افتح اليوميات',today:'اليوم',back:'العودة إلى كل الأيام المطابقة',close:'إغلاق',remove:'حذف',add:'إضافة تدوينة'},
 en:{review:'Review today’s recorded meals',journal:'Open journal',today:'Today',back:'Return to all matching days',close:'Close',remove:'Delete',add:'Add entry'},
};
type Locale=keyof typeof copy;
type Flavor='mixed'|'single'|'none'|'seed'|'blank'|'invalid'|'photo'|'checkin';
async function seed(page:Page,locale:Locale,flavor:Flavor='mixed'){
 await page.addInitScript(({locale,flavor})=>{
  if(sessionStorage.getItem('today-review-seeded'))return;
  sessionStorage.setItem('today-review-seeded','true');
  sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  localStorage.setItem('rhythm_ui_language_v2',locale);
  localStorage.setItem('cary_access_mode_v1','guest');
  localStorage.setItem('cary_onboarding_v2_complete','true');
  localStorage.setItem('rhythm_guest_meal_first_v1',String(flavor==='photo'));
  const key=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const now=new Date(),older=new Date(now);
  older.setDate(now.getDate()-1);
  const meal=(id:string,date:string,title='Harira')=>({id,date,title,category:'lunch',time:'12:00',location:'',imageUrl:'',tags:[],createdAt:1});
  let entries=[meal('today',key(now)),meal('older',key(older),'Couscous')];
  if(flavor==='single')entries=entries.slice(0,1);
  if(flavor==='none'||flavor==='checkin')entries=entries.slice(1);
  if(flavor==='seed')entries=[meal('moment-1',key(now))];
  if(flavor==='blank')entries=[{...meal('blank',key(now),' '),mealSelection:{kind:'own-photo'},imageUrl:'data:image/jpeg;base64,/9j/2Q=='} as typeof entries[number]];
  if(flavor==='invalid')entries=[meal('today',key(now)),meal('malformed','bad','Malformed')];
  localStorage.setItem('nimmapp_moments_v2',JSON.stringify(entries));
  if(flavor==='checkin')localStorage.setItem('nimmapp_checkins_v2',JSON.stringify([{id:'checkin-real',date:key(now),time:'12:00',timeOfDay:'midday',createdAt:1,wellbeing:{energyLevel:5}}]));
 },{locale,flavor});
 await page.goto('/');
 await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
}
const review=(page:Page)=>page.getByTestId('today-review-meals');
const reset=(page:Page)=>page.getByTestId('timeline-day-focus-reset');
const headings=(page:Page)=>page.getByTestId('moments-timeline').getByRole('heading',{level:3});
const stored=(page:Page)=>page.evaluate(()=>localStorage.getItem('nimmapp_moments_v2'));
const todayNav=(page:Page,locale:Locale,isMobile:boolean)=>
 (isMobile?page.getByRole('navigation').filter({has:page.getByTestId('mobile-moments-nav')}):page.getByTestId('rhythm-navigation-shell').getByRole('navigation'))
 .getByRole('button',{name:copy[locale].today,exact:true});

for(const locale of ['ar','en'] as const){
 test(`Today review opens only the actual current meal day and restores normal journal in ${locale}`,async({page,isMobile})=>{
  await seed(page,locale);
  const before=await stored(page);
  for(const width of isMobile?[320,390]:[1440]){
   await page.setViewportSize({width,height:900});
   await review(page).scrollIntoViewIfNeeded();
   await expect(review(page)).toHaveAccessibleName(copy[locale].review);
   expect((await review(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   await review(page).focus();
   await page.keyboard.press('Tab');
   await page.keyboard.press('Shift+Tab');
   await expect(review(page)).toBeFocused();
   await expect(review(page)).toHaveCSS('outline-style','solid');
   if(width===320)await review(page).tap();
   else await page.keyboard.press('Enter');
   await expect(headings(page)).toHaveCount(1);
   await expect(headings(page).first()).toBeFocused();
   await expect(page.getByTestId('timeline-moment-today')).toBeVisible();
   await expect(page.getByTestId('timeline-moment-older')).toHaveCount(0);
   await expect(reset(page)).toHaveAccessibleName(copy[locale].back);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
   await page.getByTestId('timeline-moment-today').click();
   await expect(page.getByTestId('moment-detail-modal')).toBeVisible();
   await page.getByTestId('moment-detail-modal').getByRole('button',{name:copy[locale].close,exact:true}).click();
   await expect(reset(page)).toBeVisible();
   await page.getByRole('button',{name:copy[locale].add,exact:true}).click();
   const capture=page.locator('[aria-labelledby="capture-choice-title"]');
   await expect(capture).toBeVisible();
   await capture.getByRole('button',{name:copy[locale].close,exact:true}).click();
   await reset(page).click();
   await expect(headings(page)).toHaveCount(2);
   await todayNav(page,locale,isMobile).click();
   await review(page).click();
   await expect(headings(page)).toHaveCount(1);
   // Leaving a focused review consumes its one-shot intent, even without Reset.
   await todayNav(page,locale,isMobile).click();
   await page.getByTestId('today-open-journal').click();
   await expect(headings(page)).toHaveCount(2);
   await expect(page.getByTestId('timeline-heading')).toBeFocused();
   await expect(reset(page)).toHaveCount(0);
   await todayNav(page,locale,isMobile).click();
  }
  await expect.poll(()=>stored(page)).toBe(before);
 });
}

test('single current meal day shows simple review and focuses date heading',async({page})=>{
 await seed(page,'en','single');
 await review(page).click();
 await expect(headings(page)).toHaveCount(1);
 await expect(headings(page).first()).toBeFocused();
 await expect(reset(page)).toHaveCount(0);
});
test('invalid other dates do not leak into the current-day view',async({page})=>{
 await seed(page,'en','invalid');
 await review(page).click();
 await expect(page.getByTestId('timeline-moment-malformed')).toHaveCount(0);
 await expect(headings(page).first()).toBeFocused();
 await reset(page).click();
 await expect(page.getByTestId('timeline-moment-malformed')).toBeVisible();
});
for(const flavor of ['none','seed','blank','checkin','photo'] as const){
 test(`review action absent for ${flavor}`,async({page})=>{
  await seed(page,'en',flavor);
  await expect(review(page)).toHaveCount(0);
  if(flavor==='photo')await expect(page.getByTestId('today-visual-journal')).toBeVisible();
  else await expect(page.getByTestId('today-open-journal')).toBeVisible();
 });
}
test('deleting the last selected meal restores ordinary journal and does not reopen stale review',async({page,isMobile})=>{
 await seed(page,'en');
 await review(page).click();
 await page.getByTestId('timeline-moment-today').click();
 page.once('dialog',dialog=>dialog.accept());
 await page.getByTestId('moment-detail-modal').getByRole('button',{name:'Delete',exact:true}).click();
 await expect(reset(page)).toHaveCount(0);
 await expect(page.getByTestId('timeline-moment-older')).toBeVisible();
 await todayNav(page,'en',isMobile).click();
 await expect(review(page)).toHaveCount(0);
 await page.getByTestId('today-open-journal').click();
 await expect(headings(page)).toHaveCount(1);
 await expect(page.getByTestId('timeline-heading')).toBeFocused();
 await expect.poll(async()=>JSON.parse(await stored(page)??'[]').map((m:{id:string})=>m.id)).toEqual(['older']);
});
test('Today refreshes the action on local day rollover',async({page})=>{
 await page.clock.install();
 await seed(page,'en');
 await expect(review(page)).toBeVisible();
 const nearMidnight=await page.evaluate(()=>new Date().setHours(23,59,45,0));
 await page.clock.setSystemTime(nearMidnight);
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(review(page)).toBeVisible();
 await page.clock.fastForward(25_000);
 await expect(review(page)).toHaveCount(0);
 await expect(page.getByTestId('today-open-journal')).toBeVisible();
});
