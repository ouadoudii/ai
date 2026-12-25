import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC'});
const A='synthetic-day-alpha', B='synthetic-day-beta', date='2026-01-09';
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
    localStorage.setItem('cary_access_mode_v1','account');localStorage.setItem('cary_auth_session_v1',JSON.stringify(s));localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-day-a',mode:'account',accountId:a}));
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

for(const locale of ['ar','en'] as const){
  test(`account ${locale}: primary journey 9/3, real nine entries and extra energy, observation-only dated report, profile and Voice`,async({page,context,baseURL,isMobile})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale);await expectMode(page,'standard');
    await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);await expect(page.getByTestId('account-today-report')).toHaveCount(0);
    const before=await snapshot(page);
    for(const width of isMobile?[320,390]:[1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);expect((await select(page,'sleep').boundingBox())!.height).toBeGreaterThanOrEqual(44);}
    await page.getByTestId('journey-mode-express').focus();await page.keyboard.press('Enter');await expectMode(page,'express');
    await page.getByTestId('guest-journey-skip').click();await today(page,locale);await expectMode(page,'express');expect(await snapshot(page)).toEqual(before);
    await page.getByTestId('journey-mode-standard').click();await expectMode(page,'standard');
    await select(page,'morning-focus').focus();await page.keyboard.press('Enter');await observation(page).getByTestId('journey-answer-focused').click();await page.keyboard.press('Escape');await expect(select(page,'morning-focus')).toBeFocused();expect(await snapshot(page)).toEqual(before);
    await observe(page,'morning-focus','focused');
    await page.getByTestId('account-today-report').click();await expect(page.getByTestId('account-day-report')).toBeVisible();await expect(page.getByTestId('guest-review-journey-morning-focus')).toBeVisible();await expect(page.locator('[data-testid^="guest-review-meal-"]')).toHaveCount(0);
    await page.getByTestId('guest-review-back').click();await expect(page.getByTestId('account-today-report')).toBeFocused();
    await select(page,'sleep').click();await expect(check(page).getByTestId('visual-energy-check-in')).toHaveCount(0);await check(page).getByRole('combobox').selectOption('7');await check(page).getByRole('button',{name:c[locale].wake,exact:true}).click();await saveCheck(page,locale);
    await photo(page,locale,'breakfast','shakshuka');
    await clock(page,12);await expect(journey(page)).toHaveAttribute('data-journey-phase','midday');await photo(page,locale,'lunch','falafel-plate');await observe(page,'afternoon','want-coffee');
    await select(page,'midday').click();await check(page).getByRole('button',{name:c[locale].energy}).click();await saveCheck(page,locale);
    await clock(page,20);await expect(journey(page)).toHaveAttribute('data-journey-phase','evening');await observe(page,'homecoming','hungry');await photo(page,locale,'dinner','shakshuka');await observe(page,'evening-routine','ate-snack');await observe(page,'day-end','satisfied');
    await select(page,'evening').click();await check(page).getByRole('button',{name:c[locale].high}).click();await saveCheck(page,locale);
    const all=await rows(page), recorded=await meals(page);expect(all).toHaveLength(8);expect(recorded.map(row=>row.category).sort()).toEqual(['breakfast','dinner','lunch']);expect(all.filter(row=>row.journeyObservation)).toHaveLength(5);expect(all.filter(row=>row.journeyObservation).every(row=>Object.keys(row.wellbeing).length===0)).toBe(true);
    expect(all.every(row=>row.id.startsWith('account-')&&row.date===date)).toBe(true);expect(all.find(row=>row.timeOfDay==='morning'&&row.sleep)?.sleep).toEqual({durationHours:7,wakeFeeling:'refreshed'});
    for(const id of ['sleep','breakfast','morning-focus','lunch','afternoon','homecoming','dinner','evening-routine','day-end','midday','evening'])await expect(state(page,id)).toHaveAttribute('data-state','recorded');
    await waitCloud(traffic,items=>all.every(row=>items.some(item=>item.id===row.id&&!('__momentDeletedAt' in item))));await expect.poll(()=>traffic.remote.get(A)?.moments.length).toBe(3);
    expect(traffic.uploads.every(u=>u.user_id===A)).toBe(true);expect(traffic.api).toEqual([]);
    await page.getByTestId('journey-mode-express').click();await expectMode(page,'express');await page.reload();await expectMode(page,'standard');expect((await rows(page)).sort((a,b)=>a.id.localeCompare(b.id))).toEqual([...all].sort((a,b)=>a.id.localeCompare(b.id)));
    await expect(page.getByTestId('personal-plan-home-card')).toBeVisible();await page.getByTestId('voice-home-mic').click();await expect(page.locator('[aria-labelledby="voice-capture-title"]')).toBeVisible();await page.keyboard.press('Escape');
    await page.getByTestId('account-today-report').click();await expect(page.getByTestId('account-day-report')).toBeVisible();await expect(page.getByTestId('guest-review-journey').locator('dl > div')).toHaveCount(5);await expect(page.locator('[data-testid^="guest-review-meal-"]')).toHaveCount(3);
    await page.getByTestId(`guest-review-meal-${recorded[0].id}`).click();await expect(page.getByTestId('moment-detail-modal')).toBeVisible();await page.keyboard.press('Escape');
    await page.getByTestId('guest-review-back').click();await clock(page,9,'2026-01-10');await expect(page.getByTestId('account-today-report')).toHaveCount(0);
    await page.getByTestId('today-account-journal').click();await expect(page.getByTestId('timeline-heading')).toBeVisible();await page.getByTestId(`guest-history-card-${date}`).click();await expect(page.getByTestId('account-day-report')).toBeVisible();await expect(page.getByTestId('guest-review-journey').locator('dl > div')).toHaveCount(5);
  });

  test(`account ${locale}: immutable observation, sleep and energy clear/re-record survive real mocked cloud tombstones`,async({page,context,baseURL})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale,12);
    await observe(page,'afternoon','pause');const first=(await rows(page))[0];await waitCloud(traffic,items=>items.some(item=>item.id===first.id&&!('__momentDeletedAt' in item)));
    await observe(page,'afternoon','want-coffee');const replacement=(await rows(page))[0];expect(replacement.id).not.toBe(first.id);await waitCloud(traffic,items=>items.some(item=>isDead(item,first.id))&&items.some(item=>item.id===replacement.id));
    await observe(page,'afternoon','remove');await waitCloud(traffic,items=>items.some(item=>isDead(item,replacement.id)));await expect(state(page,'afternoon')).toHaveAttribute('data-state','not-recorded');
    await observe(page,'afternoon','pause');const again=(await rows(page))[0];expect([first.id,replacement.id]).not.toContain(again.id);await waitCloud(traffic,items=>items.some(item=>item.id===again.id&&!('__momentDeletedAt' in item)));
    await page.getByTestId('today-visual-check-in').click();await check(page).getByRole('combobox').selectOption('7');await check(page).getByRole('button',{name:c[locale].wake,exact:true}).click();await check(page).getByRole('button',{name:c[locale].energy}).click();await saveCheck(page,locale);
    const visual=(await rows(page)).filter(row=>row.id.startsWith('account-visual-checkin:'));expect(visual).toHaveLength(2);await waitCloud(traffic,items=>visual.every(row=>items.some(item=>item.id===row.id&&!('__momentDeletedAt' in item))));
    await page.getByTestId('today-visual-check-in').click();const removals=check(page).getByRole('button',{name:c[locale].remove,exact:true});await expect(removals).toHaveCount(3);while(await removals.count())await removals.first().click();await saveCheck(page,locale);
    await waitCloud(traffic,items=>visual.every(row=>items.some(item=>isDead(item,row.id))));await expect(state(page,'sleep')).toHaveAttribute('data-state','not-recorded');await expect(state(page,'midday')).toHaveAttribute('data-state','not-recorded');
    await page.getByTestId('today-visual-check-in').click();await check(page).getByRole('combobox').selectOption('8');await check(page).getByRole('button',{name:c[locale].normal,exact:true}).click();await check(page).getByRole('button',{name:c[locale].high}).click();await saveCheck(page,locale);
    const next=(await rows(page)).filter(row=>row.id.startsWith('account-visual-checkin:'));expect(next).toHaveLength(2);expect(next.every(row=>!visual.some(old=>old.id===row.id))).toBe(true);await waitCloud(traffic,items=>next.every(row=>items.some(item=>item.id===row.id&&!('__momentDeletedAt' in item))));
    await page.reload();await expect(state(page,'sleep')).toHaveAttribute('data-state','recorded');await expect(state(page,'midday')).toHaveAttribute('data-state','recorded');expect((await rows(page)).map(r=>r.id).sort()).toEqual([again.id,...next.map(row=>row.id)].sort());expect(traffic.api).toEqual([]);
    // Existing ordinary check-in remains a separate real record in the same
    // phase, not an edit or deletion of immutable visual/voluntary facts.
    const reserved=await rows(page);
    await page.getByTestId('personal-plan-start').click();const ordinary=page.getByRole('dialog',{name:locale==='ar'?'كيف يسير يومك؟':'How is your day going?'});
    await ordinary.getByRole('button',{name:locale==='ar'?'خطوة أخيرة':'One more step',exact:true}).click();await ordinary.getByRole('slider',{name:locale==='ar'?'كيف طاقتك الآن؟':'How is your energy right now?'}).fill('5');await ordinary.getByRole('button',{name:locale==='ar'?'تم':'Done',exact:true}).click();await expect(ordinary).toHaveCount(0);
    const after=await rows(page);expect(after.filter(row=>row.id.startsWith('account-')).sort((a,b)=>a.id.localeCompare(b.id))).toEqual([...reserved].sort((a,b)=>a.id.localeCompare(b.id)));expect(after.find(row=>!row.id.startsWith('account-'))?.wellbeing.energyLevel).toBe(5);
  });
}

for(const locale of ['ar','en'] as const){
  test(`account ${locale}: stale phase/day and same-owner generation cannot write account drafts; storage block is truthful`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale);await start(page,locale,9);
    const before=await snapshot(page);
    await select(page,'morning-focus').click();await observation(page).getByTestId('journey-answer-focused').click();
    await clock(page,12);await observation(page).getByTestId('journey-answer-save').click();await expect(observation(page).getByRole('alert')).toBeVisible();expect(await snapshot(page)).toEqual(before);await page.keyboard.press('Escape');
    await select(page,'lunch').click();await meal(page).getByTestId('visual-dish-shakshuka').click();await clock(page,0,'2026-01-10');await meal(page).getByRole('button',{name:c[locale].saveMeal,exact:true}).click();await expect(meal(page).getByRole('alert')).toBeVisible();expect(await snapshot(page)).toEqual(before);await page.keyboard.press('Escape');
    await clock(page,12);await select(page,'afternoon').click();await observation(page).getByTestId('journey-answer-want-coffee').click();
    await page.evaluate(key=>{const set=Storage.prototype.setItem;Object.defineProperty(window,'__testDeny',{value:true,writable:true});Storage.prototype.setItem=function(k,v){if(k===key&&(window as unknown as {__testDeny:boolean}).__testDeny)throw new DOMException('Synthetic quota','QuotaExceededError');return set.call(this,k,v)}},checkKey);
    await observation(page).getByTestId('journey-answer-save').click();await expect(observation(page).getByRole('alert')).toBeVisible();expect(await snapshot(page)).toEqual(before);
    await page.evaluate(()=>{(window as unknown as {__testDeny:boolean}).__testDeny=false});await page.keyboard.press('Escape');
    await select(page,'afternoon').click();await observation(page).getByTestId('journey-answer-want-coffee').click();
    await page.evaluate(key=>{const scope=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify({...scope,generation:'synthetic-same-owner-new-generation'}));},scopeKey);
    await observation(page).getByTestId('journey-answer-save').click();await expect(observation(page).getByRole('alert')).toBeVisible();expect(await snapshot(page)).toEqual(before);
    expect(traffic.uploads.every(u=>u.check_ins.length===0&&u.moments.length===0)).toBe(true);expect(traffic.api).toEqual([]);
  });

  test(`account ${locale}: partial combined check-in reports durable subset and retries only remaining fields`,async({page,context,baseURL})=>{
    test.setTimeout(60_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale,12);await photo(page,locale,'lunch','shakshuka');
    const [food]=await meals(page);await expect.poll(()=>traffic.remote.get(A)?.moments.length).toBe(1);
    await page.getByTestId('today-visual-check-in').click();await check(page).getByRole('combobox').selectOption('7');await check(page).getByTestId(`check-in-meal-${food.id}`).click();
    await check(page).getByTestId('visual-meal-check-in').getByRole('button',{name:locale==='ar'?/^3 · جوع متوسط/:/^3 · Moderately hungry/}).click();
    await page.evaluate(({checkKey,mealsKey})=>{const original=Storage.prototype.setItem,raw=localStorage.getItem(mealsKey);Object.defineProperty(window,'__partialDeny',{value:true,writable:true});Storage.prototype.setItem=function(k,v){if((window as unknown as {__partialDeny:boolean}).__partialDeny&&(k===checkKey||(k===mealsKey&&v===raw)))throw new DOMException('Synthetic quota','QuotaExceededError');return original.call(this,k,v)}},{checkKey,mealsKey});
    await check(page).getByRole('button',{name:c[locale].save,exact:true}).click();await expect(check(page).getByRole('alert')).toContainText(locale==='ar'?'حُفظت بعض الإجابات فقط':'Only some answers were saved');
    expect(await rows(page)).toEqual([]);expect((await meals(page))[0].hungerLevel).toBe(3);
    await page.evaluate(()=>{(window as unknown as {__partialDeny:boolean}).__partialDeny=false});await saveCheck(page,locale);
    const final=await rows(page);expect(final).toHaveLength(1);expect(final[0].sleep?.durationHours).toBe(7);expect((await meals(page))[0].hungerLevel).toBe(3);expect(await meals(page)).toHaveLength(1);
    await waitCloud(traffic,items=>items.some(item=>item.id===final[0].id&&!('__momentDeletedAt' in item)));await expect.poll(()=>traffic.remote.get(A)?.moments[0].hungerLevel).toBe(3);expect(traffic.api).toEqual([]);
  });

  test(`account ${locale}: remote concurrent slot duplicates remain untouched and cannot be reported or overwritten`,async({page,context,baseURL})=>{
    const stamp=Date.parse(`${date}T12:00:00Z`);
    const make=(suffix:string,answer:'pause'|'want-coffee'):DailyCheckIn=>({id:`account-journey:${date}:afternoon:${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:stamp,wellbeing:{},journeyObservation:{moment:'afternoon',answer,recordedAt:stamp}});
    const energy=(suffix:string,value:number):DailyCheckIn=>({id:`account-visual-checkin:${date}:midday:${suffix}`,date,time:'12:00',timeOfDay:'midday',createdAt:stamp,wellbeing:{energyLevel:value},visualObservedAt:{'wellbeing.energyLevel':stamp}});
    const original=[make('10000000-0000-4000-8000-000000000001','pause'),make('10000000-0000-4000-8000-000000000002','want-coffee'),energy('10000000-0000-4000-8000-000000000003',2),energy('10000000-0000-4000-8000-000000000004',4)];
    const traffic=await setup(context,baseURL!,locale,original);await start(page,locale,12);await expect.poll(()=>rows(page)).toEqual(original);const before=await snapshot(page);
    await expect(state(page,'afternoon')).toHaveAttribute('data-state','conflict');await expect(page.getByTestId('account-today-report')).toHaveCount(0);
    await select(page,'afternoon').click();await expect(observation(page).getByRole('alert')).toBeVisible();await expect(observation(page).getByTestId('journey-answer-pause')).toBeDisabled();await expect(observation(page).getByTestId('journey-answer-save')).toBeDisabled();await observation(page).getByTestId('journey-answer-save').evaluate((el:HTMLElement)=>el.click());expect(await snapshot(page)).toEqual(before);await page.keyboard.press('Escape');
    await expect(state(page,'midday')).toHaveAttribute('data-state','conflict');await select(page,'midday').click();await expect(check(page).getByRole('alert')).toBeVisible();await expect(check(page).getByRole('button',{name:c[locale].save,exact:true})).toBeDisabled();expect(await snapshot(page)).toEqual(before);expect(traffic.remote.get(A)?.check_ins).toEqual(original);expect(traffic.api).toEqual([]);
  });

  test(`account ${locale}: cross-tab stale draft and A→guest→B→A never carry a pending observation or mode`,async({page,context,baseURL})=>{
    test.setTimeout(90_000);
    const traffic=await setup(context,baseURL!,locale);await start(page,locale,20);
    const other=await context.newPage();await start(other,locale,20);
    await select(page,'afternoon').click();await observation(page).getByTestId('journey-answer-want-coffee').click();
    await observe(other,'afternoon','pause');const [aRow]=await rows(other);await waitCloud(traffic,items=>items.some(row=>row.id===aRow.id));
    await observation(page).getByTestId('journey-answer-save').click();await expect(observation(page).getByRole('alert')).toBeVisible();await page.keyboard.press('Escape');
    await page.getByTestId('journey-mode-express').click();await expectMode(page,'express');await select(page,'day-end').click();await observation(page).getByTestId('journey-answer-satisfied').click();
    const logout=async()=>{await other.getByRole('button',{name:c[locale].account}).click();await other.getByRole('button',{name:c[locale].signout,exact:true}).click();await other.getByRole('button',{name:c[locale].guest}).click();await expect(meal(other)).toBeVisible();await other.keyboard.press('Escape');await expect(other.getByTestId('guest-day-hub')).toBeVisible();};
    const login=async(id:string)=>{await other.getByRole('button',{name:c[locale].account}).click();await other.getByRole('button',{name:new RegExp(`^${c[locale].signin}`)}).click();await other.getByLabel(c[locale].email).fill(`${id}@example.invalid`);await other.getByLabel(c[locale].password).fill('synthetic-password');await other.getByRole('button',{name:c[locale].signin,exact:true}).click();await expect(other.getByRole('button',{name:c[locale].account})).toContainText(`${id}@example.invalid`);await expect(hub(other)).toBeVisible();};
    await logout();await expect.poll(()=>rows(other)).toEqual([]);await observe(other,'morning-focus','focused');expect((await rows(other))[0].id).toBe(`guest-journey:${date}:morning-focus`);
    await login(B);await expectMode(other,'standard');await expect.poll(()=>rows(other)).toEqual([]);await expect(page.getByRole('alert')).toBeVisible();await expect(observation(page)).toHaveCount(0);
    await observe(other,'afternoon','want-coffee');const [bRow]=await rows(other);expect(bRow.id).not.toBe(aRow.id);await expect.poll(()=>traffic.remote.get(B)?.check_ins.some(row=>row.id===bRow.id)).toBe(true);
    await logout();await login(A);await expectMode(other,'standard');await expect.poll(()=>rows(other)).toEqual([aRow]);await expect(state(other,'day-end')).toHaveAttribute('data-state','not-recorded');
    expect(traffic.uploads.filter(u=>u.user_id===B).every(u=>u.check_ins.every(row=>row.id===bRow.id))).toBe(true);expect(traffic.uploads.filter(u=>u.user_id===A).every(u=>u.check_ins.every(row=>row.id===aRow.id))).toBe(true);expect(traffic.api).toEqual([]);
  });
}

for(const locale of ['ar','en'] as const){
  test(`account ${locale}: uninterrupted midnight clock enables fresh day actions`,async({page,context,baseURL})=>{
    const prior:DailyCheckIn[]=(['morning','midday','evening'] as const).map((phase,i)=>({id:`prior-${phase}`,date,time:['08:00','12:00','20:00'][i],timeOfDay:phase,wellbeing:{energyLevel:3},createdAt:new Date(`${date}T${['08:00','12:00','20:00'][i]}:00Z`).valueOf()}));
    const traffic=await setup(context,baseURL!,locale,prior);
    await page.clock.install({time:new Date(`${date}T23:59:00Z`)});
    await page.goto('/');await expect(journey(page)).toHaveAttribute('data-journey-date',date);
    // Let the initial account read finish, then advance only the page clock.
    await expect(page.getByTestId('today-account-photo')).toBeVisible();
    await page.clock.fastForward(120_000);
    await expect(journey(page)).toHaveAttribute('data-journey-date','2026-01-10');
    await page.getByTestId('journey-mode-express').click();await expectMode(page,'express');
    await page.getByTestId('voice-home-mic').click();await expect(page.locator('[aria-labelledby="voice-capture-title"]')).toBeVisible();await page.keyboard.press('Escape');
    await page.getByTestId('today-account-photo').click();await expect(meal(page)).toBeVisible();await page.keyboard.press('Escape');
    await page.getByTestId('journey-mode-standard').click();await expectMode(page,'standard');
    await page.clock.fastForward(18*60*60*1000);
    await expect(page.getByTestId('voice-home-mic')).toHaveAttribute('data-full-day-recap','true');
    await expect(select(page,'morning-focus')).toBeEnabled();
    await observe(page,'morning-focus','focused');
    await select(page,'sleep').click();await check(page).getByRole('combobox').selectOption('7');await check(page).getByRole('button',{name:c[locale].wake,exact:true}).click();await saveCheck(page,locale);
    await photo(page,locale,'breakfast','shakshuka');
    await page.getByTestId('account-today-report').click();await expect(page.getByTestId('account-day-report')).toBeVisible();
    expect((await rows(page)).filter(row=>row.id.startsWith('account-')).every(row=>row.date==='2026-01-10')).toBe(true);
    expect((await meals(page)).every(row=>row.date==='2026-01-10')).toBe(true);
    expect(traffic.api).toEqual([]);
  });
}

for(const locale of ['ar','en'] as const){
  test(`account ${locale}: photo stays primary, old midnight draft refuses, detailed phases and previous-day catch-up remain reachable`,async({page,context,baseURL})=>{
    test.setTimeout(90_000);
    const prior:DailyCheckIn={id:'prior-morning',date,time:'08:00',timeOfDay:'morning',wellbeing:{energyLevel:3},createdAt:new Date(`${date}T08:00:00Z`).valueOf()};
    const previousMeals:FoodMoment[]=['2026-01-07','2026-01-08',date].map((day,i)=>({id:`prior-meal-${i}`,title:'Synthetic repeated meal',category:'lunch',date:day,time:'12:00',label:'',location:'',imageUrl:'',tags:[],createdAt:new Date(`${day}T12:00:00Z`).valueOf()}));
    const traffic=await setup(context,baseURL!,locale,[prior],previousMeals);
    await page.clock.install({time:new Date(`${date}T23:59:00Z`)});
    await page.goto('/');await expect(journey(page)).toHaveAttribute('data-journey-date',date);
    await expect(page.getByTestId('today-phase-morning')).toHaveAttribute('data-completed','true');
    await expect(page.getByTestId('daily-heart-note')).toBeVisible();
    await expect(page.getByTestId('today-insights-grid').getByTestId('journal-days-card')).toBeVisible();
    await expect(page.getByTestId('today-insights-grid').getByTestId('meal-frequency-insight')).toBeVisible();
    await expect(page.getByTestId('today-insights-grid').getByTestId('meal-day-coverage')).toBeVisible();
    expect(await journey(page).evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[data-testid="account-day-extras"]')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    const before=await snapshot(page);
    await select(page,'dinner').click();await meal(page).getByTestId('visual-dish-shakshuka').click();
    await page.clock.fastForward(120_000);
    await expect(journey(page)).toHaveAttribute('data-journey-date','2026-01-10');
    await meal(page).getByRole('button',{name:c[locale].saveMeal,exact:true}).click();
    await expect(meal(page).getByRole('alert')).toBeVisible();expect(await snapshot(page)).toEqual(before);await page.keyboard.press('Escape');
    const catchUp=page.getByTestId('late-night-evening-catch-up');
    await expect(catchUp).toHaveAttribute('data-target-date',date);await expect(page.getByTestId('today-phase-morning')).toHaveCount(0);
    const ordinary=page.locator('[aria-labelledby="daily-checkin-title"]');
    const answer=async(edit=false)=>{
      await expect(ordinary).toBeVisible();
      await ordinary.getByRole('button',{name:locale==='ar'?'خطوة أخيرة':'One more step',exact:true}).click();
      await ordinary.getByRole('slider',{name:locale==='ar'?'كيف طاقتك الآن؟':'How is your energy right now?'}).fill(edit?'4':'5');
      await ordinary.getByRole('button',{name:edit?(locale==='ar'?'حفظ التعديلات':'Save changes'):(locale==='ar'?'تم':'Done'),exact:true}).click();
      await expect(ordinary).toHaveCount(0);
    };
    await catchUp.click();await answer();await expect(catchUp).toHaveCount(0);
    expect((await rows(page)).find(row=>row.date===date&&row.timeOfDay==='evening')?.wellbeing.energyLevel).toBe(5);
    await page.clock.fastForward(9*60*60*1000);
    await expect(page.getByTestId('today-phase-morning')).toHaveAttribute('data-completed','false');
    await page.getByTestId('today-phase-morning').click();await answer();
    await expect(page.getByTestId('today-phase-morning')).toHaveAttribute('data-completed','true');
    await page.getByTestId('today-phase-morning').click();await answer(true);
    await page.clock.fastForward(3*60*60*1000);
    await page.getByTestId('today-phase-midday').click();await answer();
    await page.clock.fastForward(6*60*60*1000);
    await page.getByTestId('today-phase-evening').click();await answer();
    await expect(page.getByTestId('today-phase-evening')).toHaveAttribute('data-completed','true');
    const newDay=(await rows(page)).filter(row=>row.date==='2026-01-10');
    expect(newDay.map(row=>row.timeOfDay).sort()).toEqual(['evening','midday','morning']);
    expect(newDay.find(row=>row.timeOfDay==='morning')?.wellbeing.energyLevel).toBe(4);
    await page.getByTestId('today-add-moment').click();await expect(page.locator('[aria-labelledby="capture-choice-title"]')).toBeVisible();await page.keyboard.press('Escape');
    await page.getByTestId('today-snack').click();await expect(page.getByTestId('meal-photo-input')).toHaveCount(1);await page.keyboard.press('Escape');
    await page.getByTestId('repeat-latest-meal').click();
    await expect.poll(()=>meals(page)).toHaveLength(4);
    expect((await meals(page)).find(row=>row.date==='2026-01-10')?.title).toBe('Synthetic repeated meal');
    await waitCloud(traffic,items=>newDay.every(row=>items.some(item=>item.id===row.id&&!('__momentDeletedAt' in item))));
    // Existing manual food picker requests only its locale hint on mount.
    // No provider body or journal upload is sent merely by opening it.
    expect(traffic.apiRequests.length).toBeGreaterThan(0);
    expect(traffic.apiRequests.every(req=>req.method==='GET'&&req.path==='/api/locale'&&req.body===null)).toBe(true);
  });
}
