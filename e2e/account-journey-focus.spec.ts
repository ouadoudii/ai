import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const A='synthetic-focus-alpha', B='synthetic-focus-beta', date='2026-01-09';
const checkKey='nimmapp_checkins_v2', mealsKey='nimmapp_moments_v2', scopeKey='nimmapp_journal_scope_v1';
type Locale='ar'|'en';
type Stored=DailyCheckIn|{id:string;__momentDeletedAt:string};
type Upload={user_id:string;moments:FoodMoment[];check_ins:Stored[]};
const session=(id:string)=>({user:{id,email:`${id}@example.invalid`},access_token:`synthetic-${id}`,refresh_token:`synthetic-refresh-${id}`,expires_at:4102444800});
const intro=(id:string)=>({summary:`Test profile ${id}`,priorities:[],preferences:[],rawIntro:`Test profile ${id}`,confirmedAt:1,firstPlan:{title:`Test profile ${id}`,rationale:'',firstStep:'Test plan',focusAreas:[],phase:'midday'}});
const c={en:{account:'Open account',signout:'Sign out',signin:'Sign in',email:'Email address',password:'Password',guest:/Log your first meal/,today:'Today',save:'Save answers',saveMeal:'Save meal',wake:'Refreshed',normal:'As usual',energy:/^3 ·/,high:/^4 ·/,remove:'Remove my answer',close:'Close',disclosure:'Your photo is saved in your journal and may sync to your account. It is not automatically analyzed.'},ar:{account:'فتح الحساب',signout:'تسجيل الخروج',signin:'تسجيل الدخول',email:'البريد الإلكتروني',password:'كلمة المرور',guest:/سجّل أول وجبة/,today:'اليوم',save:'احفظ الإجابات',saveMeal:'احفظ الوجبة',wake:'منتعش',normal:'عادي',energy:/^3 ·|^٣ ·/,high:/^4 ·|^٤ ·/,remove:'احذف إجابتي',close:'إغلاق',disclosure:'تُحفظ صورتك في يومياتك وقد تتم مزامنتها مع حسابك. ولا تُحلَّل تلقائياً.'}} as const;
const hub=(page:Page)=>page.getByTestId('account-day-hub');
const journey=(page:Page)=>page.getByTestId('account-day-journey');
const check=(page:Page)=>page.getByTestId('visual-check-in-dialog');
const observation=(page:Page)=>page.getByTestId('journey-observation-dialog');
const meal=(page:Page)=>page.getByTestId('visual-meal-dialog');
const select=(page:Page,id:string)=>page.getByTestId(`journey-select-${id}`);
const state=(page:Page,id:string)=>page.getByTestId(`journey-step-${id}`);
const rows=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'[]') as DailyCheckIn[],checkKey);
const meals=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'[]') as FoodMoment[],mealsKey);
const snapshot=(page:Page)=>page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),[checkKey,mealsKey]);
const clock=async(page:Page,hour:number,day=date)=>{await page.clock.setFixedTime(new Date(`${day}T${String(hour).padStart(2,'0')}:00:00Z`));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));};
async function setup(context:BrowserContext,baseURL:string,locale:Locale,initial:DailyCheckIn[]=[],initialMeals:FoodMoment[]=[]){
  const uploads:Upload[]=[], api:unknown[]=[], apiRequests:{method:string;path:string;body:string|null}[]=[];
  const remote=new Map<string,{moments:FoodMoment[];check_ins:Stored[]}>([[A,{moments:initialMeals,check_ins:initial}]]);
  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(url.startsWith(`${baseURL}/api/`)){api.push(req.postData());apiRequests.push({method:req.method(),path:new URL(url).pathname,body:req.postData()});return route.fulfill({status:200,json:{}});}
    if(url.startsWith(baseURL))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:session(req.postDataJSON().email.startsWith(A)?A:B)});
    if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});
    if(url.includes('/rest/v1/cary_memory')){
      if(req.method()==='POST'){const body=req.postDataJSON() as Upload;uploads.push(body);remote.set(body.user_id,{moments:body.moments,check_ins:body.check_ins});return route.fulfill({status:201,body:''});}
      const id=new URL(url).searchParams.get('user_id')?.replace(/^eq\./,'')??'';return route.fulfill({status:200,json:[remote.get(id)??{moments:[],check_ins:[]}]});
    }
    if(url.includes('/rest/v1/ux_events'))return route.fulfill({status:201,body:''});
    return route.abort();
  });
  await context.addInitScript(({a,b,s,pa,pb,locale,initial,initialMeals,scopeKey,checkKey,mealsKey})=>{
    if(localStorage.getItem(scopeKey))return;
    localStorage.setItem('rhythm_ui_language_v2',locale);localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    localStorage.setItem('cary_access_mode_v1','account');localStorage.setItem('cary_auth_session_v1',JSON.stringify(s));localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-focus-a',mode:'account',accountId:a}));
    localStorage.setItem(`rhythm_intro_profile_v2:account:${a}`,JSON.stringify(pa));localStorage.setItem(`rhythm_intro_profile_v2:account:${b}`,JSON.stringify(pb));
    localStorage.setItem(checkKey,JSON.stringify(initial));localStorage.setItem(mealsKey,JSON.stringify(initialMeals));sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{a:A,b:B,s:session(A),pa:intro(A),pb:intro(B),locale,initial,initialMeals,scopeKey,checkKey,mealsKey});
  return {uploads,remote,api,apiRequests};
}
async function start(page:Page,locale:Locale,hour=9){await page.clock.setFixedTime(new Date(`${date}T${String(hour).padStart(2,'0')}:00:00Z`));await page.goto('/');await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${A}@example.invalid`);await expect(hub(page)).toBeVisible();}
async function expectMode(page:Page,mode:'standard'|'express'){
  await expect(journey(page)).toHaveAttribute('data-journey-mode',mode);
  const ids=await page.getByTestId('journey-phase-grid').locator('[data-testid^="journey-select-"]').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-testid')?.slice('journey-select-'.length)));
  expect(ids).toEqual(mode==='express'?['sleep','afternoon','day-end']:['sleep','breakfast','morning-focus','lunch','afternoon','homecoming','dinner','evening-routine','day-end']);
  await expect(page.getByTestId('journey-extra-energy').locator('button')).toHaveCount(2);
}
async function observe(page:Page,id:string,answer:string){await select(page,id).click();await expect(observation(page)).toBeVisible();await observation(page).getByTestId(`journey-answer-${answer}`).click();await observation(page).getByTestId('journey-answer-save').click();await expect(observation(page)).toHaveCount(0);}
async function photo(page:Page,locale:Locale,category:string,dish:string){await select(page,category).click();await expect(meal(page).getByTestId('account-photo-disclosure')).toHaveText(c[locale].disclosure);await meal(page).getByTestId(`visual-dish-${dish}`).click();await meal(page).getByRole('button',{name:c[locale].saveMeal,exact:true}).click();await expect(meal(page)).toHaveCount(0);}
async function saveCheck(page:Page,locale:Locale){await check(page).getByRole('button',{name:c[locale].save,exact:true}).click();await expect(check(page)).toHaveCount(0);}
const waitCloud=async(traffic:Awaited<ReturnType<typeof setup>>,pred:(rows:Stored[])=>boolean)=>expect.poll(()=>pred(traffic.remote.get(A)?.check_ins??[]),{timeout:20_000}).toBe(true);
const isDead=(row:Stored,id:string)=>row.id===id&&'__momentDeletedAt' in row;
const today=async(page:Page,locale:Locale)=>page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:c[locale].today,exact:true}).click();

const focus=(page:Page)=>page.getByTestId('account-journey-focus');
const primary=(page:Page)=>focus(page).getByTestId('account-journey-focus-action');
const indicators=(page:Page)=>focus(page).getByTestId('account-journey-indicators');
const progress=(page:Page)=>focus(page).getByTestId('account-journey-focus-progress');
const indicator=(page:Page,id:string)=>focus(page).getByTestId(`account-focus-indicator-${id}`);
const report=(page:Page)=>page.getByTestId('account-day-report');
const notice=(page:Page)=>focus(page).getByTestId('account-journey-focus-changed');
const action=async(page:Page,id:string)=>{await expect(primary(page)).toHaveAttribute('data-action',id);await primary(page).click();};
const count=async(page:Page,done:number,total:number)=>{await expect(progress(page)).toHaveAttribute('data-recorded',String(done));await expect(progress(page)).toHaveAttribute('data-total',String(total));await expect(indicators(page).getByRole('listitem')).toHaveCount(total);};
const noDraft=async(page:Page)=>{await expect(check(page)).toHaveCount(0);await expect(meal(page)).toHaveCount(0);await expect(observation(page)).toHaveCount(0);await expect(report(page)).toHaveCount(0);};
async function savePhotoPrimary(page:Page,locale:Locale,id:string,dish='shakshuka'){await action(page,id);await expect(meal(page).getByTestId('account-photo-disclosure')).toHaveText(c[locale].disclosure);await meal(page).getByTestId(`visual-dish-${dish}`).click();await meal(page).getByRole('button',{name:c[locale].saveMeal,exact:true}).click();await expect(meal(page)).toHaveCount(0);}
async function saveObservationPrimary(page:Page,id:string,answer:string){await action(page,id);await expect(observation(page)).toBeVisible();await observation(page).getByTestId(`journey-answer-${answer}`).click();await observation(page).getByTestId('journey-answer-save').click();await expect(observation(page)).toHaveCount(0);}
const observationRow=(answer:'pause'|'continuing',suffix=1):DailyCheckIn=>({id:`account-journey:${date}:afternoon:10000000-0000-4000-8000-00000000000${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:Date.parse(date+'T12:00:00Z'),wellbeing:{},journeyObservation:{moment:'afternoon',answer,recordedAt:Date.parse(date+'T12:00:00Z')}});
const sleepPartial:DailyCheckIn={id:`account-visual-checkin:${date}:morning:10000000-0000-4000-8000-000000000009`,date,time:'',timeOfDay:'morning',createdAt:Date.parse(date+'T07:00:00Z'),sleep:{durationHours:7},wellbeing:{},visualObservedAt:{'sleep.durationHours':Date.parse(date+'T07:00:00Z')}};
async function holdLock(other:Page){await other.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseFocusLock:()=>void}).__releaseFocusLock=release})})}));}
async function releaseLock(other:Page){await other.evaluate(()=>{(window as unknown as {__releaseFocusLock:()=>void}).__releaseFocusLock()});}
async function logout(page:Page,locale:Locale){await page.getByRole('button',{name:c[locale].account}).click();await page.getByRole('button',{name:c[locale].signout,exact:true}).click();await page.getByRole('button',{name:c[locale].guest}).click();await expect(meal(page)).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByTestId('guest-day-hub')).toBeVisible();}
async function login(page:Page,locale:Locale,id:string){await page.getByRole('button',{name:c[locale].account}).click();await page.getByRole('button',{name:new RegExp(`^${c[locale].signin}`)}).click();await page.getByLabel(c[locale].email).fill(`${id}@example.invalid`);await page.getByLabel(c[locale].password).fill('synthetic-password');await page.getByRole('button',{name:c[locale].signin,exact:true}).click();await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${id}@example.invalid`);await expect(hub(page)).toBeVisible();}
for(const locale of ['ar','en'] as const){
  test(`account focus ${locale}: actual primary actions, nine and three progress, complete vs current report, keyboard/geometry`,async({page,context,baseURL,isMobile})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale,9);
    await expect(focus(page)).toBeVisible();await count(page,0,9);await expect(primary(page)).toHaveAttribute('data-action','sleep');await expect(primary(page)).toContainText(locale==='ar'?'ابدأ':'Start');
    expect(await focus(page).evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[data-testid="journey-phase-grid"]')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect(indicators(page).locator('button,a,input,[tabindex]')).toHaveCount(0);await expect(focus(page).getByTestId('account-journey-focus-action')).toHaveCount(1);await expect(journey(page).getByTestId('guest-journey-continue')).toHaveCount(0);
    await expect(indicator(page,'lunch')).toHaveAttribute('data-state','later');await expect(indicator(page,'sleep')).toHaveAttribute('data-state','not-recorded');
    for(const width of isMobile?[320,390]:[1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);expect((await primary(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);expect(await indicators(page).evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);}
    const initial=await snapshot(page);await today(page,locale);await primary(page).focus();await page.keyboard.press('Enter');await expect(check(page)).toBeVisible();await page.keyboard.press('Escape');await expect(primary(page)).toBeFocused();expect(await snapshot(page)).toEqual(initial);
    await action(page,'sleep');await check(page).getByRole('combobox').selectOption('7');await check(page).getByRole('button',{name:c[locale].wake,exact:true}).click();await saveCheck(page,locale);await count(page,1,9);
    await savePhotoPrimary(page,locale,'breakfast');await count(page,2,9);await saveObservationPrimary(page,'morning-focus','focused');await count(page,3,9);
    await expect(primary(page)).toHaveAttribute('data-action','report');await action(page,'report');await expect(report(page)).toBeVisible();await expect(report(page).getByTestId('guest-review-journey-morning-focus')).toBeVisible();await report(page).getByTestId('guest-review-back').click();await expect(primary(page)).toBeFocused();
    await clock(page,12);await savePhotoPrimary(page,locale,'lunch','falafel-plate');await count(page,4,9);
    await page.getByTestId('journey-mode-express').click();await count(page,1,3);await saveObservationPrimary(page,'afternoon','pause');await count(page,2,3);await expect(primary(page)).toHaveAttribute('data-action','report');await expect(focus(page).getByTestId('account-journey-focus-status')).not.toContainText(locale==='ar'?'كل اللحظات':'All shown');
    await page.getByTestId('journey-mode-standard').click();await count(page,5,9);await clock(page,20);
    await saveObservationPrimary(page,'homecoming','relaxed');await savePhotoPrimary(page,locale,'dinner');await saveObservationPrimary(page,'evening-routine','unwind');await saveObservationPrimary(page,'day-end','satisfied');await count(page,9,9);
    await expect(focus(page).getByTestId('account-journey-focus-status')).toContainText(locale==='ar'?'كل اللحظات':'All shown');
    await page.getByTestId('journey-mode-express').click();await count(page,3,3);await action(page,'report');await expect(report(page).getByTestId('guest-review-journey-day-end')).toBeVisible();await report(page).getByTestId('guest-review-back').click();await expect(primary(page)).toBeFocused();
    await expect(page.getByTestId('journey-extra-energy').locator('button')).toHaveCount(2);await expect(page.getByTestId('personal-plan-home-card')).toBeVisible();await expect(page.getByTestId('voice-home-mic')).toBeVisible();await expect(page.locator('[data-account-profile-entry]:visible')).toBeVisible();await expect(page.locator('[data-account-history-entry]:visible')).toBeVisible();
    expect((await rows(page)).filter(row=>row.journeyObservation)).toHaveLength(5);expect(await meals(page)).toHaveLength(3);expect(traffic.api).toEqual([]);expect(traffic.uploads.every(row=>row.user_id===A)).toBe(true);
  });
  test(`account focus ${locale}: honest partial/conflict/later, no-next empty fallback, observation-only report and deletion stale`,async({page,context,baseURL})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale,[sleepPartial,observationRow('pause'),observationRow('continuing',2)]);await start(page,locale,13);
    await count(page,0,9);await expect(indicator(page,'sleep')).toHaveAttribute('data-state','partial');await expect(indicator(page,'afternoon')).toHaveAttribute('data-state','conflict');await expect(indicator(page,'day-end')).toHaveAttribute('data-state','later');
    await expect(focus(page).getByTestId('account-journey-legend')).toContainText(locale==='ar'?'تسجيل جزئي':'Partly recorded');
    await expect(primary(page)).toHaveAttribute('data-action','lunch');await page.getByTestId('journey-mode-express').click();await count(page,0,3);await expect(primary(page)).toHaveAttribute('data-action','report'); // valid partial sleep evidence still belongs to today
    await action(page,'report');await expect(report(page)).toBeVisible();await expect(report(page).locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);await report(page).getByTestId('guest-review-back').click();
    // A real observation-only day is reviewable; no fabricated meal or
    // completed day. A noncooperating newer write must invalidate this click.
    const real=[observationRow('pause')];traffic.remote.set(A,{moments:[],check_ins:real});
    await page.evaluate(({key,rows})=>{localStorage.setItem(key,JSON.stringify(rows));window.dispatchEvent(new Event('rhythm-journal-updated'));},{key:checkKey,rows:real});
    await count(page,1,3);await action(page,'report');await expect(report(page).getByTestId('guest-review-journey-afternoon')).toBeVisible();await expect(report(page).locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);await report(page).getByTestId('guest-review-back').click();await expect(primary(page)).toBeFocused();
    const other=await context.newPage();await start(other,locale,13);await holdLock(other);await action(page,'report');await expect(primary(page)).toBeDisabled();
    traffic.remote.set(A,{moments:[],check_ins:[]});await other.evaluate(key=>localStorage.setItem(key,'[]'),checkKey);await releaseLock(other);
    await expect(notice(page)).toBeVisible();await expect(primary(page)).toHaveAttribute('data-action','afternoon');await noDraft(page);
    await clock(page,1,'2026-01-10');await count(page,0,3);await action(page,'journal');await expect(page.getByTestId('timeline-heading')).toBeVisible();await expect(report(page)).toHaveCount(0);
    expect(await rows(page)).toEqual([]);expect(await meals(page)).toEqual([]);expect(traffic.api).toEqual([]);
  });
  test(`account focus ${locale}: queued phase/mode/route ABA, owner ABA and guest isolation refuse stale action`,async({page,context,baseURL})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale,9);
    const before=await snapshot(page);const other=await context.newPage();await start(other,locale,9);
    await holdLock(other);await action(page,'sleep');await expect(primary(page)).toBeDisabled();await clock(page,12);await releaseLock(other);
    await expect(notice(page)).toBeVisible();await expect(primary(page)).toHaveAttribute('data-action','lunch');await noDraft(page);
    await holdLock(other);await action(page,'lunch');await page.getByTestId('journey-mode-express').click();await count(page,0,3);await page.getByTestId('journey-mode-standard').click();await count(page,0,9);await releaseLock(other);await expect(primary(page)).toBeEnabled();await noDraft(page);
    await holdLock(other);await action(page,'lunch');await page.locator('[data-testid="desktop-moments-nav"]:visible,[data-testid="mobile-moments-nav"]:visible').click();await expect(page.getByTestId('timeline-heading')).toBeVisible();await today(page,locale);await releaseLock(other);await expect(primary(page)).toBeEnabled();await noDraft(page);
    expect(await snapshot(page)).toEqual(before);
    await holdLock(other);await action(page,'lunch');
    // Simulate a noncooperating scope writer replacing generation while the
    // true journal lock is held; old closure must never open an editor.
    await other.evaluate(key=>{const scope=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify({...scope,generation:'synthetic-focus-new-generation'}));},scopeKey);await releaseLock(other);
    await noDraft(page);expect(await snapshot(page)).toEqual(before);
    // Reload for the new verified scope, then exercise actual owner/guest ABA.
    await page.reload();await expect(hub(page)).toBeVisible();await logout(page,locale);await expect(focus(page)).toHaveCount(0);await expect(page.getByTestId('guest-journey-continue')).toBeVisible();
    await login(page,locale,B);await expect(focus(page)).toBeVisible();await count(page,0,9);await logout(page,locale);await login(page,locale,A);await expect(focus(page)).toBeVisible();await count(page,0,9);await noDraft(page);
    expect(traffic.api).toEqual([]);expect(traffic.uploads.every(row=>row.moments.length===0&&row.check_ins.length===0)).toBe(true);
  });
}
