import { expect, test, type Page } from './support/scopedTest';
const checkKey='nimmapp_checkins_v2';
const mealKey='nimmapp_moments_v2';
const seed={id:'qa-saved-midday',date:'2026-12-09',time:'12:00',timeOfDay:'midday',createdAt:1,wellbeing:{energyLevel:3}};
const independentMeal={
  id:'qa-unrelated-breakfast',title:'Oatmeal',label:'Breakfast',category:'breakfast',
  date:'2026-12-09',time:'08:00',location:'Home',locationCategory:'home',imageUrl:'',
  notes:'Keep this independent meal',tags:['morning'],createdAt:2,
};
test.use({timezoneId:'UTC'});
async function setup(page:Page,origin:string,hasCheck=false,eveningArabic=false,preserveMeal=false) {
  await page.clock.setFixedTime(new Date(eveningArabic?'2026-12-09T17:00:00Z':'2026-12-09T12:00:00Z'));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if (u.origin!==origin||u.pathname.startsWith('/api/')) return r.abort();
    return r.continue();
  });
  await page.addInitScript(({hasCheck,seed,checkKey,mealKey,eveningArabic,preserveMeal,independentMeal})=>{
    localStorage.setItem('rhythm_ui_language_v2',eveningArabic?'ar':'en');
    localStorage.setItem('cary_access_mode_v1','guest');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    if(!sessionStorage.getItem('local-qa-seeded')){
      localStorage.setItem(checkKey,JSON.stringify(hasCheck?[seed]:[]));
      localStorage.setItem(mealKey,JSON.stringify(preserveMeal?[independentMeal]:[]));
      sessionStorage.setItem('local-qa-seeded','true');
    }
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
    let key='';
    let mealWriteFailed=false;
    let quotaRejections=0;
    Object.defineProperty(window,'__localQaQuotaRejections',{get:()=>quotaRejections});
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(this===localStorage){
        if(key==='partial'&&k===mealKey){
          mealWriteFailed=true;
          throw new DOMException('Synthetic meal quota fixture','QuotaExceededError');
        }
        if(key==='partial'&&mealWriteFailed&&k===checkKey){
          throw new DOMException('Synthetic rollback fixture','SecurityError');
        }
        if(k===key) {quotaRejections++;throw new DOMException('Synthetic storage quota fixture','QuotaExceededError');}
      }
      return original.call(this,k,v);
    };
    addEventListener('qa-toggle-storage-fixture',event=>{key=(event as CustomEvent<string>).detail;mealWriteFailed=false});
  },{hasCheck,seed,checkKey,mealKey,eveningArabic,preserveMeal,independentMeal});
  await page.goto('/');
  await expect(page.getByTestId('today-organic-hero')).toBeVisible();
}
const setQuota=(page:Page,key:string)=>page.evaluate(k=>window.dispatchEvent(new CustomEvent('qa-toggle-storage-fixture',{detail:k})),key);
const saved=(page:Page,key:string)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
async function saveSnack(page:Page) {
  const snack=page.getByRole('button',{name:/add a snack if/i});
  await snack.click();
  const dialog=page.getByRole('dialog');
  await dialog.getByPlaceholder('Start typing… e.g. chicken pasta').fill('Apple');
  await dialog.getByRole('button',{name:'Confirm',exact:true}).click();
  await dialog.getByRole('button',{name:'Save meal',exact:true}).click();
  return dialog;
}

test('snack quota leaves the same draft visible and retry writes exactly one entry', async ({page, baseURL}) => {
  await setup(page, new URL(baseURL!).origin);
  await setQuota(page, mealKey);
  const dialog = await saveSnack(page);
  await expect(dialog.getByRole('alert')).toContainText('Browser storage is full');
  await expect(dialog.getByText('Apple', {exact:true})).toBeVisible();
  expect(await saved(page, mealKey)).toEqual([]);

  await setQuota(page, '');
  await dialog.getByRole('button', {name:'Save meal', exact:true}).click();
  await expect(dialog).toHaveCount(0);
  expect(await saved(page, mealKey)).toEqual([expect.objectContaining({title:'Apple',category:'snack'})]);
});

test('check-in quota preserves the changed input and only commits on successful retry', async ({page, baseURL}) => {
  await setup(page, new URL(baseURL!).origin, true);
  await page.getByTestId('today-phase-midday').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', {name:'One more step', exact:true}).click();
  const energy = dialog.getByRole('slider', {name:'How is your energy right now?'});
  await expect(energy).toHaveValue('3');
  await energy.fill('5');
  await setQuota(page, checkKey);
  const save = dialog.getByRole('button', {name:'Save changes', exact:true});
  await save.click();
  await expect(dialog.getByRole('alert')).toContainText('Browser storage is full');
  await expect(energy).toHaveValue('5');
  expect(await saved(page, checkKey)).toEqual([seed]);
  expect(await saved(page, mealKey)).toEqual([]);

  await setQuota(page, '');
  await save.click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  expect(await saved(page, checkKey)).toEqual([{...seed, wellbeing:{energyLevel:5}, coachSummary:expect.any(String)}]);
});


async function expectOneLinkedMeal(page:Page,title:string) {
  await page.reload();
  const checks=await saved(page,checkKey);
  const meals=await saved(page,mealKey);
  expect(checks).toEqual([expect.objectContaining({
    timeOfDay:'midday',food:expect.objectContaining({mealTitle:title}),
  })]);
  expect(meals).toHaveLength(2);
  expect(meals).toEqual(expect.arrayContaining([
    expect.objectContaining({id:independentMeal.id,notes:independentMeal.notes}),
    expect.objectContaining({
      title,category:'lunch',tags:expect.arrayContaining([`source-checkin:${checks[0].id}`]),
    }),
  ]));
}

test('failed meal write and rollback give a persistent partial-save warning in the daily editor', async ({page, baseURL}) => {
  await setup(page, new URL(baseURL!).origin, true, false, true);
  await page.getByTestId('today-phase-midday').click();
  const dialog=page.getByRole('dialog');
  const meal=dialog.getByPlaceholder('What did you eat? Search or type…');
  await meal.fill('Rice bowl');
  await meal.press('Enter');
  await dialog.getByRole('button',{name:'One more step',exact:true}).click();
  const energy=dialog.getByRole('slider',{name:'How is your energy right now?'});
  await energy.fill('5');
  const save=dialog.getByRole('button',{name:'Save changes',exact:true});
  await setQuota(page,'partial');
  await save.click();

  await expect(dialog.getByRole('alert')).toContainText('partially saved');
  await expect(energy).toHaveValue('5');
  expect(await saved(page,checkKey)).toEqual([expect.objectContaining({
    id:seed.id,wellbeing:expect.objectContaining({energyLevel:5}),
  })]);
  expect(await saved(page,mealKey)).toEqual([expect.objectContaining({id:independentMeal.id})]);

  // A later simple quota failure does not undo the earlier possible partial write.
  await setQuota(page,checkKey);
  const quotaRejections=()=>page.evaluate(()=> (window as typeof window & {__localQaQuotaRejections:number}).__localQaQuotaRejections);
  const beforeRejections=await quotaRejections();
  await save.click();
  // The earlier partial alert deliberately persists. It cannot prove the
  // second asynchronous write actually reached the quota failure. Keep the
  // fault armed until that exact rejection has occurred and the lock released.
  await expect.poll(quotaRejections).toBe(beforeRejections+1);
  await page.evaluate(async()=>{
    await navigator.locks.request('rhythm-device-journal-v1',()=>undefined);
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  });
  await expect(dialog.getByRole('alert')).toContainText('partially saved');
  await expect(energy).toHaveValue('5');
  expect(await saved(page,checkKey)).toEqual([expect.objectContaining({id:seed.id,wellbeing:expect.objectContaining({energyLevel:5})})]);
  expect(await saved(page,mealKey)).toEqual([expect.objectContaining({id:independentMeal.id})]);

  await setQuota(page,'');
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expectOneLinkedMeal(page,'Rice bowl');
});

test('the Arabic catch-up editor also keeps its draft when the meal write and rollback fail', async ({page, baseURL},testInfo) => {
  await setup(page, new URL(baseURL!).origin, false, true, true);
  await page.getByTestId(testInfo.project.name==='android-arabic'?'mobile-coach-nav':'desktop-coach-nav').click();
  await page.getByRole('button',{name:'ابدأ تسجيل يومك',exact:true}).click();
  const dialog=page.getByTestId('catchup-midday-dialog');
  const meal=dialog.getByPlaceholder('ماذا أكلت؟ ابحث أو اكتب…');
  await meal.fill('أرز بالدجاج');
  await meal.press('Enter');
  const notes=dialog.getByRole('textbox',{name:'شيء تحب تتذكره؟ (اختياري)'});
  await notes.fill('وجبة متأخرة');
  const save=dialog.getByRole('button',{name:'أضف اللحظة',exact:true});
  await setQuota(page,'partial');
  await save.click();

  await expect(dialog.getByRole('alert')).toContainText('ربما تم حفظ تسجيلك جزئيًا فقط');
  await expect(notes).toHaveValue('وجبة متأخرة');
  expect(await saved(page,checkKey)).toHaveLength(1);
  expect(await saved(page,mealKey)).toEqual([expect.objectContaining({id:independentMeal.id})]);

  await setQuota(page,'');
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expectOneLinkedMeal(page,'أرز بالدجاج');
});
