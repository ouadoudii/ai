import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const A='synthetic-history-alpha', B='synthetic-history-beta', date='2026-01-09';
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
    localStorage.setItem('cary_access_mode_v1','account');localStorage.setItem('cary_auth_session_v1',JSON.stringify(s));localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-history-a',mode:'account',accountId:a}));
    localStorage.setItem(`rhythm_intro_profile_v2:account:${a}`,JSON.stringify(pa));localStorage.setItem(`rhythm_intro_profile_v2:account:${b}`,JSON.stringify(pb));
    localStorage.setItem(checkKey,JSON.stringify(initial));localStorage.setItem(mealsKey,JSON.stringify(initialMeals));sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{a:A,b:B,s:session(A),pa:intro(A),pb:intro(B),locale,initial,initialMeals,scopeKey,checkKey,mealsKey});
  return {uploads,remote,api,apiRequests};
}
async function start(page:Page,locale:Locale,hour=9){await page.clock.setFixedTime(new Date(`${date}T${String(hour).padStart(2,'0')}:00:00Z`));await page.goto('/');await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${A}@example.invalid`);await expect(hub(page)).toBeVisible();}
const entry=(page:Page)=>page.locator('[data-account-history-entry]:visible');
const history=(page:Page)=>page.getByTestId('account-history');
const report=(page:Page)=>history(page).getByTestId('account-day-report');
const card=(page:Page,date:string)=>history(page).getByTestId(`guest-history-card-${date}`);
const picker=(page:Page)=>history(page).getByTestId('guest-review-date');
const openPicker=(page:Page)=>history(page).getByTestId('guest-review-open');
const detail=(page:Page)=>page.getByTestId('moment-detail-modal');
const rawMeal=(id:string,date:string):FoodMoment=>({id,date,createdAt:Date.parse(date+'T09:00:00Z'),category:'breakfast',time:'09:00',title:'Shakshuka',label:'Meal',imageUrl:'',location:'',tags:[],mealSelection:{kind:'catalog',id:'shakshuka'}});
const observationRow=(date:string,suffix='1'):DailyCheckIn=>({id:`account-journey:${date}:afternoon:10000000-0000-4000-8000-00000000000${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:Date.parse(date+'T12:00:00Z'),wellbeing:{},journeyObservation:{moment:'afternoon',answer:'pause',recordedAt:Date.parse(date+'T12:00:00Z')}});
const sleepRow=(date:string):DailyCheckIn=>({id:`account-visual-checkin:${date}:morning:10000000-0000-4000-8000-000000000009`,date,time:'',timeOfDay:'morning',createdAt:Date.parse(date+'T09:00:00Z'),sleep:{durationHours:7,wakeFeeling:'refreshed'},wellbeing:{},visualObservedAt:{'sleep.durationHours':Date.parse(date+'T09:00:00Z'),'sleep.wakeFeeling':Date.parse(date+'T09:00:00Z')}});
const seed=()=>[8,7,6,5,4,3].map(n=>rawMeal('current-'+n,'2026-01-0'+n));
async function open(page:Page){await expect(entry(page)).toBeVisible();await entry(page).focus();await page.keyboard.press('Enter');await expect(history(page)).toBeVisible();await expect(history(page).getByTestId('account-history-heading')).toBeFocused();}
async function choose(page:Page,day:string){await picker(page).selectOption(day);await openPicker(page).click();await expect(report(page)).toHaveAttribute('data-history-date',day);}
async function logout(page:Page,locale:Locale){await page.getByRole('button',{name:c[locale].account}).click();await page.getByRole('button',{name:c[locale].signout,exact:true}).click();await page.getByRole('button',{name:c[locale].guest}).click();await expect(meal(page)).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByTestId('guest-day-hub')).toBeVisible();}
async function login(page:Page,locale:Locale,id:string){await page.getByRole('button',{name:c[locale].account}).click();await page.getByRole('button',{name:new RegExp(`^${c[locale].signin}`)}).click();await page.getByLabel(c[locale].email).fill(`${id}@example.invalid`);await page.getByLabel(c[locale].password).fill('synthetic-password');await page.getByRole('button',{name:c[locale].signin,exact:true}).click();await expect(page.getByRole('button',{name:c[locale].account})).toContainText(`${id}@example.invalid`);await expect(hub(page)).toBeVisible();}
for(const locale of ['ar','en'] as const){
  test(`history ${locale}: dedicated date picker, five recent cards, observation-only and exact old-day focus`,async({page,context,baseURL,isMobile})=>{
    const initial=seed();const traffic=await setup(context,baseURL!,locale,[observationRow('2026-01-01'),sleepRow('2026-01-02')],initial);
    await start(page,locale,12);const before=await snapshot(page);await open(page);
    await expect(page.locator('[aria-current="page"]:visible')).toHaveCount(1);await expect(entry(page)).toHaveAttribute('aria-current','page');
    await expect(history(page).locator('[data-testid^="guest-history-card-"]')).toHaveCount(5);
    await expect(picker(page).locator('option')).toHaveCount(9);await expect(openPicker(page)).toBeDisabled();
    if(isMobile)await page.setViewportSize({width:320,height:800});else await page.setViewportSize({width:768,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(isMobile?320:768);
    if(isMobile){
      const languageBox=await page.locator('[data-testid="ui-language-choice"]:visible').boundingBox();
      const accountBox=await page.getByRole('button',{name:c[locale].account}).boundingBox();
      expect(languageBox&&accountBox&&(languageBox.x+languageBox.width<=accountBox.x||accountBox.x+accountBox.width<=languageBox.x)).toBe(true);
      await expect(page.getByRole('button',{name:c[locale].account})).toHaveAttribute('title',`${A}@example.invalid`);
    }
    await choose(page,'2026-01-01');await expect(report(page).getByTestId('guest-review-journey-afternoon')).toBeVisible();await expect(report(page).locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);await expect(report(page).getByTestId('guest-review-heading')).toBeFocused();
    await report(page).getByTestId('guest-review-back').click();await expect(openPicker(page)).toBeFocused();await expect(picker(page)).toHaveValue('2026-01-01');
    await card(page,'2026-01-08').click();await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');await report(page).getByTestId('guest-review-back').click();await expect(card(page,'2026-01-08')).toBeFocused();
    await choose(page,'2026-01-02');await expect(report(page).getByText(locale==='ar'?'منتعش':'Refreshed',{exact:true})).toBeVisible();await report(page).getByTestId('guest-review-back').click();await choose(page,'2026-01-03');await page.locator('[data-testid="ui-language-choice"]:visible').getByRole('button',{name:locale==='ar'?'English':'العربية',exact:true}).click();await expect(report(page)).toHaveAttribute('data-history-date','2026-01-03');await page.locator('[data-testid="ui-language-choice"]:visible').getByRole('button',{name:locale==='ar'?'العربية':'English',exact:true}).click();await clock(page,0,'2026-01-10');await expect(report(page)).toHaveAttribute('data-history-date','2026-01-03');
    expect(await snapshot(page)).toEqual(before);expect(traffic.apiRequests.filter(req=>!(req.method==='GET'&&req.path==='/api/locale'&&req.body===null))).toEqual([]);
    await context.setOffline(true);await report(page).getByTestId('guest-review-back').click();await choose(page,'2026-01-01');await expect(report(page).getByTestId('guest-review-journey-afternoon')).toBeVisible();
    await context.setOffline(false);await page.reload();await open(page);await expect(report(page)).toHaveCount(0);await expect(picker(page)).toHaveValue('');
    await page.locator('[data-account-profile-entry]:visible').click();await expect(page.getByTestId('account-profile-review')).toBeVisible();await page.locator('[data-testid="desktop-moments-nav"]:visible,[data-testid="mobile-moments-nav"]:visible').click();await expect(page.getByTestId('timeline-heading')).toBeVisible();
    await expect(history(page)).toHaveCount(0);
  });
  test(`history ${locale}: exact meal detail edit/delete/repeat and deleted day fallback`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale,[],seed());await start(page,locale,12);await open(page);
    await card(page,'2026-01-08').click();const trigger=report(page).getByTestId('guest-review-meal-current-8');await trigger.click();await expect(detail(page)).toBeVisible();
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
    await trigger.click();await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();await expect(meal(page)).toBeVisible();
    await meal(page).getByTestId('visual-dish-falafel-plate').click();await meal(page).getByRole('button',{name:c[locale].saveMeal,exact:true}).click();await expect(meal(page)).toHaveCount(0);
    await expect(report(page)).toHaveAttribute('data-history-date','2026-01-08');await expect(trigger).toBeFocused();expect((await meals(page)).find(row=>row.id==='current-8')?.mealSelection).toEqual({kind:'catalog',id:'falafel-plate'});
    await trigger.click();page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();await expect(detail(page)).toHaveCount(0);await expect(report(page)).toHaveCount(0);await expect(history(page).getByTestId('account-history-notice')).toBeVisible();await expect(card(page,'2026-01-08')).toHaveCount(0);await expect(picker(page)).toHaveValue('');await expect(picker(page)).toBeFocused();
    await card(page,'2026-01-07').click();await report(page).getByTestId('guest-review-meal-current-7').click();await detail(page).getByTestId('moment-detail-repeat').click();await expect(hub(page)).toBeVisible();expect((await meals(page)).filter(m=>m.date===date)).toHaveLength(1);
    expect(traffic.api).toEqual([]);
  });
  test(`history ${locale}: a queued date cannot open after the selected durable day disappears`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale,[],seed());await start(page,locale,12);await open(page);
    const other=await context.newPage();await start(other,locale,12);
    await card(page,'2026-01-08').click();await report(page).getByTestId('guest-review-meal-current-8').click();await expect(detail(page)).toBeVisible();
    // Same owner changes the exact meal preimage. A stale report detail cannot
    // edit/repeat/delete that revised row or overwrite it.
    const changed={...seed()[0],title:'Newer history row',mealSelection:{kind:'catalog' as const,id:'falafel-plate'}};
    traffic.remote.set(A,{moments:[changed,...seed().slice(1)],check_ins:[]});
    await other.evaluate(({key,row})=>{const rows=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify(rows.map((old:{id:string})=>old.id===row.id?row:old)))},{key:mealsKey,row:changed});
    await expect.poll(async()=> (await meals(page)).find(row=>row.id===changed.id)?.title).toBe(changed.title);
    await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    await expect(detail(page).getByRole('alert')).toBeVisible();await expect(meal(page)).toHaveCount(0);expect((await meals(page)).find(row=>row.id===changed.id)).toEqual(changed);
    await page.keyboard.press('Escape');await report(page).getByTestId('guest-review-back').click();
    await other.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseHistoryLock:()=>void}).__releaseHistoryLock=release})})}));
    await card(page,'2026-01-08').click();await page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:c[locale].today,exact:true}).click();
    await expect(hub(page)).toBeVisible();await open(page);
    await other.evaluate(()=>{(window as unknown as {__releaseHistoryLock:()=>void}).__releaseHistoryLock()});
    await expect(card(page,'2026-01-08')).toBeVisible();await expect(report(page)).toHaveCount(0);
    await other.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseHistoryLock:()=>void}).__releaseHistoryLock=release})})}));
    await card(page,'2026-01-08').click();await expect(report(page)).toHaveCount(0);
    // Simulate a noncooperating storage writer changing durable bytes before the
    // queued read acquires the same owner lock. Do not send to any real service.
    traffic.remote.set(A,{moments:seed().slice(1),check_ins:[]});
    await other.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k)!);localStorage.setItem(k,JSON.stringify(rows.filter((row:{id:string})=>row.id!=='current-8')));(window as unknown as {__releaseHistoryLock:()=>void}).__releaseHistoryLock()},mealsKey);
    await expect(history(page).getByTestId('account-history-notice')).toBeVisible();await expect(report(page)).toHaveCount(0);await expect(card(page,'2026-01-08')).toHaveCount(0);expect(traffic.api).toEqual([]);
  });

  test(`history ${locale}: empty, cross-owner ABA, corrupt durable bytes and existing guest unaffected`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale,[observationRow('2026-01-01')],seed());await start(page,locale,12);await open(page);await choose(page,'2026-01-01');
    const other=await context.newPage();await start(other,locale,12);await logout(other,locale);await expect(entry(other)).toHaveCount(0);await expect(history(other)).toHaveCount(0);await login(other,locale,B);await open(other);await expect(history(other).getByTestId('account-history-empty')).toBeVisible();await expect(history(page)).toHaveCount(0);
    await logout(other,locale);await login(other,locale,A);await open(other);await choose(other,'2026-01-01');await expect(report(other).getByTestId('guest-review-journey-afternoon')).toBeVisible();
    await other.evaluate(k=>{localStorage.setItem(k,'{broken');window.dispatchEvent(new StorageEvent('storage',{key:k,newValue:'{broken'}));},mealsKey);
    await expect(history(other).getByTestId('account-history-recovery')).toBeVisible();await expect(report(other)).toHaveCount(0);expect(await other.evaluate(k=>localStorage.getItem(k),mealsKey)).toBe('{broken');expect(traffic.api).toEqual([]);
  });
}
