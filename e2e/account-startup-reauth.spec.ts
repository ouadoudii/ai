import {test,expect} from '@playwright/test';
test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const S='nimmapp_journal_scope_v1', M='cary_access_mode_v1', A='cary_auth_session_v1', J='nimmapp_moments_v2', C='nimmapp_checkins_v2', B='nimmapp_cloud_sync_baseline_v2';
const owner='synthetic-recovery-a', P='rhythm_intro_profile_v2:account:'+owner;
const session={user:{id:owner,email:'synthetic@example.invalid'},access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800};
const raw='[ { "id":"synthetic-recovery-meal", "title":"SYNTHETIC_OWNED_MEAL", "date":"2026-01-09","time":"08:00","category":"breakfast","createdAt":1767945600000,"label":"Meal","location":"","imageUrl":"","tags":[] } ]';
const profile=JSON.stringify({summary:'Synthetic confirmed profile',priorities:[],preferences:[],rawIntro:'Synthetic only',confirmedAt:1,firstPlan:{title:'Synthetic plan',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}});
const keys=[M,A,J,C,B,P,'nimmapp_moments_v1'];
const faults=[{label:'missing',value:null},{label:'malformed',value:'{broken'},{label:'null',value:'null'},{label:'ownerless',value:'{"user":{}}'},{label:'incomplete',value:'{"user":{"id":"synthetic-recovery-a"}}'},{label:'already locked malformed',value:'{broken',locked:true}] as const;
for(const language of ['ar','en'] as const){
 const ar=language==='ar';
 const welcome=ar?'مرحباً بعودتك':'Welcome back';
 const signin=ar?'تسجيل الدخول':'Sign in';
 const ownership=ar?'سجّل الدخول إلى الحساب نفسه':'Sign in to the same account';
 for(const fault of faults){
  test(`${language} owned ${fault.label} credential: reload locks without auth or data changes`,async({page,context,baseURL})=>{
   const origin=new URL(baseURL!).origin, remote:string[]=[];
   await context.route(url=>url.origin!==origin,route=>{remote.push(route.request().url());return route.abort()});
   await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,profile,language,fault})=>{
    if(localStorage.getItem(S)!==null)return;
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked' in fault?'locked-account':'account',accountId:owner}));
    localStorage.setItem(M,'account');if(fault.value!==null)localStorage.setItem(A,fault.value);
    localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,'{"moments":[],"checkIns":[]}');localStorage.setItem(P,profile);
    localStorage.setItem('nimmapp_moments_v1','opaque legacy');localStorage.setItem('rhythm_ui_language_v2',language);
   },{S,M,A,J,C,B,P,owner,raw,profile,language,fault});
   await page.goto('/');
   await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
   await expect(page.getByText(ownership,{exact:false})).toBeVisible();
   await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);
   await expect(page.getByTestId('account-day-hub')).toHaveCount(0);
   await expect(page.getByText('SYNTHETIC_OWNED_MEAL')).toHaveCount(0);
   const getBytes=()=>page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),keys);
   const before=await getBytes();
   expect(before).toEqual(['account',fault.value,raw,'[]','{"moments":[],"checkIns":[]}',profile,'opaque legacy']);
   const lockedRaw=await page.evaluate(S=>localStorage.getItem(S),S);
   expect(JSON.parse(lockedRaw!)).toMatchObject({mode:'locked-account',accountId:owner});
   if('locked' in fault)expect(JSON.parse(lockedRaw!).generation).toBe('synthetic-g1');else expect(JSON.parse(lockedRaw!).generation).not.toBe('synthetic-g1');
   await page.reload();await expect(page.getByRole('heading',{name:welcome})).toBeVisible();expect(await getBytes()).toEqual(before);
   expect(await page.evaluate(S=>localStorage.getItem(S),S)).toBe(lockedRaw);
   expect(remote.filter(url=>url.includes('/auth/v1/')||url.includes('/rest/v1/cary_memory'))).toEqual([]);
  });
 }
 test(`${language} offline PWA recovery and explicit same-owner auth, wrong owner and stale proof denied`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;const authBodies:string[]=[];let cloud=0;let authOwner='synthetic-recovery-b';let release:(()=>void)|undefined;let delay=false;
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
  await context.addInitScript(({S,M,A,J,C,P,owner,session,raw,profile,language})=>{
   if(localStorage.getItem(S)!==null)return;
   localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'account',accountId:owner}));
   localStorage.setItem(M,'account');localStorage.setItem(A,JSON.stringify(session));localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(P,profile);
   localStorage.setItem('rhythm_ui_language_v2',language);localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
   sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{S,M,A,J,C,P,owner,session,raw,profile,language});
  await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');
  await expect(page.getByTestId('account-day-hub')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL)).toBe(origin+'/rhythm-offline.js');
  await page.evaluate(A=>localStorage.removeItem(A),A);
  const bytes=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keys);
  const before=await bytes();const cloudBefore=cloud;
  await context.setOffline(true);const response=await page.reload();expect(response?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading',{name:welcome})).toBeVisible();expect(await bytes()).toEqual(before);
  expect(authBodies).toEqual([]);expect(cloud).toBe(cloudBefore);
  await context.setOffline(false);
  await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
  await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass');
  await page.getByRole('button',{name:signin,exact:true}).click();
  await expect(page.locator('#account-form-feedback')).toBeVisible();
  expect(await bytes()).toEqual(before);expect(cloud).toBe(cloudBefore);
  authOwner=owner;delay=true;
  await page.getByRole('button',{name:signin,exact:true}).click();
  await expect.poll(()=>authBodies.length).toBe(2);
  await page.evaluate(B=>localStorage.setItem(B,'{"moments":[],"checkIns":[]}'),B);
  const changed=await bytes();await expect.poll(()=>Boolean(release)).toBe(true);release!();
  await expect(page.locator('#account-form-feedback')).toBeVisible();expect(await bytes()).toEqual(changed);expect(cloud).toBe(cloudBefore);
  delay=false;await page.getByRole('button',{name:signin,exact:true}).click();
  await expect(page.getByTestId('account-day-hub')).toBeVisible();
  const after=await bytes();expect(after.slice(2)).toEqual(changed.slice(2));
  expect(authBodies.map(body=>JSON.parse(body))).toEqual(Array(3).fill({email:'synthetic@example.invalid',password:'synthetic-pass'}));
 });
 test(`${language} terminal unmount cancels pending same-owner login without publishing credentials`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let release:(()=>void)|undefined;let auth=0,cloud=0;
  await context.route(url=>url.origin!==origin,async route=>{
   const url=route.request().url();
   if(url.includes('/auth/v1/token')){
    auth++;await new Promise<void>(resolve=>{release=resolve});
    return route.fulfill({status:200,json:session});
   }
   if(url.includes('/rest/v1/cary_memory'))cloud++;
   return route.abort();
  });
  await context.addInitScript(({S,M,A,J,C,B,P,owner,raw,profile,language})=>{
   if(localStorage.getItem(S)!==null)return;
   localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));
   localStorage.setItem(M,'account');localStorage.setItem(A,'{broken');localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem(B,'{"moments":[],"checkIns":[]}');localStorage.setItem(P,profile);
   localStorage.setItem('rhythm_ui_language_v2',language);
   // Observe actual auth JSON consumption, then a later task after its
   // promise continuations, rather than assuming a network response is enough.
   const json=Response.prototype.json;
   Response.prototype.json=async function(){
    const result=await json.call(this);
    if(this.url.includes('/auth/v1/token'))setTimeout(()=>{document.documentElement.dataset.syntheticAuthConsumed='true'},0);
    return result;
   };
  },{S,M,A,J,C,B,P,owner,raw,profile,language});
  await page.goto('/');await expect(page.getByRole('heading',{name:welcome})).toBeVisible();
  const bytes=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[S,...keys]);
  const before=await bytes();
  await page.getByLabel(ar?'البريد الإلكتروني':'Email address').fill('synthetic@example.invalid');
  await page.getByLabel(ar?'كلمة المرور':'Password').fill('synthetic-pass');
  await page.getByRole('button',{name:signin,exact:true}).click();
  await expect.poll(()=>Boolean(release)).toBe(true);
  await page.evaluate(()=>window.dispatchEvent(new ErrorEvent('error',{error:new Error('synthetic terminal error')})));
  await expect(page.locator('#rhythm-fatal')).toBeVisible();
  await expect(page.locator('#root')).toHaveAttribute('aria-hidden','true');
  await expect(page.locator('#root')).toBeEmpty();
  release!();
  await expect(page.locator('html')).toHaveAttribute('data-synthetic-auth-consumed','true');
  await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  expect(await bytes()).toEqual(before);
  expect(auth).toBe(1);expect(cloud).toBe(0);
  await expect(page.getByTestId('account-day-hub')).toHaveCount(0);
 });
 test(`${language} conflicting owner, bad mode, corrupt journal, and denied read remain terminal`,async({page,context,baseURL})=>{
  const origin=new URL(baseURL!).origin;let remote=0;
  await context.route(url=>url.origin!==origin,route=>{if(/\/auth\/v1\/|\/rest\/v1\/cary_memory/.test(route.request().url()))remote++;return route.abort()});
  await context.addInitScript(({S,M,A,J,C,owner,raw,language})=>{
   if(localStorage.getItem(S)===null){
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));
    localStorage.setItem(M,'account');localStorage.setItem(A,'{"user":{"id":"foreign"}}');localStorage.setItem(J,raw);localStorage.setItem(C,'[]');localStorage.setItem('rhythm_ui_language_v2',language);
   }
   if(sessionStorage.getItem('deny-session')==='true'){
    const original=Storage.prototype.getItem;Storage.prototype.getItem=function(key){if(key===A)throw Error('synthetic denied read');return original.call(this,key)};
   }
  },{S,M,A,J,C,owner,raw,language});
  await page.goto('/');
  const terminal=page.locator('#rhythm-startup-recovery');await expect(terminal).toBeVisible();
  for(const fault of ['mode','journal','denied']){
   await page.evaluate(({S,M,A,J,C,owner,raw,fault})=>{
    localStorage.setItem(S,JSON.stringify({generation:'synthetic-g1',mode:'locked-account',accountId:owner}));
    localStorage.setItem(M,fault==='mode'?'guest':'account');localStorage.setItem(A,'{broken');localStorage.setItem(J,fault==='journal'?'[null]':raw);localStorage.setItem(C,'[]');
    if(fault==='denied')sessionStorage.setItem('deny-session','true');
   },{S,M,A,J,C,owner,raw,fault});
   await page.reload();await expect(terminal).toBeVisible();await expect(page.getByRole('heading',{name:welcome})).toHaveCount(0);
   expect(await page.evaluate(S=>JSON.parse(localStorage.getItem(S)!).generation,S)).toBe('synthetic-g1');
  }
  expect(remote).toBe(0);
 });
}
