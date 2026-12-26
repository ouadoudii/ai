import {test,expect} from '@playwright/test';
test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const S='nimmapp_journal_scope_v1', M='cary_access_mode_v1', A='cary_auth_session_v1', J='nimmapp_moments_v2', C='nimmapp_checkins_v2', B='nimmapp_cloud_sync_baseline_v2';
const owner='synthetic-recovery-a', P='rhythm_intro_profile_v2:account:'+owner;
const session={user:{id:owner,email:'synthetic@example.invalid'},access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800};
const raw='[ { "id":"synthetic-recovery-meal", "title":"SYNTHETIC_OWNED_MEAL", "date":"2026-01-09","time":"08:00","category":"breakfast","createdAt":1767945600000,"label":"Meal","location":"","imageUrl":"","tags":[] } ]';
const baseline='{"moments":[],"checkIns":[]}';
const profile=JSON.stringify({summary:'Synthetic confirmed profile',priorities:[],preferences:[],rawIntro:'Synthetic only',confirmedAt:1,firstPlan:{title:'Synthetic plan',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}});
const dataKeys=[J,C,B,P,'nimmapp_moments_v1'],keys=[S,M,A,...dataKeys];
for(const language of ['ar','en'] as const){
 const ar=language==='ar',welcome=ar?'مرحباً بعودتك':'Welcome back',signin=ar?'تسجيل الدخول':'Sign in';
 for(const initialMode of ['account','locked-account']){
  test(`${language} legacy lost both identity keys, ${initialMode}: same-owner recovery only`,async({page,context,baseURL})=>{
   const origin=new URL(baseURL!).origin;const authBodies:string[]=[];let authOwner='synthetic-foreign',cloud=0,delay=false;let release:(()=>void)|undefined;
   await context.route(url=>url.origin!==origin,async route=>{
    const url=route.request().url();
    if(url.includes('/auth/v1/token')){
     authBodies.push(route.request().postData()??'');
     if(delay)await new Promise<void>(resolve=>{release=resolve});
     return route.fulfill({status:200,json:{...session,user:{...session.user,id:authOwner}}});
    }
    if(url.includes('/rest/v1/cary_memory')){cloud++;return route.abort();}
    return route.abort();
   });
   await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language,initialMode})=>{
    if(localStorage.getItem(S)!==null)return;
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:initialMode,accountId:owner}));
    localStorage.removeItem(M);localStorage.removeItem(A);
    localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);
    localStorage.setItem('nimmapp_moments_v1','opaque legacy');localStorage.setItem('rhythm_ui_language_v2',language);
    localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
   },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language,initialMode});
   await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');
   await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
   await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);await expect(page.getByTestId('account-day-hub')).toHaveCount(0);
   const getBytes=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
   const before=await getBytes();
   expect(JSON.parse(before[0]!)).toMatchObject({mode:'locked-account',accountId:owner});
   expect(JSON.parse(before[0]!).generation==='synthetic-g1').toBe(initialMode==='locked-account');
   expect(before.slice(1)).toEqual([null,null,raw,'[]',baseline,profile,'opaque legacy']);
   await page.reload();await expect(page.getByRole('heading',{name:welcome})).toBeVisible();expect(await getBytes()).toEqual(before);
   expect(authBodies).toEqual([]);expect(cloud).toBe(0);
   await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
   await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass');
   await page.getByRole('button',{name:signin,exact:true}).click();
   await expect(page.locator('#account-form-feedback')).toBeVisible();expect(await getBytes()).toEqual(before);expect(cloud).toBe(0);
   authOwner=owner;delay=true;
   await page.getByRole('button',{name:signin,exact:true}).click();await expect.poll(()=>Boolean(release)).toBe(true);
   await page.evaluate(B=>localStorage.setItem(B,'{ "moments":[],"checkIns":[] }'),B);
   const changed=await getBytes();release!();await expect(page.locator('#account-form-feedback')).toBeVisible();
   expect(await getBytes()).toEqual(changed);expect(cloud).toBe(0);
   delay=false;await page.getByRole('button',{name:signin,exact:true}).click();await expect(page.getByTestId('account-day-hub')).toBeVisible();
   const after=await getBytes();expect(JSON.parse(after[0]!)).toMatchObject({mode:'account',accountId:owner});expect(after[1]).toBe('account');
   expect(JSON.parse(after[2]!).user.id).toBe(owner);expect(after.slice(3)).toEqual(changed.slice(3));
   expect(authBodies.map(body=>JSON.parse(body))).toEqual(Array(3).fill({email:'synthetic@example.invalid',password:'synthetic-pass'}));
  });
 }
 test(`${language} missing mode with malformed or foreign credential, explicit mode conflicts and denied keys stay terminal`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let remote=0;
  await context.route(url=>url.origin!==origin,route=>{if(/\/auth\/v1\/|\/rest\/v1\/cary_memory/.test(route.request().url()))remote++;return route.abort()});
  await context.addInitScript(({S,M,A,J,C,B,owner,raw,baseline,language})=>{
   if(localStorage.getItem(S)===null){
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'account',accountId:owner}));
    localStorage.setItem(M,'guest');localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem('rhythm_ui_language_v2',language);
   }
   const deny=sessionStorage.getItem('deny-key');
   if(deny){const original=Storage.prototype.getItem;Storage.prototype.getItem=function(key){if(this===localStorage&&key===deny)throw Error('synthetic denied read');return original.call(this,key)}}
  },{S,M,A,J,C,B,owner,raw,baseline,language});
  await page.goto('/');const terminal=page.locator('#rhythm-startup-recovery');await expect(terminal).toBeVisible();
  for(const [mode,credential] of [[null,'null'],[null,'{broken'],[null,JSON.stringify({...session,refresh_token:''})],[null,JSON.stringify({...session,user:{id:'other'}})],['',null],['choice',null],['guest',null]]){
   await page.evaluate(({M,A,mode,credential})=>{if(mode===null)localStorage.removeItem(M);else localStorage.setItem(M,mode);if(credential===null)localStorage.removeItem(A);else localStorage.setItem(A,credential)},{M,A,mode,credential});
   const before=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
   await page.reload();await expect(terminal).toBeVisible();await expect(page.getByRole('heading',{name:welcome})).toHaveCount(0);
   expect(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys)).toEqual(before);
  }
  await page.evaluate(({M,A,J})=>{localStorage.removeItem(M);localStorage.removeItem(A);localStorage.setItem(J,'[null]')},{M,A,J});
  await page.reload();await expect(terminal).toBeVisible();
  await page.evaluate(({J,raw,M})=>{localStorage.setItem(J,raw);sessionStorage.setItem('deny-key',M)},{J,raw,M});
  await page.reload();await expect(terminal).toBeVisible();expect(remote).toBe(0);
  expect(await page.evaluate(S=>JSON.parse(localStorage.getItem(S)!).generation,S)).toBe('synthetic-g1');
 });
 test(`${language} terminal unmount while both-null reauth pending preserves all raw bytes`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let release:(()=>void)|undefined;let cloud=0;
  await context.route(url=>url.origin!==origin,async route=>{
   const url=route.request().url();
   if(url.includes('/auth/v1/token')){await new Promise<void>(resolve=>{release=resolve});return route.fulfill({status:200,json:session})}
   if(url.includes('/rest/v1/cary_memory'))cloud++;return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language})=>{
   if(localStorage.getItem(S)!==null)return;
   localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));localStorage.removeItem(M);localStorage.removeItem(A);
   localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);
   localStorage.setItem('rhythm_ui_language_v2',language);
   const json=Response.prototype.json;
   Response.prototype.json=async function(){const result=await json.call(this);if(this.url.includes('/auth/v1/token'))setTimeout(()=>{document.documentElement.dataset.syntheticAuthConsumed='true'},0);return result};
  },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language});
  await page.goto('/');await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
  const before=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
  await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
  await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass');
  await page.getByRole('button',{name:signin,exact:true}).click();await expect.poll(()=>Boolean(release)).toBe(true);
  await page.evaluate(()=>window.dispatchEvent(new ErrorEvent('error',{error:new Error('synthetic terminal error')})));
  await expect(page.locator('#rhythm-fatal')).toBeVisible();await expect(page.locator('#root')).toBeEmpty();
  release!();await expect(page.locator('html')).toHaveAttribute('data-synthetic-auth-consumed','true');
  await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  expect(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys)).toEqual(before);expect(cloud).toBe(0);
 });
 test(`${language} failed mode, session and final scope writes never expose journal and can retry safely`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let auth=0,cloud=0;
  await context.route(url=>url.origin!==origin,route=>{
   const url=route.request().url();if(url.includes('/auth/v1/token')){auth++;return route.fulfill({status:200,json:session})}
   if(url.includes('/rest/v1/cary_memory'))cloud++;return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language})=>{
   if(localStorage.getItem(S)===null){
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));localStorage.removeItem(M);localStorage.removeItem(A);
    localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);localStorage.setItem('rhythm_ui_language_v2',language);
    localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
   }
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(this===localStorage&&sessionStorage.getItem('fault-key')===key)return;return original.call(this,key,value)};
  },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language});
  await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
  const data=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),dataKeys);
  await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
  await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass');
  for(const key of [M,A,S]){
   await page.evaluate(({key,M,A})=>{localStorage.removeItem(M);localStorage.removeItem(A);sessionStorage.setItem('fault-key',key)},{key,M,A});
   await page.getByRole('button',{name:signin,exact:true}).click();await expect(page.locator('#account-form-feedback')).toBeVisible();
   const state=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[S,M,A]);
   expect(JSON.parse(state[0]!)).toEqual({generation:'synthetic-g1',mode:'locked-account',accountId:owner});
   expect(state[1]).toBe(key===M?null:'account');if(key===S)expect(JSON.parse(state[2]!)).toEqual(session);else expect(state[2]).toBeNull();
   expect(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),dataKeys)).toEqual(data);expect(cloud).toBe(0);
   await expect(page.getByTestId('account-day-hub')).toHaveCount(0);
  }
  await page.evaluate(()=>sessionStorage.removeItem('fault-key'));
  await page.getByRole('button',{name:signin,exact:true}).click();await expect(page.getByTestId('account-day-hub')).toBeVisible();
  expect(auth).toBe(4);expect(await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),dataKeys)).toEqual(data);
 });
}
