import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { FoodMoment } from '../src/types';

// No shared introductory fixture. All accounts, photos and responses are
// synthetic; every external request is intercepted, not sent to a provider.
test.use({ storageState: { cookies: [], origins: [] }, timezoneId: 'UTC' });
const A = 'synthetic-photo-alpha', B = 'synthetic-photo-beta';
const scopeKey = 'nimmapp_journal_scope_v1', momentsKey = 'nimmapp_moments_v2', checkKey = 'nimmapp_checkins_v2';
const date = '2026-01-09';
const oldDate = '2026-01-08';
const old: FoodMoment = { id: 'existing-older', date: oldDate, title: 'Synthetic older meal', label: '', category: 'lunch', time: '12:00', imageUrl: '', location: '', tags: [], createdAt: 123 };
const profile = (id: string) => ({ summary: `Test profile ${id}`, priorities: [], preferences: [], rawIntro: `Test profile ${id}`, confirmedAt: 1, firstPlan: { title: `Test profile ${id}`, rationale: '', firstStep: 'Test plan', focusAreas: [], phase: 'midday' } });
const session = (id: string) => ({ user: { id, email: `${id}@example.invalid` }, access_token: `synthetic-${id}`, refresh_token: `synthetic-refresh-${id}`, expires_at: 4102444800 });
const C = {
  en: { photo: 'Log a meal with a photo', journal: 'Journal', today: 'Today’s meals', own: 'Your own photo', save: 'Save meal', disclosure: 'Your photo is saved in your journal and may sync to your account. It is not automatically analyzed.', local: 'Your photo stays on this device and is not analyzed.', close: 'Close', edit: 'Edit', guest: /Log your first meal/, device: /Start on this device/, account: 'Open account', signin: 'Sign in', signout: 'Sign out', email: 'Email address', password: 'Password', quota: /Browser storage is full/, conflict: /The journal changed/ },
  ar: { photo: 'سجّل وجبة بالصورة', journal: 'اليوميات', today: 'وجبات اليوم', own: 'صورتي الخاصة', save: 'احفظ الوجبة', disclosure: 'تُحفظ صورتك في يومياتك وقد تتم مزامنتها مع حسابك. ولا تُحلَّل تلقائياً.', local: 'تبقى الصورة على هذا الجهاز ولا يتم تحليلها.', close: 'إغلاق', edit: 'تعديل', guest: /سجّل أول وجبة/, device: /ابدأ على هذا الجهاز/, account: 'فتح الحساب', signin: 'تسجيل الدخول', signout: 'تسجيل الخروج', email: 'البريد الإلكتروني', password: 'كلمة المرور', quota: /مساحة تخزين المتصفح ممتلئة/, conflict: /تغيّر السجل/ },
} as const;
type Locale = keyof typeof C;
type Cloud = { user_id: string; moments: FoodMoment[]; check_ins: unknown[] };
type Traffic = { uploads: Cloud[]; api: unknown[]; other: unknown[] };
const snapshot = (page:Page)=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[momentsKey,checkKey]);
const sameAccount = (page:Page, locale:Locale, user:string)=>expect(page.getByRole('button',{name:C[locale].account})).toContainText(`${user}@example.invalid`);
async function setup(context: BrowserContext, baseURL: string, locale: Locale, initial: FoodMoment[] = [old]) {
  const traffic: Traffic = { uploads: [], api: [], other: [] };
  const memory = new Map<string, { moments: FoodMoment[]; check_ins: unknown[] }>([[A, { moments: initial, check_ins: [] }]]);
  await context.route('**/*', async route => {
    const request = route.request(), url = request.url();
    if (url.startsWith(`${baseURL}/api/`)) { traffic.api.push({url, body:request.postData()}); return route.fulfill({ status: 200, json: {} }); }
    if (url.startsWith(baseURL)) return route.continue();
    if (url.includes('/auth/v1/token?grant_type=password')) {
      const id = request.postDataJSON().email.startsWith(A) ? A : B;
      return route.fulfill({ status: 200, json: session(id) });
    }
    if (url.includes('/auth/v1/logout')) return route.fulfill({ status: 204 });
    if (url.includes('/rest/v1/cary_memory')) {
      if (request.method() === 'POST') {
        const body = request.postDataJSON() as Cloud;
        traffic.uploads.push(body);
        memory.set(body.user_id, { moments: body.moments, check_ins: body.check_ins });
        return route.fulfill({ status: 201, body: '' });
      }
      const id = new URL(url).searchParams.get('user_id')?.replace(/^eq\./, '') ?? '';
      return route.fulfill({ status: 200, json: [memory.get(id) ?? { moments: [], check_ins: [] }] });
    }
    if (url.includes('/rest/v1/ux_events')) { traffic.other.push(request.postData()); return route.fulfill({ status: 201, body: '' }); }
    if (request.postData()) traffic.other.push(request.postData());
    return route.abort();
  });
  await context.addInitScript(({ locale, initial, a, b, profileA, profileB, auth, scopeKey, momentsKey, checkKey }) => {
    if (localStorage.getItem(scopeKey)) return;
    localStorage.setItem('rhythm_ui_language_v2', locale);
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('cary_access_mode_v1', 'account');
    localStorage.setItem('cary_auth_session_v1', JSON.stringify(auth));
    localStorage.setItem(scopeKey, JSON.stringify({ generation: 'synthetic-photo-initial-a', mode: 'account', accountId: a }));
    localStorage.setItem(`rhythm_intro_profile_v2:account:${a}`, JSON.stringify(profileA));
    localStorage.setItem(`rhythm_intro_profile_v2:account:${b}`, JSON.stringify(profileB));
    localStorage.setItem(momentsKey, JSON.stringify(initial));
    localStorage.setItem(checkKey, '[]');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  }, { locale, initial, a: A, b: B, profileA: profile(A), profileB: profile(B), auth: session(A), scopeKey, momentsKey, checkKey });
  return traffic;
}
async function start(page: Page, locale: Locale, hour = 12) {
  await page.clock.setFixedTime(new Date(`${date}T${String(hour).padStart(2, '0')}:00:00Z`));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
  await sameAccount(page, locale, A);
  await expect(page.getByTestId('voice-home-mic')).toBeVisible();
}

const nav = (page:Page)=>page.getByTestId('account-mobile-navigation');
const utilities = (page:Page)=>page.getByTestId('account-mobile-utilities');
const visible = (page:Page,id:string)=>page.getByTestId(id).filter({visible:true});
const current = (page:Page)=>page.locator('[aria-current="page"]:visible');
const labels={en:['Today','Moments','Insights','Calendar and history','My profile'],ar:['اليوم','لحظاتي','اكتشافاتك','السجل والتقويم','ملفي الشخصي']} as const;
const ids=['mobile-today-nav','mobile-moments-nav','mobile-discoveries-nav','mobile-history-nav','mobile-profile-nav'];
async function layout(page:Page,locale:Locale,width:number){
  await page.setViewportSize({width,height:800});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await expect(nav(page)).toBeVisible();await expect(utilities(page)).toBeVisible();
  const entries=nav(page).getByRole('button');await expect(entries).toHaveCount(5);
  const boxes=[];for(let i=0;i<5;i++){const item=entries.nth(i);await expect(item).toHaveAccessibleName(labels[locale][i]);const box=(await item.boundingBox())!;expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);boxes.push(box);await expect(item.locator('svg')).toHaveCount(1);const textRects=await item.evaluate(el=>{const box=el.getBoundingClientRect(),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node:Node|null;const failures=[];while((node=walker.nextNode())){if(!node.textContent?.trim())continue;const range=document.createRange();range.selectNodeContents(node);for(const r of range.getClientRects())if(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1)failures.push({text:node.textContent,box:box.toJSON(),rect:r.toJSON()});}return failures;});expect(textRects,`${locale}/${width}/${ids[i]}`).toEqual([]);}
  expect(Math.max(...boxes.map(x=>x.width))-Math.min(...boxes.map(x=>x.width))).toBeLessThan(1.1);
  expect(locale==='ar'?boxes[0].x>boxes[4].x:boxes[0].x<boxes[4].x).toBe(true);
  const lang=(await utilities(page).getByTestId('ui-language-choice').boundingBox())!, badge=(await page.getByRole('button',{name:C[locale].account}).boundingBox())!;
  expect(lang.x+lang.width<=badge.x||badge.x+badge.width<=lang.x).toBe(true);
  for(const id of ['primary-capture-button','mobile-coach-nav','personal-data-export']){const item=visible(page,id);await expect(item).toHaveCount(1);const box=(await item.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);expect(box.y).toBeGreaterThanOrEqual(badge.y+badge.height);}
  await expect(page.getByTestId('mobile-bottom-coach-nav')).toHaveCount(0);
}
for(const locale of ['en','ar'] as const){
  test(`verified account ${locale}: mobile dock destinations, persistent utilities, exact scoped export and desktop boundary`,async({page,context,baseURL,isMobile})=>{
    const initial=[old,...[7,6,5,4,3,2,1].map(n=>({...old,id:`history-${n}`,date:`2026-01-0${n}`}))];
    const traffic=await setup(context,baseURL!,locale,initial);await start(page,locale);await expect.poll(()=>traffic.uploads.some(u=>u.user_id===A)).toBe(true);const before=await snapshot(page);
    await expect(page.getByTestId('today-account-photo')).toBeVisible();
    if(!isMobile){
      await expect(nav(page)).not.toBeVisible();await expect(utilities(page)).not.toBeVisible();await expect(visible(page,'desktop-coach-nav')).toBeVisible();await expect(visible(page,'desktop-capture-button')).toBeVisible();await expect(page.locator('[data-account-history-entry]:visible')).toHaveCount(1);await expect(page.locator('[data-account-profile-entry]:visible')).toHaveCount(1);await expect(visible(page,'personal-data-export')).toHaveCount(1);
    }
    for(const width of [320,390])await layout(page,locale,width);
    await expect(current(page)).toHaveCount(1);await expect(current(page)).toHaveAttribute('data-testid',ids[0]);
    await nav(page).getByTestId(ids[0]).focus();await page.keyboard.press('Tab');await expect(nav(page).getByTestId(ids[1])).toBeFocused();await expect(nav(page).getByTestId(ids[1])).toHaveCSS('outline-style','solid');await page.keyboard.press('Enter');
    await expect(page.getByTestId('timeline-heading')).toBeFocused();await expect(current(page)).toHaveAttribute('data-testid',ids[1]);
    if(isMobile)await nav(page).getByTestId(ids[2]).tap();else await nav(page).getByTestId(ids[2]).click();await expect(page.getByTestId('early-personal-orientation')).toBeVisible();await expect(page.locator('#rhythm-main')).toBeFocused();await expect(current(page)).toHaveAttribute('data-testid',ids[2]);
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await expect(utilities(page)).toBeInViewport();expect((await utilities(page).boundingBox())!.y).toBe(0);
    await nav(page).getByTestId(ids[3]).click();await expect(page.getByTestId('account-history-heading')).toBeFocused();await expect(current(page)).toHaveAttribute('data-testid',ids[3]);
    await page.getByTestId('guest-review-date').selectOption('2026-01-01');await page.getByTestId('guest-review-open').click();await expect(page.getByTestId('account-day-report')).toHaveAttribute('data-history-date','2026-01-01');
    await page.getByTestId('guest-review-back').click();await nav(page).getByTestId(ids[4]).click();await expect(page.getByTestId('account-profile-heading')).toBeFocused();await expect(current(page)).toHaveAttribute('data-testid',ids[4]);
    await page.getByTestId('account-profile-review').getByRole('button',{name:locale==='ar'?'رجوع':'Back',exact:true}).click();await expect(nav(page).getByTestId(ids[4])).toBeFocused();await expect(current(page)).toHaveAttribute('data-testid',ids[3]);
    // Unlike Profile Back, a direct dock action focuses and reveals its actual destination.
    await nav(page).getByTestId(ids[1]).click();await nav(page).getByTestId(ids[4]).click();await nav(page).getByTestId(ids[1]).click();await expect(page.getByTestId('timeline-heading')).toBeFocused();expect(await page.evaluate(()=>window.scrollY)).toBe(0);
    await nav(page).getByTestId(ids[0]).click();await nav(page).getByTestId(ids[4]).click();await nav(page).getByTestId(ids[0]).click();await expect(page.locator('#rhythm-main')).toBeFocused();expect(await page.evaluate(()=>window.scrollY)).toBe(0);
    for(const width of [320,390]){
      await page.setViewportSize({width,height:800});await page.locator('#rhythm-main').focus();await page.evaluate(()=>window.scrollTo(0,0));
      let contentStops=0;
      for(let i=0;i<60;i++){
      await page.keyboard.press('Tab');
      const stop=await page.evaluate(()=>{const active=document.activeElement, main=document.querySelector('#rhythm-main'),header=document.querySelector('[data-testid="account-mobile-utilities"]'),dock=document.querySelector('[data-testid="account-mobile-navigation"]');if(!active||!main?.contains(active)||!header||!dock)return null;const box=active.getBoundingClientRect(),top=header.getBoundingClientRect().bottom,bottom=dock.getBoundingClientRect().top;return {top:box.top,bottom:box.bottom,visible:Math.min(bottom,box.bottom)-Math.max(top,box.top),height:box.height,header:top,dock:bottom};});
      if(!stop){if(contentStops>0)break;continue;}
      contentStops++;expect(stop.visible,JSON.stringify(stop)).toBeGreaterThanOrEqual(Math.min(12,stop.height));
      }
      expect(contentStops).toBeGreaterThan(5);
    }
    const capture=utilities(page).getByTestId('primary-capture-button');await capture.focus();await page.keyboard.press('Enter');const dialog=page.locator('[aria-labelledby="capture-choice-title"]');await expect(dialog).toBeVisible();for(const method of ['photo','voice','text'])await expect(dialog.locator(`[data-capture-method="${method}"]`)).toBeVisible();await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(capture).toBeFocused();
    await utilities(page).getByTestId('mobile-coach-nav').click();await expect(page.getByTestId('cary-chat-composer')).toBeVisible();await expect(current(page)).toHaveCount(1);await expect(current(page)).toHaveAttribute('data-testid','mobile-coach-nav');await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(0);
    await nav(page).getByTestId(ids[0]).click();await expect(page.getByTestId('account-day-hub')).toBeVisible();
    const downloadPromise=page.waitForEvent('download');await utilities(page).getByTestId('personal-data-export').click();const download=await downloadPromise;const exported=JSON.parse(await readFile((await download.path())!,'utf8'));expect(exported.moments.map((r:FoodMoment)=>r.id).sort()).toEqual(initial.map(r=>r.id).sort());expect(exported.checkIns).toEqual([]);expect(JSON.stringify(exported)).not.toContain(A);expect(JSON.stringify(exported)).not.toContain(B);
    await utilities(page).getByTestId('ui-language-choice').getByRole('button',{name:locale==='ar'?'English':'العربية',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'ltr':'rtl');await expect(current(page)).toHaveAttribute('data-testid',ids[0]);expect(await snapshot(page)).toEqual(before);expect(traffic.api).toEqual([]);
    await page.setViewportSize({width:768,height:900});await expect(nav(page)).not.toBeVisible();await expect(utilities(page)).not.toBeVisible();await expect(visible(page,'desktop-coach-nav')).toBeVisible();await expect(visible(page,'desktop-capture-button')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  });
  test(`verified account ${locale}: stale mobile actions cannot route into another journal`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale);await page.setViewportSize({width:390,height:800});await start(page,locale);await expect(nav(page)).toBeVisible();const before=await snapshot(page);let downloads=0;page.on('download',()=>{downloads++;});
    // Same-task stale callbacks, before a storage event can rerender, must fail independently.
    await page.evaluate(({scopeKey,b})=>{localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-nav-foreign',mode:'account',accountId:b}));for(const id of ['mobile-moments-nav','mobile-discoveries-nav','mobile-history-nav','mobile-profile-nav','primary-capture-button','mobile-coach-nav'])document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click();document.querySelector<HTMLElement>('[data-testid="account-mobile-utilities"] [data-testid="personal-data-export"]')?.click();},{scopeKey,b:B});
    await expect(page.getByTestId('timeline-heading')).toHaveCount(0);await expect(page.getByTestId('account-history-heading')).toHaveCount(0);await expect(page.getByTestId('account-profile-heading')).toHaveCount(0);await expect(page.getByTestId('cary-chat-composer')).toHaveCount(0);await expect(page.locator('[aria-labelledby="capture-choice-title"]')).toHaveCount(0);
    // A real second tab changes the storage witness and delivers the native event.
    const other=await context.newPage();await other.goto('/');await other.evaluate(({scopeKey,b})=>localStorage.setItem(scopeKey,JSON.stringify({generation:'synthetic-nav-foreign-2',mode:'account',accountId:b})),{scopeKey,b:B});await expect(nav(page)).toHaveCount(0);await expect(utilities(page)).toHaveCount(0);expect(await snapshot(page)).toEqual(before);expect(traffic.api).toEqual([]);expect(downloads).toBe(0);
  });
  for(const variant of ['missing-access','missing-refresh','invalid-access','queued-refresh'] as const){
    test(`verified account ${locale}: mobile export and routes deny stale same-owner credential (${variant})`,async({page,context,baseURL})=>{
      const traffic=await setup(context,baseURL!,locale);await page.setViewportSize({width:390,height:800});await start(page,locale);await expect.poll(()=>traffic.uploads.some(u=>u.user_id===A)).toBe(true);
      const before=await snapshot(page), previousScope=await page.evaluate(key=>localStorage.getItem(key),scopeKey);let downloads=0;page.on('download',()=>{downloads++;});
      const exporter=utilities(page).getByTestId('personal-data-export');await expect(exporter).toBeVisible();
      const telemetryCount=traffic.other.length;
      await page.evaluate(()=>{
        const nativeSet=Storage.prototype.setItem,nativeRemove=Storage.prototype.removeItem;
        const writes:string[]=[];(window as unknown as {__navJournalWrites:string[]}).__navJournalWrites=writes;
        Storage.prototype.setItem=function(key,value){if(this===localStorage&&['nimmapp_moments_v2','nimmapp_checkins_v2'].includes(key))writes.push(key);return nativeSet.call(this,key,value);};
        Storage.prototype.removeItem=function(key){if(this===localStorage&&['nimmapp_moments_v2','nimmapp_checkins_v2'].includes(key))writes.push(key);return nativeRemove.call(this,key);};
      });
      if(variant==='queued-refresh'){
        await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseNavExport:()=>void}).__releaseNavExport=release;});});}));
        await exporter.click();await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);
      }
      await page.evaluate(({variant})=>{
        const key='cary_auth_session_v1',bad=JSON.parse(localStorage.getItem(key)!);
        if(variant==='missing-access')delete bad.access_token;else if(variant==='invalid-access')bad.access_token={invalid:true};else delete bad.refresh_token;
        localStorage.setItem(key,JSON.stringify(bad));
        for(const id of ['mobile-moments-nav','mobile-discoveries-nav','mobile-history-nav','mobile-profile-nav','primary-capture-button','mobile-coach-nav'])document.querySelector<HTMLElement>(`[data-testid="${id}"]`)?.click();
        if(variant==='queued-refresh')(window as unknown as {__releaseNavExport:()=>void}).__releaseNavExport();
        else document.querySelector<HTMLElement>('[data-testid="account-mobile-utilities"] [data-testid="personal-data-export"]')?.click();
      },{variant});
      await expect(utilities(page).getByRole('alert')).toBeVisible();
      await expect(page.getByTestId('timeline-heading')).toHaveCount(0);await expect(page.getByTestId('early-personal-orientation')).toHaveCount(0);await expect(page.getByTestId('account-history-heading')).toHaveCount(0);await expect(page.getByTestId('account-profile-heading')).toHaveCount(0);await expect(page.getByTestId('cary-chat-composer')).toHaveCount(0);await expect(page.locator('[aria-labelledby="capture-choice-title"]')).toHaveCount(0);
      expect(downloads).toBe(0);expect(await snapshot(page)).toEqual(before);expect(await page.evaluate(key=>localStorage.getItem(key),scopeKey)).toBe(previousScope);expect(await page.evaluate(()=>(window as unknown as {__navJournalWrites:string[]}).__navJournalWrites)).toEqual([]);expect(traffic.api).toEqual([]);expect(traffic.other).toHaveLength(telemetryCount);
      // Same stored scope and same owner, only legitimate credentials restored.
      await page.evaluate(session=>localStorage.setItem('cary_auth_session_v1',JSON.stringify(session)),session(A));await expect(exporter).toBeVisible();
      const downloadPromise=page.waitForEvent('download');await exporter.click();const downloaded=await downloadPromise;expect(JSON.parse(await readFile((await downloaded.path())!,'utf8')).moments.map((r:FoodMoment)=>r.id)).toEqual([old.id]);await expect(utilities(page).getByRole('alert')).toHaveCount(0);expect(await snapshot(page)).toEqual(before);
    });
  }

}
