import { expect, test, type Page } from '@playwright/test';
const checkKey='nimmapp_checkins_v1';
const mealKey='nimmapp_moments_v1';
const seed={id:'qa-saved-midday',date:'2026-12-09',time:'12:00',timeOfDay:'midday',createdAt:1,wellbeing:{energyLevel:3}};
test.use({timezoneId:'UTC'});
async function setup(page:Page,origin:string,hasCheck=false) {
  await page.clock.setFixedTime(new Date('2026-12-09T12:00:00Z'));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if (u.origin!==origin||u.pathname.startsWith('/api/')) return r.abort();
    return r.continue();
  });
  await page.addInitScript(({hasCheck,seed,checkKey,mealKey})=>{
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','guest');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    if(!sessionStorage.getItem('local-qa-seeded')){
      localStorage.setItem(checkKey,JSON.stringify(hasCheck?[seed]:[]));
      localStorage.setItem(mealKey,'[]');
      sessionStorage.setItem('local-qa-seeded','true');
    }
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
    let key='';
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(this===localStorage&&k===key) throw new DOMException('Synthetic storage quota fixture','QuotaExceededError');
      return original.call(this,k,v);
    };
    addEventListener('qa-toggle-storage-fixture',event=>{key=(event as CustomEvent<string>).detail});
  },{hasCheck,seed,checkKey,mealKey});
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
