import { expect, test, type Page } from './support/scopedTest';

test.use({ storageState:{cookies:[],origins:[]}, timezoneId:'UTC' });
const day = '2026-01-09';
const now = (hour: number) => new Date(`${day}T${String(hour).padStart(2,'0')}:00:00Z`);
const keys = ['nimmapp_moments_v2','nimmapp_checkins_v2'];
const journey = (page:Page)=>page.getByTestId('guest-day-journey');
const step = (page:Page,id:string)=>page.getByTestId(`journey-step-${id}`);
const mode = (page:Page,id:'standard'|'express')=>page.getByTestId(`journey-mode-${id}`);
const check = (page:Page)=>page.getByTestId('visual-check-in-dialog');
const observation = (page:Page)=>page.getByTestId('journey-observation-dialog');
const next = (page:Page)=>page.getByTestId('guest-journey-continue');
const snap = (page:Page)=>page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),keys);
async function clock(page:Page,hour:number){
  await page.clock.setSystemTime(now(hour));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
}
async function setLanguage(page:Page,lang:'ar'|'en'){
  await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:lang==='ar'?'العربية':'English',exact:true}).click();
}
async function open(page:Page,lang:'ar'|'en',hour=9){
  await page.clock.install({time:now(hour)});await page.goto('/');await setLanguage(page,lang);
  await page.getByRole('button',{name:lang==='ar'?/سجّل أول وجبة/:/Log your first meal/}).click();
  await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');
  await expect(journey(page)).toBeVisible();
}
async function expectMode(page:Page,id:'standard'|'express'){
  await expect(journey(page)).toHaveAttribute('data-journey-mode',id);
  await expect(mode(page,id)).toHaveAttribute('aria-pressed','true');
  await expect(mode(page,id==='express'?'standard':'express')).toHaveAttribute('aria-pressed','false');
  const actual = await page.getByTestId('journey-phase-grid').locator('[data-testid^="journey-step-"]:not([data-testid="journey-step-label"])').evaluateAll(elements=>elements.map(e=>e.getAttribute('data-testid')?.slice('journey-step-'.length)));
  expect(actual).toEqual(id==='express'?['sleep','afternoon','day-end']:['sleep','breakfast','morning-focus','lunch','afternoon','homecoming','dinner','evening-routine','day-end']);
  await expect(page.getByTestId('journey-extra-energy').locator('button')).toHaveCount(2);
}
for (const lang of ['en','ar'] as const) {
  const c=lang==='en'?{wake:'As usual',save:'Save answers',today:'Today',dish:'Shakshuka',saveMeal:'Save meal',start:'Start:',cont:'Continue:'}:{wake:'عادي',save:'احفظ الإجابات',today:'اليوم',dish:'شكشوكة',saveMeal:'احفظ الوجبة',start:'ابدأ:',cont:'تابع:'};
  test(`Express ${lang}: exact three moments, optional scoped actions, modes preserve evidence and navigate without writes`,async({page})=>{
    await open(page,lang);
    await expectMode(page,'standard');
    const before = await snap(page);
    await page.evaluate(()=>{
      const oldSet=Storage.prototype.setItem,oldRemove=Storage.prototype.removeItem;
      const writes:string[]=[];Object.defineProperty(window,'__expressWrites',{value:writes});
      Storage.prototype.setItem=function(k,v){if(k==='nimmapp_moments_v2'||k==='nimmapp_checkins_v2')writes.push('set:'+k);return oldSet.call(this,k,v);};
      Storage.prototype.removeItem=function(k){if(k==='nimmapp_moments_v2'||k==='nimmapp_checkins_v2')writes.push('remove:'+k);return oldRemove.call(this,k);};
    });
    const writes=()=>page.evaluate(()=>(window as unknown as {__expressWrites:string[]}).__expressWrites.slice());
    await mode(page,'express').focus();await page.keyboard.press('Enter');await expectMode(page,'express');
    await expect(next(page)).toContainText(c.start);
    await next(page).click();await expect(check(page)).toBeVisible();
    await expect(check(page).getByTestId('visual-sleep-check-in')).toBeVisible();
    await expect(check(page).getByTestId('visual-energy-check-in')).toHaveCount(0);
    await expect(check(page).getByTestId('visual-meal-check-in')).toHaveCount(0);
    await page.keyboard.press('Escape');await expect(next(page)).toBeFocused();
    expect(await snap(page)).toEqual(before);expect(await writes()).toEqual([]);
    await mode(page,'standard').click();await expectMode(page,'standard');
    await page.getByTestId('journey-select-morning-focus').click();await observation(page).getByTestId('journey-answer-focused').click();await observation(page).getByTestId('journey-answer-save').click();
    await expect(observation(page)).toHaveCount(0);await expect(step(page,'morning-focus')).toHaveAttribute('data-state','recorded');
    // Real meal capture remains accessible outside the compact journey.
    await mode(page,'express').click();await page.getByTestId('guest-meal-breakfast').click();
    const editor=page.getByTestId('visual-meal-dialog');await editor.getByRole('button',{name:c.dish,exact:true}).click();await editor.getByRole('button',{name:c.saveMeal,exact:true}).click();
    await expect(editor).toHaveCount(0);await expect(page.getByTestId('guest-meal-breakfast')).toHaveAttribute('data-recorded','true');
    await expect(next(page)).toContainText(c.start); // hidden facts cannot start Express
    await next(page).click();
    await check(page).getByRole('button',{name:c.wake,exact:true}).click();await check(page).getByRole('button',{name:c.save,exact:true}).click();
    await expect(step(page,'sleep')).toHaveAttribute('data-state','partial');
    await expect(next(page)).toContainText(c.cont);
    const partial=await snap(page), partialWrites=await writes();
    await page.getByTestId('guest-journey-skip').click();await expect(page.getByTestId('guest-review-picker')).toBeVisible();
    await page.getByRole('button',{name:c.today,exact:true}).filter({visible:true}).click();await expectMode(page,'express');
    const other=lang==='en'?'ar':'en';await setLanguage(page,other);await expectMode(page,'express');await setLanguage(page,lang);await expectMode(page,'express');
    expect(await snap(page)).toEqual(partial);expect(await writes()).toEqual(partialWrites);
    await clock(page,12);await expect(journey(page)).toHaveAttribute('data-journey-next','afternoon');await next(page).click();
    await expect(observation(page)).toBeVisible();await observation(page).getByTestId('journey-answer-pause').click();await observation(page).getByTestId('journey-answer-save').click();await expect(step(page,'afternoon')).toHaveAttribute('data-state','recorded');
    await clock(page,20);await expect(journey(page)).toHaveAttribute('data-journey-next','day-end');await next(page).click();
    await observation(page).getByTestId('journey-answer-satisfied').click();await observation(page).getByTestId('journey-answer-save').click();await expect(step(page,'day-end')).toHaveAttribute('data-state','recorded');
    const recorded=await snap(page), recordedWrites=await writes();
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});
      expect(await journey(page).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
      expect((await mode(page,'express').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await mode(page,'standard').click();await expectMode(page,'standard');
    await expect(step(page,'morning-focus')).toHaveAttribute('data-state','recorded');
    await expect(step(page,'breakfast')).toHaveAttribute('data-state','recorded');
    await mode(page,'express').click();await expectMode(page,'express');
    expect(await snap(page)).toEqual(recorded);expect(await writes()).toEqual(recordedWrites);
    await page.reload();await expectMode(page,'standard');expect(await snap(page)).toEqual(recorded);
    await mode(page,'express').click();await expect(step(page,'day-end')).toHaveAttribute('data-state','recorded');
  });
}
test('Express stale phase/date actions never redirect and expired answer cannot save',async({page})=>{
  await open(page,'en',10);await mode(page,'express').click();await expect(journey(page)).toHaveAttribute('data-journey-next','sleep');
  const before=await snap(page);
  await page.clock.setSystemTime(now(11)); // deliberately no focus tick before stale click
  await next(page).click();await expect(check(page)).toHaveCount(0);await expect(observation(page)).toHaveCount(0);
  await expect(journey(page)).toHaveAttribute('data-journey-next','afternoon');
  await next(page).click();await observation(page).getByTestId('journey-answer-pause').click();
  await page.clock.setSystemTime(now(18));await observation(page).getByTestId('journey-answer-save').click();
  await expect(observation(page).getByRole('alert')).toBeVisible();expect(await snap(page)).toEqual(before);
  await page.keyboard.press('Escape');await clock(page,23);await expect(journey(page)).toHaveAttribute('data-journey-next','day-end');
  await page.clock.setSystemTime(new Date('2026-01-10T00:00:00Z'));await next(page).click();
  await expect(observation(page)).toHaveCount(0);await expect(journey(page)).toHaveAttribute('data-journey-date','2026-01-10');
  expect(await snap(page)).toEqual(before);
});

test('Express is scoped to the mounted guest, never transferred through a new account/guest generation',async({page,context,baseURL})=>{
  const uploads: unknown[][]=[];
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url===baseURL+'/api/coach-chat'){
      const body=route.request().postDataJSON();
      const raw=JSON.parse(body.query.split('User introduction: ')[1]);
      return route.fulfill({status:200,json:{reply:JSON.stringify({
        summary:raw,priorities:[],preferences:[],rawIntro:raw,
        firstPlan:{title:raw,rationale:raw,focusAreas:[],firstStep:raw,phase:'midday'},
      })}});
    }
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:{access_token:'synthetic-express',refresh_token:'synthetic-refresh',expires_at:4102444800,user:{id:'express-qa-local',email:'synthetic@example.invalid'}}});
    if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});
    if(url.includes('/rest/v1/cary_memory')){
      if(route.request().method()==='POST'){uploads.push(route.request().postDataJSON().check_ins);return route.fulfill({status:201,body:''});}
      return route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    }
    return route.abort();
  });
  await open(page,'en',20);
  await mode(page,'express').click();await expectMode(page,'express');
  await next(page).click();await observation(page).getByTestId('journey-answer-okay').click();await observation(page).getByTestId('journey-answer-save').click();
  await expect(step(page,'day-end')).toHaveAttribute('data-state','recorded');
  const scopeKey='nimmapp_journal_scope_v1';
  const original=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).generation,scopeKey);
  // Seed the returning profile for this guest only. A later account must
  // not inherit this fixture, just as its journal must remain separate.
  await page.evaluate(()=>{
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify({
      summary:'Returning Playwright user',priorities:[],preferences:[],rawIntro:'Returning Playwright user',
      firstPlan:{title:'Your first step',rationale:'Returning Playwright user',focusAreas:[],firstStep:'Notice what stands out in your everyday rhythm.',phase:'midday'},confirmedAt:1,
    }));
  });
  await page.getByRole('button',{name:'Open account'}).click();await page.getByRole('button',{name:/^Sign in/}).click();
  await page.getByLabel('Email address').fill('synthetic@example.invalid');await page.getByLabel('Password').fill('synthetic-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect.poll(()=>uploads.length).toBeGreaterThan(0);
  await expect(journey(page)).toHaveCount(0);expect(uploads.flat()).toEqual([]);
  // The marker above belongs only to the original guest. A new authenticated
  // account must complete its own real onboarding before account controls work.
  await expect.poll(()=>page.evaluate(()=>{
    const scope=JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'null');
    const auth=JSON.parse(localStorage.getItem('cary_auth_session_v1')||'null');
    return {mode:localStorage.getItem('cary_access_mode_v1'),scopeMode:scope?.mode,accountId:scope?.accountId,sessionId:auth?.user?.id};
  })).toEqual({mode:'account',scopeMode:'account',accountId:'express-qa-local',sessionId:'express-qa-local'});
  const accountProfile='Distinct synthetic Express account profile';
  await expect(page.getByTestId('voice-first-entry-overlay')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('rhythm_intro_profile_v2:account:express-qa-local'))).toBeNull();
  await page.getByTestId('voice-first-entry-form').click();
  await page.getByTestId('onboarding-goal').fill(accountProfile);
  await page.getByTestId('onboarding-form-save').click();
  await expect(page.getByTestId('voice-first-entry-overlay')).toBeHidden();
  // At this test's fixed 20:00 clock, Today shows the full-day recap rather
  // than the midday plan card. Check the actual confirmed owned profile bytes.
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('rhythm_intro_profile_v2:account:express-qa-local'))).toContain(accountProfile);
  await expect(page.getByRole('button',{name:'Open account'})).toContainText('synthetic@example.invalid');
  await page.getByRole('button',{name:'Open account'}).click();await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await page.getByRole('button',{name:/Log your first meal/}).click();await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');
  await expectMode(page,'standard');
  const newScope=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),scopeKey);
  expect(newScope.generation).not.toBe(original);expect(newScope.mode).toBe('guest');expect(newScope.accountId).toBeNull();
  await expect(step(page,'day-end')).toHaveAttribute('data-state','not-recorded');expect(uploads.flat()).toEqual([]);
});
