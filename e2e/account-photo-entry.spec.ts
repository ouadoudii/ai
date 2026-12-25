import { test, expect, type Page, type BrowserContext } from '@playwright/test';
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
const dialog = (page: Page) => page.getByTestId('visual-meal-dialog');
const direct = (page: Page) => page.getByTestId('today-account-photo');
const journal = (page: Page) => page.getByTestId('today-account-journal');
const rows = (page: Page): Promise<FoodMoment[]> => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), momentsKey);
const snapshot = (page: Page) => page.evaluate(keys => keys.map(k => localStorage.getItem(k)), [momentsKey, checkKey]);
const generation = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).generation as string, scopeKey);
const sameAccount = (page: Page, locale: Locale, user: string) => expect(page.getByRole('button', { name: C[locale].account })).toContainText(`${user}@example.invalid`);
const todayNav = (page: Page) => page.getByRole('navigation').filter({ visible: true }).getByRole('button', { name: /^(Today|اليوم)$/ }).click();
const open = async (page: Page, locale: Locale) => { await direct(page).click(); await expect(dialog(page)).toBeVisible(); await expect(dialog(page).getByTestId('account-photo-disclosure')).toHaveText(C[locale].disclosure); };
const close = async (page: Page) => { await page.keyboard.press('Escape'); await expect(dialog(page)).toHaveCount(0); };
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
async function png(page: Page) {
  return Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas');canvas.width=48;canvas.height=32;
    const ctx=canvas.getContext('2d')!;ctx.fillStyle='#987234';ctx.fillRect(0,0,48,32);
    ctx.fillStyle='#ffea09';ctx.fillRect(7,5,21,17);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
}
async function photoFile(page: Page, buffer: Buffer) {
  await dialog(page).getByTestId('visual-meal-file').setInputFiles({ name: 'synthetic-test.png', mimeType: 'image/png', buffer });
}
const noPhotoEgress = (traffic: Traffic) => {
  expect(JSON.stringify(traffic)).not.toContain('data:image/');
  expect(traffic.api).toEqual([]);
};

for (const locale of ['ar', 'en'] as const) {
  const c = C[locale];
  test(`account ${locale}: direct entry beside voice, truthful disclosure, durable catalog meal and actual same-day journal`, async ({ page, context, baseURL, isMobile }) => {
    const traffic = await setup(context, baseURL!, locale);
    await start(page, locale);
    await expect.poll(() => traffic.uploads.some(u=>u.user_id===A)).toBe(true);
    const before = await snapshot(page);
    const voice = page.getByTestId('voice-home-mic');
    const actions = page.getByTestId('account-today-photo-actions');
    await expect(actions).toBeVisible();
    await expect(direct(page)).toHaveAccessibleName(c.photo);
    await expect(journal(page)).toHaveAccessibleName(c.journal);
    for (const width of isMobile ? [320, 390] : [1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await direct(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await journal(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect((await voice.boundingBox())!.y).toBeLessThan((await actions.boundingBox())!.y);
      await direct(page).focus();await page.keyboard.press('Tab');await expect(journal(page)).toBeFocused();
      await page.keyboard.press('Shift+Tab');await expect(direct(page)).toBeFocused();
      await expect(direct(page)).toHaveCSS('outline-style','solid');
    }
    await journal(page).click(); // no current recorded meal: generic journal, not a fictional date
    await expect(page.getByTestId('timeline-heading')).toBeFocused();
    await expect(page.getByTestId('timeline-moment-existing-older')).toBeVisible();
    await expect(page.getByTestId('timeline-day-focus-reset')).toHaveCount(0);
    await todayNav(page);
    await voice.click();
    const voiceDialog=page.locator('[aria-labelledby="voice-capture-title"]');
    await expect(voiceDialog).toBeVisible();await voiceDialog.getByRole('button',{name:c.close,exact:true}).click();
    const generic=page.getByTestId('desktop-capture-button').or(page.getByTestId('primary-capture-button')).filter({visible:true});
    await generic.click();const choice=page.locator('[aria-labelledby="capture-choice-title"]');
    await expect(choice).toBeVisible();await choice.getByRole('button',{name:c.close,exact:true}).click();
    const coach=page.getByTestId('desktop-coach-nav').or(page.getByTestId('mobile-bottom-coach-nav')).filter({visible:true});
    await coach.click();await expect(page.getByTestId('cary-chat-composer')).toBeVisible();await todayNav(page);
    expect(await snapshot(page)).toEqual(before);
    await direct(page).focus();await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByTestId('account-photo-disclosure')).toHaveText(c.disclosure);
    await expect(dialog(page).getByRole('button',{name:c.own})).toHaveAccessibleDescription(c.disclosure);
    await expect(dialog(page).getByText(c.local)).toHaveCount(0);
    await expect(dialog(page).getByRole('button',{name:c.save})).toBeDisabled();
    await dialog(page).getByTestId('visual-dish-shakshuka').click();
    await close(page);await expect(direct(page)).toBeFocused();expect(await snapshot(page)).toEqual(before);
    await open(page,locale);await dialog(page).getByTestId('visual-dish-shakshuka').click();
    await dialog(page).getByRole('button',{name:c.save}).click();
    await expect(dialog(page)).toHaveCount(0);
    const saved=(await rows(page)).find(r=>r.id!==old.id)!;
    expect(saved).toMatchObject({ date, time:'', category:'meal', mealSelection:{kind:'catalog',id:'shakshuka'}, imageUrl:'' });
    expect(await rows(page)).toHaveLength(2);
    await expect.poll(()=>traffic.uploads.some(u=>u.user_id===A&&u.moments.some(r=>r.id===saved.id))).toBe(true);
    await expect(journal(page)).toHaveAccessibleName(c.today);
    await journal(page).click();
    await expect(page.getByTestId(`timeline-moment-${saved.id}`)).toBeVisible();
    await expect(page.getByTestId('timeline-moment-existing-older')).toHaveCount(0);
    await expect(page.getByTestId('moments-timeline').getByRole('heading',{level:3})).toBeFocused();
    await page.getByTestId('timeline-day-focus-reset').click();
    await expect(page.getByTestId('timeline-moment-existing-older')).toBeVisible();
    await todayNav(page);await page.reload();await sameAccount(page,locale,A);
    await expect(journal(page)).toHaveAccessibleName(c.today);expect(await rows(page)).toHaveLength(2);
    // All stored rows unchanged by navigation, no synthetic check-in or automatic provider call.
    expect((await snapshot(page))[1]).toBe(before[1]);
    expect(traffic.uploads.every(u=>u.user_id===A)).toBe(true);
    noPhotoEgress(traffic);
  });

  test(`account ${locale}: decoded own photo stays a draft on cancel/quota, deliberate save syncs only its owner and account edit discloses`, async ({ page, context, baseURL }) => {
    const traffic=await setup(context,baseURL!,locale);
    await start(page,locale,20);
    await expect(page.getByTestId('voice-home-mic')).toHaveAttribute('data-full-day-recap','true');
    await expect.poll(()=>traffic.uploads.length).toBeGreaterThan(0);
    const baseline=await snapshot(page), buffer=await png(page);
    await open(page,locale);
    await photoFile(page,Buffer.from('not a photo'));
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await expect(dialog(page).getByRole('button',{name:c.save})).toBeDisabled();
    expect(await snapshot(page)).toEqual(baseline);noPhotoEgress(traffic);
    await photoFile(page,buffer);await expect(dialog(page).getByTestId('visual-meal-photo-preview')).toBeVisible();
    noPhotoEgress(traffic);expect(await snapshot(page)).toEqual(baseline);
    await close(page);expect(await snapshot(page)).toEqual(baseline);noPhotoEgress(traffic);
    await open(page,locale);await photoFile(page,buffer);
    const preview=dialog(page).getByTestId('visual-meal-photo-preview');await expect(preview).toBeVisible();
    const encoded=(await preview.getAttribute('src'))!;expect(encoded).toMatch(/^data:image\/jpeg;base64,/);
    await page.evaluate(key=>{
      const set=Storage.prototype.setItem;
      Object.defineProperty(window,'__allowPhotoSave',{value:false,writable:true});
      Storage.prototype.setItem=function(k,v){if(k===key&&!(window as unknown as {__allowPhotoSave:boolean}).__allowPhotoSave)throw new DOMException('Quota','QuotaExceededError');return set.call(this,k,v)};
    },momentsKey);
    await dialog(page).getByRole('button',{name:c.save}).click();
    await expect(dialog(page).getByRole('alert')).toContainText(c.quota);
    await expect(preview).toHaveAttribute('src',encoded);
    expect(await snapshot(page)).toEqual(baseline);noPhotoEgress(traffic);
    await page.evaluate(()=>{(window as unknown as {__allowPhotoSave:boolean}).__allowPhotoSave=true});
    await dialog(page).getByRole('button',{name:c.save}).click();await expect(dialog(page)).toHaveCount(0);
    const saved=(await rows(page)).find(r=>r.id!==old.id)!;
    expect(saved).toMatchObject({date,mealSelection:{kind:'own-photo'},imageUrl:encoded});
    expect(await rows(page)).toHaveLength(2);
    await expect.poll(()=>traffic.uploads.some(u=>u.user_id===A&&u.moments.some(m=>m.id===saved.id&&m.imageUrl===encoded))).toBe(true);
    expect(traffic.uploads.every(u=>u.user_id===A)).toBe(true);expect(traffic.api).toEqual([]);expect(JSON.stringify(traffic.other)).not.toContain(encoded);
    await journal(page).click();await page.getByTestId(`timeline-moment-${saved.id}`).click();
    const detail=page.getByTestId('moment-detail-modal');await detail.getByRole('button',{name:c.edit,exact:true}).click();
    await expect(dialog(page).getByTestId('account-photo-disclosure')).toHaveText(c.disclosure);
    await expect(dialog(page).getByTestId('visual-meal-photo-preview')).toHaveAttribute('src',encoded);
    await close(page);expect((await rows(page)).find(r=>r.id===saved.id)?.imageUrl).toBe(encoded);
    await page.reload();await sameAccount(page,locale,A);
    expect((await rows(page)).find(r=>r.id===saved.id)?.imageUrl).toBe(encoded);
  });

  test(`account ${locale}: queued canceled save and stale same-owner generation cannot write or sync`, async ({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale);await start(page,locale);
    await expect.poll(()=>traffic.uploads.length).toBeGreaterThan(0);
    const before=await snapshot(page), buffer=await png(page);
    await open(page,locale);await photoFile(page,buffer);await expect(dialog(page).getByTestId('visual-meal-photo-preview')).toBeVisible();
    await page.evaluate(()=>{
      void navigator.locks.request('rhythm-device-journal-v1',()=>new Promise<void>(resolve=>{Object.defineProperty(window,'__releasePhotoLock',{value:resolve,configurable:true})}));
    });
    await expect.poll(()=>page.evaluate(()=>Boolean((window as unknown as {__releasePhotoLock?:unknown}).__releasePhotoLock))).toBe(true);
    await dialog(page).getByRole('button',{name:c.save}).click();
    await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(l=>l.name==='rhythm-device-journal-v1')))).toBe(true);
    await close(page);
    await page.evaluate(()=>{(window as unknown as {__releasePhotoLock:()=>void}).__releasePhotoLock()});
    await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>{}));
    expect(await snapshot(page)).toEqual(before);noPhotoEgress(traffic);
    await expect(page.getByTestId('moment-persistence-error')).toHaveCount(0);
    await open(page,locale);await photoFile(page,buffer);await expect(dialog(page).getByTestId('visual-meal-photo-preview')).toBeVisible();
    // Same identity, different generation (ABA) before a storage event reaches
    // this old renderer. The existing journal scope lock must reject the save.
    await page.evaluate(async key=>{await navigator.locks.request('rhythm-device-journal-v1',()=>{
      const scope=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify({...scope,generation:'synthetic-photo-reauthenticated-a'}));
    })},scopeKey);
    await dialog(page).getByRole('button',{name:c.save}).click();
    await expect(dialog(page).getByRole('alert')).toContainText(c.conflict);
    expect(await snapshot(page)).toEqual(before);noPhotoEgress(traffic);
    await close(page);await page.reload();await sameAccount(page,locale,A);await expect(direct(page)).toBeVisible();
    await open(page,locale);await photoFile(page,buffer);await expect(dialog(page).getByTestId('visual-meal-photo-preview')).toBeVisible();
    await dialog(page).getByRole('button',{name:c.save}).click();await expect(dialog(page)).toHaveCount(0);
    expect((await rows(page)).filter(r=>r.mealSelection?.kind==='own-photo')).toHaveLength(1);
  });

  test(`account ${locale}: a stale credential blocks new direct actions and an open photo draft`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale);await start(page,locale);
    await expect.poll(()=>traffic.uploads.length).toBeGreaterThan(0);
    const before=await snapshot(page);
    const sessionRaw=await page.evaluate(()=>localStorage.getItem('cary_auth_session_v1')!);
    // Same visible identity and generation, but malformed credential, between
    // render and click. The real DOM handlers must reject both new actions.
    await page.evaluate(()=>{
      const key='cary_auth_session_v1', old=JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key,JSON.stringify({...old,access_token:''}));
      (document.querySelector('[data-testid="today-account-photo"]') as HTMLButtonElement).click();
      (document.querySelector('[data-testid="today-account-journal"]') as HTMLButtonElement).click();
    });
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByTestId('timeline-heading')).toHaveCount(0);
    await page.evaluate(raw=>localStorage.setItem('cary_auth_session_v1',raw),sessionRaw);
    await page.reload();await sameAccount(page,locale,A);
    await open(page,locale);await photoFile(page,await png(page));await expect(dialog(page).getByTestId('visual-meal-photo-preview')).toBeVisible();
    await page.evaluate(()=>{
      const key='cary_auth_session_v1',old=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify({...old,refresh_token:''}));
    });
    await dialog(page).getByRole('button',{name:c.save}).click();
    await expect(dialog(page).getByRole('alert')).toContainText(c.conflict);
    expect(await snapshot(page)).toEqual(before);noPhotoEgress(traffic);
    await close(page);await page.evaluate(raw=>localStorage.setItem('cary_auth_session_v1',raw),sessionRaw);
  });

  test(`account ${locale}: a pending photo cannot follow A→guest→B→A; guest editor remains unchanged`,async({page,context,baseURL})=>{
    const traffic=await setup(context,baseURL!,locale);
    await page.addInitScript(()=>{
      const decode=HTMLImageElement.prototype.decode, queue:(()=>Promise<void>)[]=[];
      HTMLImageElement.prototype.decode=function(){if(!this.src.startsWith('blob:'))return decode.call(this);return new Promise<void>((resolve,reject)=>queue.push(()=>decode.call(this).then(resolve,reject)))};
      Object.defineProperty(window,'__pendingPhoto',{value:()=>queue.length});
      Object.defineProperty(window,'__releasePhoto',{value:()=>Promise.all(queue.splice(0).map(fn=>fn()))});
    });
    await start(page,locale);await expect.poll(()=>traffic.uploads.length).toBeGreaterThan(0);
    const firstGeneration=await generation(page);
    await open(page,locale);await photoFile(page,await png(page));
    await expect.poll(()=>page.evaluate(()=>(window as unknown as {__pendingPhoto:()=>number}).__pendingPhoto())).toBe(1);
    await expect(dialog(page).getByRole('button',{name:c.save})).toBeDisabled();
    const second=await context.newPage();await start(second,locale);
    const logout=async()=>{
      // Hold the real logout request until the choice UI has rendered. A visible
      // but enabled guest action would silently ignore a click while logout is busy.
      let release!: () => void;
      let received!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      const entered = new Promise<void>(resolve => { received = resolve; });
      await second.route('**/auth/v1/logout', async route => {
        received();await held;await route.fulfill({ status: 204 });
      }, { times: 1 });
      await second.getByRole('button',{name:c.account}).click();
      await second.getByRole('button',{name:c.signout,exact:true}).click();
      try {
        await entered;
        await expect(second.getByRole('button',{name:c.guest})).toBeDisabled();
        await expect(second.getByRole('button',{name:c.device})).toBeDisabled();
        await expect(dialog(second)).toHaveCount(0);
      } finally {release();}
    };
    const guest=async()=>{await second.getByRole('button',{name:c.guest}).click();await expect(dialog(second)).toBeVisible();await expect(dialog(second).getByText(c.local)).toBeVisible();await expect(dialog(second).getByTestId('account-photo-disclosure')).toHaveCount(0)};
    const login=async(id:string)=>{await second.getByRole('button',{name:c.account}).click();await second.getByRole('button',{name:new RegExp(`^${c.signin}`)}).click();await second.getByLabel(c.email).fill(`${id}@example.invalid`);await second.getByLabel(c.password).fill('synthetic-password');await second.getByRole('button',{name:c.signin,exact:true}).click();await sameAccount(second,locale,id)};
    await logout();await guest();await dialog(second).getByTestId('visual-dish-falafel-plate').click();await dialog(second).getByRole('button',{name:c.save}).click();await expect(dialog(second)).toHaveCount(0);
    await expect(direct(second)).toHaveCount(0);await expect(second.getByTestId('guest-day-journey')).toBeVisible();
    await login(B);await expect(direct(second)).toBeVisible();
    await expect.poll(()=>rows(second)).toEqual([]);
    await expect(page.getByRole('alert')).toBeVisible();await expect(dialog(page)).toHaveCount(0);
    await page.evaluate(()=>(window as unknown as {__releasePhoto:()=>Promise<void[]>}).__releasePhoto());
    noPhotoEgress(traffic);
    expect(traffic.uploads.filter(u=>u.user_id===B).every(u=>u.moments.length===0)).toBe(true);
    await logout();await guest();await close(second);await login(A);
    await expect.poll(()=>generation(second)).not.toBe(firstGeneration);
    await expect.poll(()=>rows(second)).toEqual([old]);
    await expect(direct(second)).toBeVisible();await expect(dialog(page)).toHaveCount(0);
    expect(traffic.uploads.filter(u=>u.user_id===A).every(u=>u.moments.every(m=>m.id===old.id))).toBe(true);
    noPhotoEgress(traffic);
  });
}

test('account journal shortcut never redirects a stale rendered today to yesterday after midnight', async({page,context,baseURL})=>{
  const recorded={...old,id:'existing-today',date};
  const traffic=await setup(context,baseURL!,'en',[old,recorded]);
  await start(page,'en',23);await expect.poll(()=>traffic.uploads.length).toBeGreaterThan(0);
  const before=await snapshot(page);await expect(journal(page)).toHaveAccessibleName(C.en.today);
  await page.clock.setFixedTime(new Date('2026-01-10T00:00:00Z'));
  await journal(page).click();
  await expect(page.getByTestId('timeline-moment-existing-today')).toBeVisible();
  await expect(page.getByTestId('timeline-moment-existing-older')).toBeVisible();
  await expect(page.getByTestId('timeline-day-focus-reset')).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);noPhotoEgress(traffic);
});
