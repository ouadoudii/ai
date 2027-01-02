import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC',serviceWorkers:'block'});
const A='synthetic-history-alpha', B='synthetic-history-beta', date='2026-01-09';
const checkKey='nimmapp_checkins_v2', mealsKey='nimmapp_moments_v2', scopeKey='nimmapp_journal_scope_v1';
type Locale='ar'|'en';
type Stored=DailyCheckIn|{id:string;__momentDeletedAt:string};
type Upload={user_id:string;moments:FoodMoment[];check_ins:Stored[]};
const session=(id:string)=>({user:{id,email:`${id}@example.invalid`},access_token:`synthetic-${id}`,refresh_token:`synthetic-refresh-${id}`,expires_at:4102444800});
const intro=(id:string)=>({summary:`Test profile ${id}`,priorities:[],preferences:[],rawIntro:`Test profile ${id}`,confirmedAt:1,firstPlan:{title:`Test profile ${id}`,rationale:'',firstStep:'Test plan',focusAreas:[],phase:'midday'}});
const c={en:{account:'Open account',signout:'Sign out',signin:'Sign in',email:'Email address',password:'Password',guest:/Log your first meal/,today:'Today',save:'Save answers',saveMeal:'Save meal',wake:'Refreshed',normal:'As usual',energy:/^3 ·/,high:/^4 ·/,remove:'Remove my answer',close:'Close',disclosure:'Your photo is saved in your journal and may sync to your account. It is not automatically analyzed.'},ar:{account:'فتح الحساب',signout:'تسجيل الخروج',signin:'تسجيل الدخول',email:'البريد الإلكتروني',password:'كلمة المرور',guest:/سجّل أول وجبة/,today:'اليوم',save:'احفظ الإجابات',saveMeal:'احفظ الوجبة',wake:'منتعش',normal:'عادي',energy:/^3 ·|^٣ ·/,high:/^4 ·|^٤ ·/,remove:'احذف إجابتي',close:'إغلاق',disclosure:'تُحفظ صورتك في يومياتك وقد تتم مزامنتها مع حسابك. ولا تُحلَّل تلقائياً.'}} as const;
async function setup(context:BrowserContext,baseURL:string,locale:Locale,initial:DailyCheckIn[]=[],initialMeals:FoodMoment[]=[]){
  const uploads:Upload[]=[], api:unknown[]=[], apiRequests:{method:string;path:string;body:string|null}[]=[];

  await context.route('**/*',async route=>{
    const req=route.request(),url=req.url();
    if(url.startsWith(`${baseURL}/api/`)){api.push(req.postData());apiRequests.push({method:req.method(),path:new URL(url).pathname,body:req.postData()});return route.fulfill({status:200,json:{}});}
    if(url.startsWith(baseURL))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:session(req.postDataJSON().email.startsWith(A)?A:B)});
    if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});
    if(url.includes('/rest/v1/cary_memory')){if(req.method()==='POST')uploads.push(req.postDataJSON() as Upload);return route.abort();}
    if(url.includes('/rest/v1/ux_events'))return route.fulfill({status:201,body:''});
    return route.abort();
  });
  await context.addInitScript(({a,b,s,pa,pb,locale,initial,initialMeals,scopeKey,checkKey,mealsKey})=>{
    if(localStorage.getItem(scopeKey))return;
    localStorage.setItem('rhythm_ui_language_v2',locale);localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    localStorage.setItem('cary_access_mode_v1','account');localStorage.setItem('cary_auth_session_v1',JSON.stringify(s));localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-history-a',mode:'account',accountId:a}));
    localStorage.setItem(`rhythm_intro_profile_v2:account:${a}`,JSON.stringify(pa));localStorage.setItem(`rhythm_intro_profile_v2:account:${b}`,JSON.stringify(pb));
    localStorage.setItem(checkKey,JSON.stringify(initial));localStorage.setItem(mealsKey,JSON.stringify(initialMeals));sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{a:A,b:B,s:session(A),pa:intro(A),pb:intro(B),locale,initial,initialMeals,scopeKey,checkKey,mealsKey});
  return {uploads,api,apiRequests};
}
async function start(page:Page,locale:Locale,hour=9){await page.clock.setFixedTime(new Date(`${date}T${String(hour).padStart(2,'0')}:00:00Z`));await page.goto('/');await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${A}@example.invalid`);await expect(page.getByTestId('account-day-hub')).toBeVisible();}
const rawMeal=(id:string,date:string):FoodMoment=>({id,date,createdAt:Date.parse(date+'T09:00:00Z'),category:'breakfast',time:'09:00',title:'Shakshuka',label:'Meal',imageUrl:'',location:'',tags:[],mealSelection:{kind:'catalog',id:'shakshuka'}});
const observationRow=(date:string,suffix='1'):DailyCheckIn=>({id:`account-journey:${date}:afternoon:10000000-0000-4000-8000-00000000000${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:Date.parse(date+'T12:00:00Z'),wellbeing:{},journeyObservation:{moment:'afternoon',answer:'pause',recordedAt:Date.parse(date+'T12:00:00Z')}});
const sleepRow=(date:string,fields:NonNullable<DailyCheckIn['sleep']>={durationHours:7}):DailyCheckIn=>({id:`account-visual-checkin:${date}:morning:10000000-0000-4000-8000-000000000009`,date,time:'',timeOfDay:'morning',createdAt:Date.parse(date+'T09:00:00Z'),sleep:fields,wellbeing:{},visualObservedAt:Object.fromEntries(Object.keys(fields).map(k=>[`sleep.${k}`,Date.parse(date+'T09:00:00Z')]))});
const history=(page:Page)=>page.getByTestId('account-history');
const report=(page:Page)=>history(page).getByTestId('account-day-report');
const picker=(page:Page)=>history(page).getByTestId('guest-review-date');
const openPicker=(page:Page)=>history(page).getByTestId('guest-review-open');
const card=(page:Page,date:string)=>history(page).getByTestId(`guest-history-card-${date}`);
const openCalendar=async(page:Page)=>page.locator('[data-account-history-entry]:visible').click();
const today=async(page:Page)=>page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:/^(Today|اليوم)$/}).click();
const raw=(page:Page)=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[mealsKey,checkKey]);
const seed=()=>[8,7,6,5,4,3].map(n=>rawMeal('day-'+n,'2026-01-0'+n));
const checks=[observationRow('2026-01-01'),sleepRow('2026-01-02')];
async function choose(page:Page,date:string){await picker(page).selectOption(date);await openPicker(page).click();await expect(report(page)).toHaveAttribute('data-history-date',date);await expect(report(page).getByTestId('guest-review-heading')).toBeFocused();}
async function hold(page:Page){await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseHistoryInspector:()=>void}).__releaseHistoryInspector=release;});});}));}
async function waiting(page:Page){await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);}
async function settled(page:Page){await expect.poll(()=>page.evaluate(async()=>{const locks=await navigator.locks.query();return [...(locks.pending??[]),...(locks.held??[])].filter(x=>x.name==='rhythm-device-journal-v1').length;})).toBe(0);}
async function release(page:Page){await page.evaluate(()=>(window as unknown as {__releaseHistoryInspector:()=>void}).__releaseHistoryInspector());}
for(const locale of ['ar','en'] as const){
  test(`history inspector ${locale}: persistent single picker and direct recorded date switches with responsive geometry`,async({page,context,baseURL,isMobile})=>{
    const traffic=await setup(context,baseURL!,locale,checks,seed());await start(page,locale,12);const before=await raw(page);await openCalendar(page);
    await expect(picker(page)).toHaveValue('');await expect(openPicker(page)).toBeDisabled();await expect(report(page)).toHaveCount(0);await expect(history(page).locator('[data-testid^="guest-history-card-"]')).toHaveCount(5);
    await card(page,'2026-01-08').click();await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');await expect(picker(page)).toHaveValue('2026-01-08');
    for(const width of (isMobile?[320,390]:[768,1440])){
      await page.setViewportSize({width,height:900});await expect(picker(page)).toHaveCount(1);await expect(picker(page)).toBeVisible();await expect(openPicker(page)).toBeVisible();await expect(report(page)).toBeVisible();
      const p=(await history(page).getByTestId('guest-review-picker').boundingBox())!,r=(await report(page).boundingBox())!;
      if(width>=1280){expect(p.x+p.width<=r.x||r.x+r.width<=p.x).toBe(true);expect(Math.abs(p.y-r.y)).toBeLessThan(3);await expect(card(page,'2026-01-08')).toHaveAttribute('aria-current','date');}
      else{expect(p.y+p.height<=r.y).toBe(true);if(width<768)await expect(card(page,'2026-01-08')).toBeHidden();}
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for(const control of [picker(page),openPicker(page)]){const box=(await control.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);}
      const clipping=await history(page).locator('[data-testid="guest-review-picker"],[data-testid="guest-history-cards"]:visible,[data-testid="account-day-report"]').evaluateAll(sections=>sections.flatMap(section=>{const box=section.getBoundingClientRect(),walker=document.createTreeWalker(section,NodeFilter.SHOW_TEXT);let node:Node|null;const bad=[];while((node=walker.nextNode())){if(!node.textContent?.trim()||node.parentElement?.closest('select'))continue;const range=document.createRange();range.selectNodeContents(node);for(const r of range.getClientRects())if(r.width&&r.height&&(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1))bad.push(node.textContent)}return bad}));expect(clipping).toEqual([]);
    }
    await picker(page).selectOption('2026-01-01');await picker(page).focus();await page.keyboard.press('Tab');await expect(openPicker(page)).toBeFocused();await expect(openPicker(page)).toHaveCSS('outline-style','solid');await page.keyboard.press('Enter');await expect(report(page)).toHaveAttribute('data-history-date','2026-01-01');await expect(report(page).getByTestId('guest-review-heading')).toBeFocused();await expect(report(page).getByTestId('guest-review-journey-afternoon')).toBeVisible();await expect(picker(page)).toHaveValue('2026-01-01');
    await choose(page,'2026-01-02');await expect(report(page).getByText(locale==='ar'?'7 ساعات':'7 hours',{exact:true})).toBeVisible();
    if(!isMobile){await card(page,'2026-01-07').click();await expect(report(page)).toHaveAttribute('data-history-date','2026-01-07');await expect(picker(page)).toHaveValue('2026-01-07');await expect(card(page,'2026-01-07')).toHaveAttribute('aria-current','date');}
    await report(page).getByTestId('guest-review-back').click();if(!isMobile)await expect(card(page,'2026-01-07')).toBeFocused();else await expect(openPicker(page)).toBeFocused();await expect(report(page)).toHaveCount(0);
    expect(await raw(page)).toEqual(before);expect(traffic.api).toEqual([]);expect(traffic.uploads).toEqual([]);
  });
  test(`history inspector ${locale}: draft choice survives refresh, deep link synchronizes and ordinary calendar stays blank`,async({page,context,baseURL})=>{
    const initial=seed();const traffic=await setup(context,baseURL!,locale,checks,initial);await start(page,locale,12);await page.locator('[data-testid="desktop-discoveries-nav"]:visible,[data-testid="mobile-discoveries-nav"]:visible').click();await page.getByTestId('account-insights-latest-day').click();await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');await expect(picker(page)).toHaveValue('2026-01-08');
    await picker(page).selectOption('2026-01-01');await page.evaluate(()=>window.dispatchEvent(new Event('rhythm-journal-saved')));await expect(picker(page)).toHaveValue('2026-01-01');await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');
    await openPicker(page).click();await expect(report(page)).toHaveAttribute('data-history-date','2026-01-01');await expect(report(page).getByTestId('guest-review-heading')).toBeFocused();
    await today(page);await openCalendar(page);await expect(picker(page)).toHaveValue('');await expect(report(page)).toHaveCount(0);expect(await raw(page)).toEqual([JSON.stringify(initial),JSON.stringify(checks)]);expect(traffic.api).toEqual([]);expect(traffic.uploads).toEqual([]);
  });
  test(`history inspector ${locale}: queued date removal and rapid exact switch do not substitute a different day`,async({page,context,baseURL})=>{
    const initial=seed();const traffic=await setup(context,baseURL!,locale,checks,initial);await start(page,locale,12);await openCalendar(page);await choose(page,'2026-01-08');await hold(page);await picker(page).selectOption('2026-01-07');await openPicker(page).click();await waiting(page);
    await picker(page).selectOption('2026-01-06');await openPicker(page).click();await release(page);await expect(report(page)).toHaveAttribute('data-history-date','2026-01-06');await expect(picker(page)).toHaveValue('2026-01-06');await hold(page);await picker(page).selectOption('2026-01-07');await openPicker(page).click();await waiting(page);
    const remaining=initial.filter(row=>row.date!=='2026-01-07');await page.evaluate(({mealsKey,remaining})=>localStorage.setItem(mealsKey,JSON.stringify(remaining)),{mealsKey,remaining});await release(page);await expect(history(page).getByTestId('account-history-notice')).toBeVisible();await expect(report(page)).toHaveCount(0);await expect(picker(page)).toHaveValue('');await expect(picker(page)).toBeFocused();expect(await raw(page)).toEqual([JSON.stringify(remaining),JSON.stringify(checks)]);expect(traffic.api).toEqual([]);expect(traffic.uploads).toEqual([]);
  });
  test(`history inspector ${locale}: real detail/editor focus, modal denies stale direct date and second-meal clicks`,async({page,context,baseURL})=>{
    const initial=seed();const traffic=await setup(context,baseURL!,locale,checks,initial);await start(page,locale,12);await openCalendar(page);await choose(page,'2026-01-08');const trigger=report(page).getByTestId('guest-review-meal-day-8');await trigger.click();await expect(page.getByTestId('moment-detail-modal')).toBeVisible();
    await hold(page);await page.evaluate(()=>{const choice=document.querySelector<HTMLSelectElement>('[data-testid="guest-review-date"]')!;Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')?.set?.call(choice,'2026-01-07');choice.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector<HTMLButtonElement>('[data-testid="guest-review-open"]')!.click();document.querySelector<HTMLButtonElement>('[data-testid="guest-review-meal-day-8"]')!.click();});expect(await page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(false);await release(page);await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();await trigger.click();await page.getByTestId('moment-detail-modal').getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();await choose(page,'2026-01-07');expect(await raw(page)).toEqual([JSON.stringify(initial),JSON.stringify(checks)]);expect(traffic.api).toEqual([]);expect(traffic.uploads).toEqual([]);
  });
  test(`history inspector ${locale}: pending direct switch cannot survive route ABA or malformed same-owner credential`,async({page,context,baseURL})=>{
    const initial=seed();const traffic=await setup(context,baseURL!,locale,checks,initial);await start(page,locale,12);await openCalendar(page);await choose(page,'2026-01-08');await hold(page);await picker(page).selectOption('2026-01-07');await openPicker(page).click();await waiting(page);await today(page);await openCalendar(page);await release(page);await expect(picker(page)).toHaveValue('');await expect(report(page)).toHaveCount(0);
    await choose(page,'2026-01-08');await hold(page);await picker(page).selectOption('2026-01-06');await openPicker(page).click();await waiting(page);await page.evaluate(()=>{const key='cary_auth_session_v1',bad=JSON.parse(localStorage.getItem(key)!);delete bad.refresh_token;localStorage.setItem(key,JSON.stringify(bad));window.dispatchEvent(new StorageEvent('storage',{key}));});await release(page);await expect(history(page)).toHaveCount(0);await expect(report(page)).toHaveCount(0);expect(await raw(page)).toEqual([JSON.stringify(initial),JSON.stringify(checks)]);expect(traffic.api).toEqual([]);expect(traffic.uploads).toEqual([]);
  });
  test(`history inspector ${locale}: real editor opening and closing revokes a queued date and meal action`,async({page,context,baseURL})=>{
    const initial=seed();const traffic=await setup(context,baseURL!,locale,checks,initial);await start(page,locale,12);await openCalendar(page);await choose(page,'2026-01-08');
    const capture=page.locator('[data-testid="desktop-capture-button"]:visible,[data-testid="primary-capture-button"]:visible');
    const openEditor=async()=>{await capture.click();await page.locator('[aria-labelledby="capture-choice-title"]').locator('[data-capture-method="text"]').click();await expect(page.locator('[aria-labelledby="meal-editor-title"]')).toBeVisible();};
    await hold(page);await picker(page).selectOption('2026-01-07');await openPicker(page).click();await waiting(page);await openEditor();await page.keyboard.press('Escape');await expect(page.locator('[aria-labelledby="meal-editor-title"]')).toHaveCount(0);await release(page);await settled(page);await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');await expect(picker(page)).toHaveValue('2026-01-07');
    await hold(page);await report(page).getByTestId('guest-review-meal-day-8').click();await waiting(page);await openEditor();await release(page);await settled(page);await expect(page.locator('[aria-labelledby="meal-editor-title"]')).toBeVisible();await expect(page.getByTestId('moment-detail-modal')).toHaveCount(0);await page.keyboard.press('Escape');await expect(page.locator('[aria-labelledby="meal-editor-title"]')).toHaveCount(0);await choose(page,'2026-01-07');
    expect(await raw(page)).toEqual([JSON.stringify(initial),JSON.stringify(checks)]);expect(traffic.apiRequests).toEqual([{method:'GET',path:'/api/locale',body:null},{method:'GET',path:'/api/locale',body:null}]);expect(traffic.uploads).toEqual([]);
  });
  test(`history inspector ${locale}: no dates invented, native owner generation ABA denies queued switch`,async({page,context,baseURL})=>{
    const initial=[rawMeal('future','2026-01-10'),rawMeal('dup','2026-01-05'),rawMeal('dup','2026-01-06'),{...rawMeal('blank','2026-01-04'),title:''}];const traffic=await setup(context,baseURL!,locale,[],initial);await start(page,locale,12);await openCalendar(page);await expect(history(page).getByTestId('account-history-empty')).toBeVisible();await expect(picker(page)).toHaveCount(0);await expect(report(page)).toHaveCount(0);
    const valid=seed();await page.evaluate(({mealsKey,checkKey,valid,checks})=>{localStorage.setItem(mealsKey,JSON.stringify(valid));localStorage.setItem(checkKey,JSON.stringify(checks));window.dispatchEvent(new Event('rhythm-journal-updated'));},{mealsKey,checkKey,valid,checks});await choose(page,'2026-01-08');const other=await context.newPage();await start(other,locale,12);await hold(page);await picker(page).selectOption('2026-01-07');await openPicker(page).click();await waiting(page);
    await other.evaluate(({scopeKey,B})=>localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-inspector-foreign',mode:'account',accountId:B})),{scopeKey,B});await expect(history(page)).toHaveCount(0);await other.evaluate(({scopeKey,A})=>localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-inspector-replacement',mode:'account',accountId:A})),{scopeKey,A});await release(page);await expect(history(page)).toHaveCount(0);await expect(report(page)).toHaveCount(0);expect(await raw(page)).toEqual([JSON.stringify(valid),JSON.stringify(checks)]);expect(traffic.api).toEqual([]);expect(traffic.uploads).toEqual([]);
  });

}
