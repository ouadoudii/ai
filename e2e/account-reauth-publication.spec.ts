import {test,expect} from '@playwright/test';
test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const S='nimmapp_journal_scope_v1', M='cary_access_mode_v1', A='cary_auth_session_v1', J='nimmapp_moments_v2', C='nimmapp_checkins_v2', B='nimmapp_cloud_sync_baseline_v2';
const owner='synthetic-retry-a',P='rhythm_intro_profile_v2:account:'+owner;
const session={user:{id:owner,email:'synthetic@example.invalid'},access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800};
const raw='[ {"id":"synthetic-original","title":"SYNTHETIC_OWNED_MEAL","date":"2026-01-09","time":"08:00","category":"breakfast","createdAt":1767945600000,"label":"Meal","location":"","imageUrl":"","tags":[]} ]';
const changed=raw.replace('synthetic-original','synthetic-unexpected').replace('SYNTHETIC_OWNED_MEAL','SYNTHETIC_CHANGED_MEAL');
const profile=JSON.stringify({summary:'Synthetic confirmed profile',priorities:[],preferences:[],rawIntro:'Synthetic only',confirmedAt:1,firstPlan:{title:'Synthetic plan',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}});
for(const language of ['ar','en']){
 const ar=language==='ar';
 test(`${language} actual retry after mode committed-then-threw must not activate changed V2 at session write`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let auth=0,cloud=0;
  await context.route(url=>url.origin!==origin,route=>{
   const url=route.request().url();if(url.includes('/auth/v1/token')){auth++;return route.fulfill({status:200,json:session})}
   if(url.includes('/rest/v1/cary_memory'))cloud++;return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,changed,profile,language})=>{
   if(localStorage.getItem(S)===null){
   localStorage.setItem(S,JSON.stringify({generation:'synthetic-locked-g1',mode:'locked-account',accountId:owner}));
   localStorage.removeItem(M);localStorage.removeItem(A);localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,'{"moments":[],"checkIns":[]}');localStorage.setItem(P,profile);
   localStorage.setItem('rhythm_ui_language_v2',language);localStorage.setItem('rhythm_voice_entry_seen_v1','true');localStorage.setItem('cary_onboarding_v2_complete','true');
   sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
   }
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    const result=original.call(this,key,value);
    if(this===localStorage&&sessionStorage.getItem('fault')==='mode-commit-throw'&&key===M){sessionStorage.removeItem('fault');throw Error('synthetic mode committed then threw')}
    if(this===localStorage&&sessionStorage.getItem('fault')==='mutate-at-session'&&key===A){sessionStorage.removeItem('fault');original.call(this,J,changed)}
    return result;
   };
  },{S,M,A,J,C,B,P,owner,raw,changed,profile,language});
  await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');
  await expect(page.getByRole('heading',{name:ar?'مرحباً بعودتك':'Welcome back'})).toBeVisible();
  await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
  await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-password');
  await page.evaluate(()=>sessionStorage.setItem('fault','mode-commit-throw'));
  await page.getByRole('button',{name:ar?'تسجيل الدخول':'Sign in',exact:true}).click();
  await expect(page.locator('#account-form-feedback')).toBeVisible();
  expect(await page.evaluate(([S,M,A,J])=>[JSON.parse(localStorage.getItem(S)!).mode,localStorage.getItem(M),localStorage.getItem(A),localStorage.getItem(J)],[S,M,A,J])).toEqual(['locked-account','account',null,raw]);
  expect(cloud).toBe(0);
  await page.reload();await expect(page.getByRole('heading',{name:ar?'مرحباً بعودتك':'Welcome back'})).toBeVisible();
  expect(await page.evaluate(([S,M,A,J])=>[JSON.parse(localStorage.getItem(S)!).mode,localStorage.getItem(M),localStorage.getItem(A),localStorage.getItem(J)],[S,M,A,J])).toEqual(['locked-account','account',null,raw]);
  await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
  await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-password');
  await page.evaluate(()=>sessionStorage.setItem('fault','mutate-at-session'));
  await page.getByRole('button',{name:ar?'تسجيل الدخول':'Sign in',exact:true}).click();
  await expect.poll(()=>page.evaluate(k=>localStorage.getItem(k),J)).toBe(changed);
  await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  const result=await page.evaluate(([S,J])=>({scope:JSON.parse(localStorage.getItem(S)!),raw:localStorage.getItem(J)}),[S,J]);
  // The externally altered raw data must remain concealed, and the gate
  // cannot claim a verified publication after the preimage changed.
  expect(result.scope.mode).toBe('locked-account');
  expect(result.scope.generation).toBe('synthetic-locked-g1');
  expect(result.raw).toBe(changed);expect(cloud).toBe(0);expect(auth).toBe(2);
  await expect(page.locator('#account-form-feedback')).toBeVisible();
  await expect(page.getByTestId('account-day-hub')).toHaveCount(0);
 });
}
