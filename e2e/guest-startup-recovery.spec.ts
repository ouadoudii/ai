import { expect, test, type BrowserContext, type Page } from './support/scopedTest';

const S = 'nimmapp_journal_scope_v1';
const P = 'nimmapp_guest_migration_activation_v1';
const M = 'cary_access_mode_v1';
const A = 'cary_auth_session_v1';
const J = 'nimmapp_moments_v2';
const C = 'nimmapp_checkins_v2';
const V1 = 'nimmapp_moments_v1';
const BASE = 'nimmapp_cloud_sync_baseline_v2';
const Q = 'nimmapp_unclaimed_journal_quarantine_v1';
const LANG = 'rhythm_ui_language_v2';
const keys = [S,P,M,A,J,C,V1,BASE,Q,'food_journey_moments_v1','nimmapp_checkins_v1','getyourcoach_checkins_v1','nimmapp_cloud_sync_baseline_v1','cary_storage_schema_v3'];
const scope = (mode: string, accountId: string|null = null) => JSON.stringify({ generation:'startup-recovery-synthetic', mode, accountId });
const meal = JSON.stringify([{id:'startup-synthetic-meal',title:'SYNTHETIC_PRIVATE_JOURNAL',date:'2026-01-09',time:'08:15',createdAt:Date.parse('2026-01-09T08:15:00Z'),category:'breakfast',imageUrl:null}]);
const auth = {access_token:'SECRET_SYNTHETIC_TOKEN',refresh_token:'SECRET_SYNTHETIC_REFRESH',expires_at:4102444800,user:{id:'startup-synthetic-account',email:'startup@example.invalid'}};
const guest = {[M]:'guest',[S]:scope('guest'),[J]:meal,[C]:'[]','cary_storage_schema_v3':'done','rhythm_guest_meal_first_v1':'true','rhythm_voice_entry_seen_v1':'true','cary_onboarding_v2_complete':'true'};
type Lang = 'ar'|'en';
type Fault = 'missing-lock'|'rejected-lock'|'sync-lock-throw'|'quarantine-fail'|'transition-fail'|'language-unreadable'|'scope-read-denied'|'scope-write-noop'|'scope-write-throw'|'proof-drift';
type Reason = 'lock'|'blocked'|'generic'|'scope-invalid'|'storage-unreadable'|'identity-conflict'|'credential-unverified'|'owner-mismatch'|'journal-invalid'|'legacy-migration-unverified'|'legacy-source-invalid'|'quarantine-unverified'|'scope-publication-unverified'|'storage-changed';
const rawCopy:Record<Lang,Record<Reason|string,string>> = {
  en:{'legacy-source-invalid':'Older journal data has a format the app cannot safely validate.','scope-invalid':'The saved journal access record is invalid.','storage-unreadable':'The browser did not allow the app to read required local storage.','identity-conflict':'The saved access mode and journal access record could not be reconciled safely.','credential-unverified':'The saved sign-in information could not be verified safely.','owner-mismatch':'The saved sign-in information does not match the established journal owner.','journal-invalid':'The stored journal entries could not be validated.','legacy-migration-unverified':'The app could not verify the upgrade of older journal storage.','quarantine-unverified':'The app could not verify safe separation of previously unassigned journal data.','scope-publication-unverified':'The app could not verify that its journal access record was saved.','storage-changed':'The journal access information changed during verification.',title:'Journal could not open safely',lock:'The browser could not acquire the protection needed to access this journal.',blocked:'Reloading alone does not unlock a blocked journal.',generic:'Journal storage is unavailable or could not be verified.',preservation:'Do not clear browser data or uninstall the app',reload:'Reload page'},
  ar:{'legacy-source-invalid':'بيانات السجل القديمة بصيغة لا يستطيع التطبيق التحقق منها بأمان.','scope-invalid':'سجل صلاحية الوصول المحفوظ غير صالح.','storage-unreadable':'لم يسمح المتصفح للتطبيق بقراءة التخزين المحلي المطلوب.','identity-conflict':'تعذّر التوفيق بأمان بين وضع الوصول المحفوظ وسجل صلاحية الوصول.','credential-unverified':'تعذّر التحقق بأمان من معلومات تسجيل الدخول المحفوظة.','owner-mismatch':'معلومات تسجيل الدخول المحفوظة لا تتطابق مع مالك السجل المحدد سابقًا.','journal-invalid':'تعذّر التحقق من صحة بيانات السجل المحفوظة.','legacy-migration-unverified':'تعذّر على التطبيق التحقق من ترقية تخزين السجل القديم.','quarantine-unverified':'تعذّر على التطبيق التحقق من الفصل الآمن لبيانات السجل التي لم يُحدد مالكها سابقًا.','scope-publication-unverified':'تعذّر على التطبيق التحقق من حفظ سجل صلاحية الوصول.','storage-changed':'تغيّرت معلومات الوصول إلى السجل أثناء التحقق.',title:'تعذّر فتح السجل بأمان',lock:'تعذّر على المتصفح تفعيل الحماية اللازمة للوصول إلى السجل.',blocked:'إعادة تحميل الصفحة وحدها لا تزيل هذا الحظر.',generic:'تخزين السجل غير متاح أو تعذّر التحقق منه.',preservation:'لا تمسح بيانات المتصفح ولا تزل التطبيق',reload:'إعادة تحميل الصفحة'},
};

const snapshot = (page:Page)=>page.evaluate(keys=>(window as Window & { startupSnapshot?:()=>Record<string,string|null> }).startupSnapshot?.() ?? Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),keys);
const writes = (page:Page)=>page.evaluate(()=> (window as Window & { startupWrites?: string[][] }).startupWrites);
const setFault = (page:Page,fault:Fault|null)=>page.evaluate(value=>value?sessionStorage.setItem('test-startup-fault',value):sessionStorage.removeItem('test-startup-fault'),fault);

async function prepare(page:Page, context:BrowserContext, baseURL:string, language:Lang, seed:Record<string,string>, fault?:Fault) {
  const requests:string[]=[];
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url===`${baseURL}/startup-recovery-fixture`)return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body>Local synthetic test fixture</body></html>'});
    if(url.startsWith(`${baseURL}/`))return route.continue();
    if(url.includes('/auth/v1/')||url.includes('/rest/v1/cary_memory')) {
      requests.push(`${route.request().method()} ${url.includes('/auth/v1/')?'auth':'cloud'}`);
      if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:auth});
      return route.fulfill({status:401,json:{error:'SECRET_SYNTHETIC_REMOTE_ERROR'}});
    }
    return route.abort();
  });
  await page.goto('/startup-recovery-fixture');
  await page.evaluate(({seed,language})=>{
    for (const [key,value] of Object.entries(seed))localStorage.setItem(key,value);
    localStorage.setItem('rhythm_ui_language_v2',language);
  },{seed,language});
  if(fault)await setFault(page,fault);
  await page.addInitScript(({keys,J,Q,S,LANG,BASE})=>{
    const w=window as Window & { startupWrites?: string[][]; startupSnapshot?:()=>Record<string,string|null> };
    w.startupWrites=[];
    const originalSet=Storage.prototype.setItem, originalRemove=Storage.prototype.removeItem, originalGet=Storage.prototype.getItem;
    w.startupSnapshot=()=>Object.fromEntries(keys.map(key=>[key,originalGet.call(localStorage,key)]));
    let baselineReads=0;
    const fault=()=>sessionStorage.getItem('test-startup-fault');
    Storage.prototype.setItem=function(key,value){
      if(this===localStorage){w.startupWrites!.push(['set',key]);if(key===S&&fault()==='scope-write-noop')return; if(key===S&&fault()==='scope-write-throw')throw new Error('SECRET_SCOPE_WRITE'); if(key===Q&&fault()==='quarantine-fail')throw new DOMException('SECRET_SYNTHETIC_QUOTA','QuotaExceededError');}
      return originalSet.call(this,key,value);
    };
    Storage.prototype.removeItem=function(key){
      if(this===localStorage){w.startupWrites!.push(['remove',key]);if(key===J&&fault()==='transition-fail')throw new DOMException('SECRET_SYNTHETIC_QUOTA','QuotaExceededError');}
      return originalRemove.call(this,key);
    };
    Storage.prototype.getItem=function(key){
      if(this===localStorage&&key===S&&fault()==='scope-read-denied')throw new Error('SECRET_SCOPE_READ');
      if(this===localStorage&&key===BASE&&fault()==='proof-drift'&&++baselineReads===2)return 'SECRET_CHANGED_PROOF';
      if(this===localStorage&&key===LANG&&fault()==='language-unreadable')throw new Error('SECRET_LANGUAGE_GETTER');
      return originalGet.call(this,key);
    };
    if(fault()==='missing-lock')Object.defineProperty(navigator,'locks',{value:undefined,configurable:true});
    if(fault()==='rejected-lock')Object.defineProperty(navigator,'locks',{value:{request:()=>Promise.reject(new Error('SECRET_LOCK_REJECTION'))},configurable:true});
    if(fault()==='sync-lock-throw')Object.defineProperty(navigator,'locks',{value:{request:()=>{throw new Error('SECRET_SYNC_LOCK_REJECTION');}},configurable:true});
  },{keys,J,Q,S,LANG,BASE});
  return requests;
}

async function expectRecovery(page:Page, language:Lang, reason:Reason) {
  const recovery=page.getByRole('main');
  const copy=rawCopy[language];
  await expect(recovery).toHaveCount(1);
  await expect(recovery).toHaveAttribute('id','rhythm-startup-recovery');
  await expect(recovery).toHaveAttribute('lang',language);
  await expect(recovery).toHaveAttribute('dir',language==='ar'?'rtl':'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang',language);
  await expect(page.locator('html')).toHaveAttribute('dir',language==='ar'?'rtl':'ltr');
  const alert=recovery.getByRole('alert');
  await expect(alert).toHaveCount(1);
  await expect(alert).toBeVisible();
  await expect(alert.getByRole('heading',{name:copy.title,exact:true})).toBeVisible();
  await expect(alert).toContainText(copy[reason]);
  await expect(alert).toContainText(copy.preservation);
  await expect(page.locator('#rhythm-startup-reason')).toHaveText(reason==='lock'?'lock-unavailable':reason==='generic'?'unknown':reason);
  const meta=await page.locator('meta[name="rhythm-build-sha"]').getAttribute('content');
  await expect(page.locator('#rhythm-startup-build')).toHaveText(meta&&/^[a-f0-9]{40}$/.test(meta)?meta:language==='en'?'unavailable':'غير متاح');
  for(const other of Object.keys(copy).filter(other=>!['title','preservation','reload',reason].includes(other)))await expect(alert).not.toContainText(copy[other]);
  await expect(recovery.getByRole('button')).toHaveCount(1);
  await expect(recovery.getByRole('button',{name:copy.reload,exact:true})).toBeEnabled();
  await expect(page.locator('#root')).not.toBeVisible();
  await expect(page.locator('#root')).toHaveAttribute('aria-hidden','true');
  expect(await page.locator('#root').evaluate(element=>(element as HTMLElement).inert)).toBe(true);
  await expect(page.locator('#rhythm-fatal')).toHaveCount(1);
  await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);
  await expect(page.getByTestId('personal-data-export')).toHaveCount(0);
  await expect(page.getByText('SYNTHETIC_PRIVATE_JOURNAL',{exact:true})).toHaveCount(0);
  expect(await recovery.innerText()).not.toContain('SECRET_');
  expect(await recovery.innerText()).not.toContain(auth.user.id);
  // The actual reload button remains within the viewport, even on mobile.
  const box=await recovery.getByRole('button',{name:copy.reload,exact:true}).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  const width=page.viewportSize()!.width;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
  return recovery;
}

const accountSeed={[M]:'account',[A]:JSON.stringify(auth),[S]:scope('account',auth.user.id),[J]:meal,[C]:'[]'};
const accountWithoutMode = Object.fromEntries(Object.entries(accountSeed).filter(([key])=>key!==M));
const cases:{label:string,seed:Record<string,string>,fault?:Fault,reason:Reason,expectedWrites?:string[][]}[]=[
  {label:'missing Web Locks',seed:guest,fault:'missing-lock',reason:'lock'},
  {label:'rejected Web Locks',seed:guest,fault:'rejected-lock',reason:'lock'},
  {label:'synchronous lock acquisition exception',seed:guest,fault:'sync-lock-throw',reason:'lock'},
  {label:'identity mismatch',seed:{...guest,[M]:'account',[A]:JSON.stringify(auth)},reason:'identity-conflict'},
  {label:'malformed scope',seed:{...guest,[S]:'{bad-json'},reason:'scope-invalid'},
  {label:'invalid purported blocked scope',seed:{...guest,[S]:scope('blocked','invalid-account')},reason:'scope-invalid'},
  {label:'owned corrupt V2 cache',seed:{[M]:'account',[A]:JSON.stringify(auth),[S]:scope('account',auth.user.id),[J]:'[{"id":"corrupt"}]',[C]:'[]',[BASE]:'{"synthetic":true}'},reason:'journal-invalid'},
  {label:'invalid unscoped legacy guest',seed:{[M]:'guest',[V1]:'[{"id":"unrecognized"}]'},reason:'legacy-source-invalid'},
  {label:'quarantine quota failure',seed:{[M]:'guest',[J]:meal,[C]:'[]',[BASE]:'{"synthetic":true}'},fault:'quarantine-fail',reason:'quarantine-unverified',expectedWrites:[['set',Q]]},
  {label:'scope read denied',seed:accountSeed,fault:'scope-read-denied',reason:'storage-unreadable'},
  {label:'unverified retained credential',seed:{...accountWithoutMode,[A]:'{bad'},reason:'credential-unverified'},
  {label:'foreign owner',seed:{...accountSeed,[A]:JSON.stringify({...auth,user:{id:'SECRET_FOREIGN_OWNER'}})},reason:'owner-mismatch'},
  {label:'account mode conflict',seed:{...accountSeed,[M]:'guest'},reason:'identity-conflict'},
  {label:'scope publication no-op',seed:{[M]:'guest',[J]:meal,[C]:'[]','cary_storage_schema_v3':'done'},fault:'scope-write-noop',reason:'scope-publication-unverified',expectedWrites:[['set',P],['set',S]]},
  {label:'scope publication throws',seed:{...accountSeed,[A]:'{bad'},fault:'scope-write-throw',reason:'scope-publication-unverified',expectedWrites:[['set',S]]},
  {label:'account proof drift',seed:accountSeed,fault:'proof-drift',reason:'storage-changed'},
];
for(const lang of ['en','ar'] as const){
  for(const spec of cases){
    test(`startup recovery preserves raw storage: ${lang}, ${spec.label}`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,lang,spec.seed,spec.fault);
      const before=await snapshot(page);
      await page.goto('/');
      await expectRecovery(page,lang,spec.reason);
      const after=await snapshot(page);
      if(spec.label==='scope publication no-op'){
        expect(after[P]).not.toBeNull();expect(JSON.parse(after[P]!)).toMatchObject({version:1,generation:expect.any(String)});
        expect({...after,[P]:null}).toEqual(before);
      }else expect(after).toEqual(before);
      expect(await writes(page)).toEqual(spec.expectedWrites??[]);
      expect(requests).toEqual([]);
    });
  }
  test(`normal reload from startup recovery restores valid guest once lock acquisition is possible (${lang})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,lang,guest,'missing-lock');
    const before=await snapshot(page);
    await page.goto('/');
    const screen=await expectRecovery(page,lang,'lock');
    expect(await snapshot(page)).toEqual(before);
    expect(await writes(page)).toEqual([]);
    // Errors arriving after the recovery has ownership must not replace it.
    await page.evaluate(()=>{
      window.dispatchEvent(new ErrorEvent('error',{error:new Error('SECRET_LATE_ERROR')}));
      window.dispatchEvent(new Event('unhandledrejection'));
    });
    await expectRecovery(page,lang,'lock');
    expect(await writes(page)).toEqual([]);
    expect(requests).toEqual([]);
    await setFault(page,null);
    const navigation=page.waitForNavigation();
    await screen.getByRole('button',{name:rawCopy[lang].reload,exact:true}).click();
    await navigation;
    await expect(page.getByTestId('guest-day-hub')).toBeVisible();
    await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);
    expect(await snapshot(page)).toEqual(before);
    expect(requests).toEqual([]);
  });
  test(`interrupted guest to account transition remains blocked on explicit reload (${lang})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,lang,guest);
    const initial=await snapshot(page);
    await page.goto('/');
    await expect(page.getByTestId('guest-day-hub')).toBeVisible();
    await setFault(page,'transition-fail');
    await page.getByRole('button',{name:lang==='en'?'Open account':'فتح الحساب',exact:true}).click();
    await page.getByRole('button',{name:lang==='en'?/^Sign in/:/^تسجيل الدخول/}).click();
    await page.getByLabel(lang==='en'?'Email address':'البريد الإلكتروني').fill(auth.user.email);
    await page.getByLabel(lang==='en'?'Password':'كلمة المرور').fill('synthetic-only-password');
    await page.getByRole('button',{name:lang==='en'?'Sign in':'تسجيل الدخول',exact:true}).click();
    await expect.poll(()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).mode,S)).toBe('blocked');
    // Wait on a real lock barrier before taking the snapshot of failure state.
    await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
    const blocked=await snapshot(page);
    expect(blocked[J]).toBe(initial[J]);
    expect(blocked[C]).toBe(initial[C]);
    expect(blocked[M]).toBe(initial[M]);
    expect(blocked[A]).toBe(initial[A]);
    expect(JSON.parse(blocked[S]!).accountId).toBeNull();
    await setFault(page,null);
    await page.reload();
    const screen=await expectRecovery(page,lang,'blocked');
    expect(await snapshot(page)).toEqual(blocked);
    expect(await writes(page)).toEqual([]);
    const navigation=page.waitForNavigation();
    await screen.getByRole('button',{name:rawCopy[lang].reload,exact:true}).click();
    await navigation;
    await expectRecovery(page,lang,'blocked');
    expect(await snapshot(page)).toEqual(blocked);
    expect(await writes(page)).toEqual([]);
    expect(requests).toEqual(['POST auth']);
  });
  test(`valid unscoped legacy guest still migrates on normal startup (${lang})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,lang,{[M]:'guest',[V1]:meal,'rhythm_guest_meal_first_v1':'true','cary_onboarding_v2_complete':'true'});
    await page.goto('/');
    await expect(page.getByTestId('guest-day-hub')).toBeVisible();
    const current=await snapshot(page);
    expect(current[J]).toBe(meal);
    expect(current[V1]).toBeNull();
    expect(JSON.parse(current[S]!).mode).toBe('guest-activation-v1');
    expect(requests).toEqual([]);
    await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);
  });
}

test('unreadable language storage defaults to Arabic recovery, not leaked exception details',async({page,context,baseURL})=>{
  const requests=await prepare(page,context,baseURL!,'en',{...guest,[S]:'{bad-json'},'language-unreadable');
  const before=await snapshot(page);
  await page.goto('/');
  await expectRecovery(page,'ar','scope-invalid');
  expect(await snapshot(page)).toEqual(before);
  expect(await writes(page)).toEqual([]);
  expect(requests).toEqual([]);
});
