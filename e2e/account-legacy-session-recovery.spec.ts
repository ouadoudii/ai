import {test,expect} from '@playwright/test';
test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const S='nimmapp_journal_scope_v1', M='cary_access_mode_v1', A='cary_auth_session_v1', J='nimmapp_moments_v2', C='nimmapp_checkins_v2', B='nimmapp_cloud_sync_baseline_v2';
const owner='synthetic-recovery-a', P='rhythm_intro_profile_v2:account:'+owner;
const session={user:{id:owner,email:'synthetic@example.invalid'},access_token:'fresh-access',refresh_token:'fresh-refresh',expires_at:4102444800};
const freshRaw=JSON.stringify({access_token:session.access_token,refresh_token:session.refresh_token,expires_at:session.expires_at,user:session.user});
const staleRaw='{ "user":{"id":"synthetic-recovery-a"}, "access_token":"stale-access", "refresh_token":"stale-refresh", "expires_at":1 }';
const raw='[ { "id":"synthetic-recovery-meal", "title":"SYNTHETIC_OWNED_MEAL", "date":"2026-01-09","time":"08:00","category":"breakfast","createdAt":1767945600000,"label":"Meal","location":"","imageUrl":"","tags":[] } ]';
const baseline='{"moments":[],"checkIns":[]}';
const profile=JSON.stringify({summary:'Synthetic confirmed profile',priorities:[],preferences:[],rawIntro:'Synthetic only',confirmedAt:1,firstPlan:{title:'Synthetic plan',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}});
const dataKeys=[J,C,B,P,'nimmapp_moments_v1','nimmapp_unclaimed_journal_quarantine_v1'],keys=[S,M,A,...dataKeys];
for(const language of ['ar','en'] as const){
 const ar=language==='ar',welcome=ar?'مرحباً بعودتك':'Welcome back',signin=ar?'تسجيل الدخول':'Sign in';
 for(const initialMode of ['account','locked-account']){
  test(`${language} partial legacy logout, ${initialMode}: retained token locked and explicit same-owner auth only`,async({page,context,baseURL})=>{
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
   await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language,initialMode,staleRaw})=>{
    if(localStorage.getItem(S)!==null)return;
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:initialMode,accountId:owner}));
    localStorage.removeItem(M);localStorage.setItem(A,staleRaw);
    localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);
    localStorage.setItem('nimmapp_moments_v1','opaque legacy');localStorage.setItem('rhythm_ui_language_v2',language);
    localStorage.setItem('nimmapp_unclaimed_journal_quarantine_v1','[]');localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
   },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language,initialMode,staleRaw});
   await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');
   await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
   await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);await expect(page.getByTestId('account-day-hub')).toHaveCount(0);
   const getBytes=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
   const before=await getBytes();
   expect(JSON.parse(before[0]!)).toMatchObject({mode:'locked-account',accountId:owner});
   expect(JSON.parse(before[0]!).generation==='synthetic-g1').toBe(initialMode==='locked-account');
   expect(before.slice(1)).toEqual([null,staleRaw,raw,'[]',baseline,profile,'opaque legacy','[]']);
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
   expect(JSON.parse(after[2]!)).toEqual(session);expect(after.slice(3)).toEqual(changed.slice(3));
   expect(authBodies.map(body=>JSON.parse(body))).toEqual(Array(3).fill({email:'synthetic@example.invalid',password:'synthetic-pass'}));
  });
 }
 test(`${language} terminal unmount while retained-session reauth pending preserves all raw bytes`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let release:(()=>void)|undefined;let cloud=0;
  await context.route(url=>url.origin!==origin,async route=>{
   const url=route.request().url();
   if(url.includes('/auth/v1/token')){await new Promise<void>(resolve=>{release=resolve});return route.fulfill({status:200,json:session})}
   if(url.includes('/rest/v1/cary_memory'))cloud++;return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language,staleRaw})=>{
   if(localStorage.getItem(S)!==null)return;
   localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));localStorage.removeItem(M);localStorage.setItem(A,staleRaw);
   localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);localStorage.setItem('rhythm_ui_language_v2',language);
   const json=Response.prototype.json;
   Response.prototype.json=async function(){const result=await json.call(this);if(this.url.includes('/auth/v1/token'))setTimeout(()=>{document.documentElement.dataset.syntheticAuthConsumed='true'},0);return result};
  },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language,staleRaw});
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
 test(`${language} mode commit then throw survives reload but retry detects changed raw journal`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;const authBodies:string[]=[];let cloud=0;
  await context.route(url=>url.origin!==origin,route=>{
   const url=route.request().url();if(url.includes('/auth/v1/token')){authBodies.push(route.request().postData()??'');return route.fulfill({status:200,json:session})}
   if(url.includes('/rest/v1/cary_memory'))cloud++;return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language,staleRaw})=>{
   if(localStorage.getItem(S)===null){
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));localStorage.removeItem(M);localStorage.setItem(A,staleRaw);
    localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);localStorage.setItem('rhythm_ui_language_v2',language);
    localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
   }
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    const fault=this===localStorage?sessionStorage.getItem('fault-key'):null;
    if(fault==='mode-after'&&key===M){original.call(this,key,value);throw new Error('synthetic reported after write')}
    if(fault==='session-drift'&&key===A){original.call(this,key,value);original.call(this,J,'[]');return}
    return original.call(this,key,value);
   };
  },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language,staleRaw});
  await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
  const state=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
  const initial=await state();
  const fill=async()=>{await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass')};
  await fill();await page.evaluate(()=>sessionStorage.setItem('fault-key','mode-after'));
  await page.getByRole('button',{name:signin,exact:true}).click();await expect(page.locator('#account-form-feedback')).toBeVisible();
  const partial=await state();expect(partial).toEqual([initial[0],'account',staleRaw,...initial.slice(3)]);expect(cloud).toBe(0);
  await page.reload();await expect(page.getByRole('heading',{name:welcome})).toBeVisible();expect(await state()).toEqual(partial);expect(authBodies).toHaveLength(1);
  await fill();await page.evaluate(()=>sessionStorage.setItem('fault-key','session-drift'));
  await page.getByRole('button',{name:signin,exact:true}).click();await expect(page.locator('#account-form-feedback')).toBeVisible();
  expect(await state()).toEqual([initial[0],'account',freshRaw,'[]',...initial.slice(4)]);
  await expect(page.getByTestId('account-day-hub')).toHaveCount(0);expect(cloud).toBe(0);
  expect(authBodies.map(body=>JSON.parse(body))).toEqual(Array(2).fill({email:'synthetic@example.invalid',password:'synthetic-pass'}));
 });
 test(`${language} retained session survives every staged no-op and reload until fresh same-owner retry`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;const authBodies:string[]=[];let cloud=0;
  await context.route(url=>url.origin!==origin,route=>{
   const url=route.request().url();if(url.includes('/auth/v1/token')){authBodies.push(route.request().postData()??'');return route.fulfill({status:200,json:session})}
   if(url.includes('/rest/v1/cary_memory'))cloud++;return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,baseline,profile,language,staleRaw})=>{
   if(localStorage.getItem(S)===null){
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));localStorage.removeItem(M);localStorage.setItem(A,staleRaw);
    localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,baseline);localStorage.setItem(P,profile);
    localStorage.setItem('rhythm_ui_language_v2',language);localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
   }
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(this===localStorage&&sessionStorage.getItem('fault-key')===key)return;return original.call(this,key,value)};
  },{S,M,A,J,C,B,P,owner,raw,baseline,profile,language,staleRaw});
  await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
  const state=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
  const initial=await state();
  const submit=async()=>{
   await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
   await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass');
   await page.getByRole('button',{name:signin,exact:true}).click();
  };
  for(const key of [M,A,S]){
   await page.evaluate(({key,M,A,staleRaw})=>{sessionStorage.removeItem('fault-key');localStorage.removeItem(M);localStorage.setItem(A,staleRaw);sessionStorage.setItem('fault-key',key)},{key,M,A,staleRaw});
   await submit();await expect(page.locator('#account-form-feedback')).toBeVisible();
   const partial=await state();expect(partial).toEqual([initial[0],key===M?null:'account',key===S?freshRaw:staleRaw,...initial.slice(3)]);
   await expect(page.getByTestId('account-day-hub')).toHaveCount(0);expect(cloud).toBe(0);
   const attempts=authBodies.length;await page.reload();await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
   expect(await state()).toEqual(partial);expect(authBodies).toHaveLength(attempts);expect(cloud).toBe(0);
  }
  await page.evaluate(()=>sessionStorage.removeItem('fault-key'));
  await submit();await expect(page.getByTestId('account-day-hub')).toBeVisible();
  const final=await state();expect(JSON.parse(final[0]!)).toMatchObject({mode:'account',accountId:owner});expect(final.slice(1)).toEqual(['account',freshRaw,...initial.slice(3)]);
  expect(authBodies.map(body=>JSON.parse(body))).toEqual(Array(4).fill({email:'synthetic@example.invalid',password:'synthetic-pass'}));
 });
}
