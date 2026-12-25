import { test,expect,type BrowserContext,type Page } from '@playwright/test';
test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
type Locale='ar'|'en';
const A='synthetic-profile-alpha', B='synthetic-profile-beta', key=(id:string)=>`rhythm_intro_profile_v2:account:${id}`, legacy='rhythm_intro_profile_v1', scopeKey='nimmapp_journal_scope_v1';
const session=(id:string)=>({user:{id,email:`${id}@example.invalid`},access_token:`synthetic-${id}`,refresh_token:`synthetic-refresh-${id}`,expires_at:4102444800});
const profile=(id:string,locale:Locale)=>({summary:`Confirmed ${id}`,priorities:[`priority ${id}`],preferences:[`preference ${id}`],rawIntro:`RAW_PRIVATE_${id}`,confirmedAt:123,firstPlan:{title:locale==='ar'?'خطة محفوظة':'Saved plan',rationale:locale==='ar'?'سبب محفوظ':'Saved reason',focusAreas:[locale==='ar'?'تركيز':'Focus'],firstStep:locale==='ar'?'خطوة محفوظة':'Saved step',phase:'midday',opaque:'PLAN_UNKNOWN'},opaque:{data:`OPAQUE_${id}`}});
const c={en:{account:'Open account',signout:'Sign out',signin:'Sign in',email:'Email address',password:'Password',guest:/Log your first meal/,title:'My profile',back:'Back',setup:'Open profile setup',save:'Save changes',saving:'Saving…',saved:'Profile saved.',noChanges:'No changes made.',invalid:'Use up to 420 characters',unchanged:'Nothing was saved.',conflict:'Your profile changed',unknown:'The result of the save could not be verified.',missing:'No confirmed profile is saved',unavailable:'Your profile could not be opened safely'},ar:{account:'فتح الحساب',signout:'تسجيل الخروج',signin:'تسجيل الدخول',email:'البريد الإلكتروني',password:'كلمة المرور',guest:/سجّل أول وجبة/,title:'ملفي الشخصي',back:'رجوع',setup:'افتح إعداد الملف',save:'احفظ التعديلات',saving:'جارٍ الحفظ…',saved:'تم حفظ الملف.',noChanges:'لم تُجرَ أي تعديلات.',invalid:'استخدم حتى ٤٢٠ حرفاً',unchanged:'لم يُحفظ شيء.',conflict:'تغيّر ملفك',unknown:'تعذر التحقق من نتيجة الحفظ.',missing:'لا يوجد ملف معتمد',unavailable:'تعذر فتح ملفك بأمان'}} as const;
const entry=(page:Page)=>page.locator('[data-account-profile-entry]:visible');
const screen=(page:Page)=>page.getByTestId('account-profile-review');
const raw=(page:Page,id=A)=>page.evaluate(k=>localStorage.getItem(k),key(id));
const edit=(page:Page)=>page.getByTestId('account-profile-edit');
const input=(page:Page)=>page.getByTestId('account-profile-summary');
const save=(page:Page)=>page.getByTestId('account-profile-save');
const cancel=(page:Page)=>page.getByTestId('account-profile-cancel');
const value=(page:Page)=>page.getByTestId('account-profile-summary-value');
const feedback=(page:Page)=>page.getByTestId('account-profile-feedback');
async function setup(context:BrowserContext,baseURL:string,locale:Locale,rawA:string|null=JSON.stringify(profile(A,locale),null,2)){
  const requests:{url:string;method:string;body:string|null}[]=[];
  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(url.startsWith(baseURL)&&!url.startsWith(`${baseURL}/api/`))return route.continue();
    requests.push({url,method:req.method(),body:req.postData()});
    if(url.startsWith(`${baseURL}/api/`))return route.fulfill({status:200,json:{}});
    if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:session(req.postDataJSON().email.startsWith(A)?A:B)});
    if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});
    if(url.includes('/rest/v1/cary_memory'))return route.fulfill({status:req.method()==='POST'?201:200,json:req.method()==='POST'?{}:[{moments:[],check_ins:[]}]});
    if(url.includes('/rest/v1/ux_events'))return route.fulfill({status:201,body:''});
    return route.abort();
  });
  const rawB=JSON.stringify(profile(B,locale));
  await context.addInitScript(({a,b,s,locale,rawA,rawB,scopeKey,legacy})=>{
    if(localStorage.getItem(scopeKey))return;
    localStorage.setItem('rhythm_ui_language_v2',locale);localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    localStorage.setItem('cary_access_mode_v1','account');localStorage.setItem('cary_auth_session_v1',JSON.stringify(s));localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-profile-a',mode:'account',accountId:a}));
    if(rawA!==null)localStorage.setItem(`rhythm_intro_profile_v2:account:${a}`,rawA);
    localStorage.setItem(`rhythm_intro_profile_v2:account:${b}`,rawB);localStorage.setItem(legacy,'LEGACY_PRIVATE_UNOWNED');
    localStorage.setItem('nimmapp_checkins_v2','[]');localStorage.setItem('nimmapp_moments_v2','[]');sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{a:A,b:B,s:session(A),locale,rawA,rawB,scopeKey,legacy});
  return {requests,rawA,rawB};
}
async function start(page:Page,locale:Locale,id=A){
  await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
  await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${id}@example.invalid`);
  await expect(page.getByTestId('account-day-hub')).toBeVisible();
}
async function open(page:Page,locale:Locale){await expect(entry(page)).toBeVisible();await entry(page).focus();await page.keyboard.press('Enter');await expect(screen(page)).toBeVisible();await expect(page.getByTestId('account-profile-heading')).toHaveText(c[locale].title);await expect(page.getByTestId('account-profile-heading')).toBeFocused();}
async function begin(page:Page){await edit(page).click();await expect(input(page)).toBeFocused();}
function noPersonalEgress(traffic:Awaited<ReturnType<typeof setup>>,allowExistingLocale=false){
  expect(traffic.requests.filter(req=>req.url.includes('/api/')&&!(allowExistingLocale&&req.method==='GET'&&new URL(req.url).pathname==='/api/locale'&&req.body===null))).toEqual([]);
  expect(traffic.requests.every(req=>!(/RAW_PRIVATE|OPAQUE_|LEGACY_PRIVATE|Confirmed synthetic-profile|DRAFT_CANARY|SAVED_CANARY|NEWER_CANARY|priority synthetic-profile|preference synthetic-profile|PLAN_UNKNOWN|Revised priority|New preference|Saved plan|Saved reason|Saved step|خطة محفوظة|سبب محفوظ|خطوة محفوظة/.test(req.body??'')))).toBe(true);
}
async function logout(page:Page,locale:Locale){
  await page.getByRole('button',{name:c[locale].account}).click();await page.getByRole('button',{name:c[locale].signout,exact:true}).click();
  await page.getByRole('button',{name:c[locale].guest}).click();await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByTestId('guest-day-hub')).toBeVisible();
}
async function login(page:Page,locale:Locale,id:string){
  await page.getByRole('button',{name:c[locale].account}).click();await page.getByRole('button',{name:new RegExp(`^${c[locale].signin}`)}).click();
  await page.getByLabel(c[locale].email).fill(`${id}@example.invalid`);await page.getByLabel(c[locale].password).fill('synthetic-password');await page.getByRole('button',{name:c[locale].signin,exact:true}).click();
  await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${id}@example.invalid`);await expect(page.getByTestId('account-day-hub')).toBeVisible();
}
async function holdLock(other:Page){
  await other.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseProfileLock:()=>void}).__releaseProfileLock=release;});});}));
}
async function releaseLock(other:Page){await other.evaluate(()=>{(window as unknown as {__releaseProfileLock:()=>void}).__releaseProfileLock()});}

for(const locale of ['ar','en'] as const){
  test(`account profile ${locale}: review, cancel, explicit save/reload and existing navigation`,async({page,context,baseURL,isMobile})=>{
    const traffic=await setup(context,baseURL!,locale);await start(page,locale);await open(page,locale);
    await expect(value(page)).toHaveText(profile(A,locale).summary);await expect(screen(page)).not.toContainText('RAW_PRIVATE');await expect(screen(page)).not.toContainText('OPAQUE_');await expect(screen(page)).not.toContainText('PLAN_UNKNOWN');await expect(screen(page)).not.toContainText(B);await expect(screen(page)).not.toContainText('LEGACY_PRIVATE');
    await expect(page.getByTestId('account-profile-plan')).toContainText(profile(A,locale).firstPlan.title);
    if(isMobile){await page.setViewportSize({width:320,height:800});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);}
    else {await page.setViewportSize({width:768,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);}
    await begin(page);await save(page).click();await expect(feedback(page)).toHaveText(c[locale].noChanges);expect(await raw(page)).toBe(traffic.rawA);
    await begin(page);await input(page).fill('DRAFT_CANARY_cancelled');await cancel(page).click();await expect(value(page)).toHaveText(profile(A,locale).summary);await expect(edit(page)).toBeFocused();expect(await raw(page)).toBe(traffic.rawA);
    await begin(page);await input(page).fill('SAVED_CANARY_manual');await page.getByTestId('account-profile-priorities-0').fill('Revised priority');await page.getByTestId('account-profile-preferences-remove-0').click();await page.getByTestId('account-profile-preferences-add').click();await save(page).click();await expect(feedback(page)).toContainText(c[locale].invalid);expect(await raw(page)).toBe(traffic.rawA);await page.getByTestId('account-profile-preferences-0').fill('New preference');await save(page).click();
    await expect(feedback(page)).toHaveText(c[locale].saved);await expect(value(page)).toHaveText('SAVED_CANARY_manual');await expect(edit(page)).toBeFocused();
    expect(JSON.parse((await raw(page))!)).toEqual({...profile(A,locale),summary:'SAVED_CANARY_manual',priorities:['Revised priority'],preferences:['New preference']});expect(await raw(page,B)).toBe(traffic.rawB);noPersonalEgress(traffic);
    await page.reload();await open(page,locale);await expect(value(page)).toHaveText('SAVED_CANARY_manual');await screen(page).getByRole('button',{name:c[locale].back,exact:true}).click();await expect(entry(page)).toBeFocused();
    await expect(page.getByTestId('account-day-journey')).toHaveAttribute('data-journey-mode','standard');await page.getByTestId('journey-mode-express').click();await expect(page.getByTestId('account-day-journey')).toHaveAttribute('data-journey-mode','express');
    await page.getByTestId('voice-home-mic').click();await expect(page.locator('[aria-labelledby="voice-capture-title"]')).toBeVisible();await page.keyboard.press('Escape');
    await expect(page.getByTestId('personal-plan-home-card')).toBeVisible();await page.getByTestId('today-account-journal').click();await expect(page.getByTestId('timeline-heading')).toBeVisible();
    await page.locator('[data-testid="desktop-coach-nav"]:visible,[data-testid="mobile-bottom-coach-nav"]:visible').click();await expect(screen(page)).toHaveCount(0);await expect(entry(page)).toBeVisible();
    await (isMobile?page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:locale==='ar'?'اكتشافاتك':'Discoveries',exact:true}):page.getByTestId('desktop-discoveries-nav')).click();
    await expect(entry(page)).toBeVisible();noPersonalEgress(traffic,true);
  });
  test(`account profile ${locale}: exact cross-tab CAS, queued cancellation and actual A to guest to B to A`,async({page,context,baseURL})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale);await open(page,locale);await begin(page);await input(page).fill('DRAFT_CANARY_stale');
    const other=await context.newPage();await start(other,locale);await open(other,locale);await begin(other);await input(other).fill('NEWER_CANARY_saved');await save(other).click();await expect(feedback(other)).toHaveText(c[locale].saved);
    const newer=await raw(other);await save(page).click();await expect(feedback(page)).toContainText(c[locale].conflict);expect(await raw(page)).toBe(newer);
    await cancel(page).click();await expect(value(page)).toHaveText('NEWER_CANARY_saved');await begin(page);await input(page).fill('DRAFT_CANARY_queued');
    await holdLock(other);await save(page).click();await expect(save(page)).toHaveText(c[locale].saving);await cancel(page).click();await releaseLock(other);await expect(value(page)).toHaveText('NEWER_CANARY_saved');expect(await raw(page)).toBe(newer);
    await begin(page);await input(page).fill('DRAFT_CANARY_A_to_B');await logout(other,locale);await expect(entry(other)).toHaveCount(0);await expect(screen(other)).toHaveCount(0);await login(other,locale,B);await open(other,locale);await expect(value(other)).toHaveText(profile(B,locale).summary);await expect(screen(other)).not.toContainText('DRAFT_CANARY');await expect(screen(other)).not.toContainText(A);await expect(screen(page)).toHaveCount(0);
    await logout(other,locale);await login(other,locale,A);await open(other,locale);await expect(value(other)).toHaveText('NEWER_CANARY_saved');expect(await raw(other)).toBe(newer);expect(await raw(other,B)).toBe(traffic.rawB);
    noPersonalEgress(traffic);
  });
  test(`account profile ${locale}: corrupt and absent handling preserves legacy and other-owned bytes`,async({page,context,baseURL})=>{
    const broken='{"summary":"MALFORMED_PRIVATE"}';
    const traffic=await setup(context,baseURL!,locale,broken);await start(page,locale);await open(page,locale);
    await expect(screen(page).getByRole('alert')).toContainText(c[locale].unavailable);await expect(edit(page)).toHaveCount(0);await expect(screen(page)).not.toContainText('MALFORMED_PRIVATE');expect(await raw(page)).toBe(broken);
    const other=await context.newPage();await other.goto('/');await other.evaluate(k=>localStorage.removeItem(k),key(A));
    await expect(screen(page)).toContainText(c[locale].missing);await expect(edit(page)).toHaveCount(0);await expect(screen(page)).not.toContainText('LEGACY_PRIVATE');expect(await raw(page)).toBeNull();expect(await raw(page,B)).toBe(traffic.rawB);expect(await page.evaluate(k=>localStorage.getItem(k),legacy)).toBe('LEGACY_PRIVATE_UNOWNED');
    await screen(page).getByRole('button',{name:c[locale].setup}).click();await expect(page.getByRole('dialog')).toBeVisible();
    noPersonalEgress(traffic);
  });
  test(`account profile ${locale}: first-use account still requires the existing onboarding, legacy alone is not consent`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale,null);
    await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
    await expect(page.getByRole('dialog')).toBeVisible();
    // The existing first-use portal deliberately makes the app inert. Verify
    // account identity in its DOM without racing the brief accessible period.
    await expect(page.locator(`button[aria-label="${c[locale].account}"]`)).toContainText(`${A}@example.invalid`);
    expect(await entry(page).evaluate(el=>Boolean(el.closest('[inert]')))).toBe(true);
    await expect(screen(page)).toHaveCount(0);expect(await raw(page)).toBeNull();expect(await raw(page,B)).toBe(traffic.rawB);
    expect(await page.evaluate(k=>localStorage.getItem(k),legacy)).toBe('LEGACY_PRIVATE_UNOWNED');
    noPersonalEgress(traffic);
  });
  test(`account profile ${locale}: only edited token changes; opaque numeric spellings and duplicate unknown keys survive, ambiguous known keys block`,async({page,context,baseURL})=>{
    const stored=JSON.stringify(profile(A,locale),null,2);
    const source=stored.slice(0,-1)+String.raw`,"futureCounter":9007199254740993,"opaqueFuture":{"overflow":1e309,"minusZero":-0,"same":"first","same":"second","nested":[{"summary":"not a target","quoted":"\" } ] , "}]}, "other":1, "other":2`+'}\r\n';
    const traffic=await setup(context,baseURL!,locale,source);await start(page,locale);await open(page,locale);
    await expect(value(page)).toHaveText(profile(A,locale).summary);await expect(screen(page)).not.toContainText('9007199254740993');await expect(screen(page)).not.toContainText('opaqueFuture');
    await begin(page);await input(page).fill('DRAFT_CANARY_lossless_cancel');await cancel(page).click();await expect(value(page)).toHaveText(profile(A,locale).summary);expect(await raw(page)).toBe(source);
    await begin(page);await input(page).fill('SAVED_CANARY_lossless');await save(page).click();await expect(feedback(page)).toHaveText(c[locale].saved);
    const expected=source.replace(JSON.stringify(profile(A,locale).summary),JSON.stringify('SAVED_CANARY_lossless'));
    expect(await raw(page)).toBe(expected);expect(await raw(page,B)).toBe(traffic.rawB);
    await page.reload();await open(page,locale);await expect(value(page)).toHaveText('SAVED_CANARY_lossless');expect(await raw(page)).toBe(expected);
    const other=await context.newPage();await start(other,locale);
    const duplicate=stored.slice(0,-1)+String.raw`,"sum\u006dary":"DRAFT_CANARY_ambiguous"`+'}';
    await other.evaluate(({key,value})=>localStorage.setItem(key,value),{key:key(A),value:duplicate});
    await expect(screen(page).getByRole('alert')).toContainText(c[locale].unavailable);await expect(edit(page)).toHaveCount(0);await expect(screen(page)).not.toContainText('DRAFT_CANARY_ambiguous');expect(await raw(page)).toBe(duplicate);
    noPersonalEgress(traffic);
  });
  test(`account profile ${locale}: no-op, blocked, commit-then-throw and unreadable writeback are truthful`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale);await start(page,locale);await open(page,locale);await begin(page);await input(page).fill('SAVED_CANARY_reliable');
    await page.evaluate(k=>{
      const originalSet=Storage.prototype.setItem, originalGet=Storage.prototype.getItem;
      const w=window as unknown as {__profileFault:string;__profileGet:(key:string)=>string|null;__profileSetFault:(mode:string)=>void};
      w.__profileGet=key=>originalGet.call(localStorage,key);w.__profileFault='noop';
      let attempted=false;w.__profileSetFault=mode=>{w.__profileFault=mode;attempted=false};
      Storage.prototype.setItem=function(key,value){if(key!==k)return originalSet.call(this,key,value);if(w.__profileFault==='noop')return;if(w.__profileFault==='deny')throw new Error('test denied');originalSet.call(this,key,value);attempted=true;if(w.__profileFault==='after')throw new Error('test committed');};
      Storage.prototype.getItem=function(key){if(key===k&&w.__profileFault==='readback'&&attempted)throw new Error('test readback denied');return originalGet.call(this,key)};
    },key(A));
    const fault=async(mode:string)=>page.evaluate(mode=>{(window as unknown as {__profileSetFault:(mode:string)=>void}).__profileSetFault(mode)},mode);
    await save(page).click();await expect(feedback(page)).toContainText(c[locale].unchanged);expect(await raw(page)).toBe(traffic.rawA);
    await fault('deny');await save(page).click();await expect(feedback(page)).toContainText(c[locale].unchanged);expect(await raw(page)).toBe(traffic.rawA);
    await fault('after');await save(page).click();await expect(feedback(page)).toHaveText(c[locale].saved);await expect(value(page)).toHaveText('SAVED_CANARY_reliable');
    await begin(page);await input(page).fill('SAVED_CANARY_unknown');await fault('readback');await save(page).click();await expect(screen(page).getByRole('alert')).toContainText(c[locale].unknown);await expect(value(page)).toHaveCount(0);await expect(edit(page)).toHaveCount(0);
    const actual=await page.evaluate(k=>(window as unknown as {__profileGet:(key:string)=>string|null}).__profileGet(k),key(A));
    expect(JSON.parse(actual!)).toEqual({...profile(A,locale),summary:'SAVED_CANARY_unknown'});expect(await raw(page,B)).toBe(traffic.rawB);
    await page.reload();await open(page,locale);await expect(value(page)).toHaveText('SAVED_CANARY_unknown');noPersonalEgress(traffic);
  });
}
