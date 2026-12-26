import { test, expect, type Page } from './support/scopedTest';

const mealsKey = 'nimmapp_moments_v2';
async function startGuest(page: Page) {
  await page.goto('/');
  await page.getByTestId('ui-language-choice').filter({ visible:true }).getByRole('button',{name:'English',exact:true}).click();
  await page.getByRole('button',{name:/Log your first meal/}).click();
  await page.getByTestId('visual-meal-dialog').getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  await expect(page.getByTestId('guest-day-hub')).toBeVisible();
}
async function chooseMeal(page: Page, category: string, dish: string) {
  await page.getByTestId('guest-meal-'+category).click();
  await page.getByTestId('visual-dish-'+dish).click();
}
const saveMeal = (page: Page) => page.getByTestId('visual-meal-dialog').getByRole('button',{name:'Save meal',exact:true}).click();
const dishes = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]').map((m: {mealSelection?:{id:string}}) => m.mealSelection?.id).sort(), mealsKey);

test('two already-open guests retain unrelated concurrent meals and reload correctly', async ({ context, page }) => {
  await startGuest(page);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByTestId('guest-day-hub')).toBeVisible();
  await Promise.all([chooseMeal(page,'breakfast','shakshuka'),chooseMeal(other,'lunch','vegetable-couscous')]);
  // Hold the real origin lock long enough to queue both user actions.
  await page.evaluate(() => new Promise<void>(ready => {
    void navigator.locks.request('rhythm-device-journal-v1', async () => {
      await new Promise<void>(release => {
        (window as typeof window & {releaseJournalTestLock?:()=>void}).releaseJournalTestLock=release;
        ready();
      });
    });
  }));
  await Promise.all([saveMeal(page), saveMeal(other)]);
  await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
  await expect(other.getByTestId('visual-meal-dialog')).toBeVisible();
  await page.evaluate(() => (window as typeof window & {releaseJournalTestLock?:()=>void}).releaseJournalTestLock?.());
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  await expect(other.getByTestId('visual-meal-dialog')).toHaveCount(0);
  await expect.poll(() => dishes(page)).toEqual(['shakshuka','vegetable-couscous']);
  await page.reload();
  await expect(page.getByTestId('guest-day-hub')).toBeVisible();
  await expect.poll(() => dishes(page)).toEqual(['shakshuka','vegetable-couscous']);
});

test('stale guest keeps its draft on account transition, cannot write into the mocked account', async ({ context, page, baseURL }) => {
  const accountWrites: string[][] = [];
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(baseURL!)) return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password')) return route.fulfill({status:200,json:{access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'cross-tab-qa-local',email:'synthetic@example.invalid'}}});
    if(url.includes('/rest/v1/cary_memory')) {
      if(route.request().method()==='POST') {
        const payload = route.request().postDataJSON();
        accountWrites.push(payload.moments.map((m: {mealSelection?:{id:string}}) => m.mealSelection?.id));
        return route.fulfill({status:201,body:''});
      }
      return route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    }
    return route.abort();
  });
  await startGuest(page);
  await chooseMeal(page,'breakfast','shakshuka');
  await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  await page.evaluate(()=>localStorage.setItem('cary_onboarding_v2_complete','true'));
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByTestId('guest-day-hub')).toBeVisible();
  await chooseMeal(page,'lunch','vegetable-couscous');
  await other.getByRole('button',{name:'Open account'}).click();
  await other.getByRole('button',{name:/^Sign in/}).click();
  await other.getByLabel('Email address').fill('synthetic@example.invalid');
  await other.getByLabel('Password').fill('synthetic-password');
  await other.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect.poll(()=>accountWrites.length).toBeGreaterThan(0);
  await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog').getByRole('alert')).toContainText('was not saved');
  expect(await dishes(other)).toEqual([]);
  expect(accountWrites.flat()).toEqual([]);
  // The stale guest cannot bypass the write guard via the export path.
  await page.getByTestId('visual-meal-dialog').getByRole('button',{name:'Close',exact:true}).click();
  let downloads=0;
  page.on('download',()=>downloads++);
  await page.getByTestId('personal-data-export').filter({visible:true}).click();
  await expect(page.getByText('Journal changed. Reload before exporting.',{exact:true}).filter({visible:true})).toBeVisible();
  expect(downloads).toBe(0);
  // An old deployed guest tab does not know the new lock or namespace. Its
  // global v1 write must neither be imported by reload nor reach new cloud.
  await page.evaluate(() => localStorage.setItem('nimmapp_moments_v1', JSON.stringify([{
    id:'legacy-stale', title:'private old guest', date:'2026-12-24', time:'', category:'meal',
    tags:[], imageUrl:'', mealSelection:{kind:'catalog',id:'shakshuka'}, createdAt:1,
  }])));
  const before = accountWrites.length;
  await other.reload();
  await expect.poll(()=>accountWrites.length).toBeGreaterThan(before);
  expect(await dishes(other)).toEqual([]);
  expect(accountWrites.flat()).toEqual([]);
});

test('unknown legacy account records are quarantined and remote alone is synchronized', async ({ context,page,baseURL }) => {
  const unknown=JSON.stringify([{id:'unknown-legacy',title:'Private legacy guest',date:'2026-12-24',time:'',category:'meal',imageUrl:'',tags:[]}]);
  const remoteMeal={id:'remote-verified',title:'Verified account dish',date:'2026-12-24',time:'12:00',category:'lunch',imageUrl:'',tags:[],createdAt:1};
  const uploads: unknown[][]=[];
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/rest/v1/cary_memory')){
      if(route.request().method()==='POST'){
        uploads.push(route.request().postDataJSON().moments);
        return route.fulfill({status:201,body:''});
      }
      return route.fulfill({status:200,json:[{moments:[remoteMeal],check_ins:[]}]});
    }
    return route.abort();
  });
  await context.addInitScript(raw=>{
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-only',email:'qa@example.invalid'},access_token:'synthetic',refresh_token:'synthetic',expires_at:Math.floor(Date.now()/1000)+3600}));
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('nimmapp_moments_v1',raw);
  },unknown);
  await page.goto('/');
  await expect.poll(()=>uploads.length).toBeGreaterThan(0);
  expect(uploads[0]).toEqual([remoteMeal]);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_moments_v2')||'[]'))).toEqual([remoteMeal]);
  const quarantine=await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_unclaimed_journal_quarantine_v1')||'[]'));
  expect(quarantine).toContainEqual({key:'nimmapp_moments_v1',raw:unknown});
  await expect(page.getByText('Private legacy guest',{exact:true})).toHaveCount(0);
  await page.reload();
  await expect.poll(()=>uploads.length).toBeGreaterThan(1);
  expect(uploads.every(payload=>JSON.stringify(payload)===JSON.stringify([remoteMeal]))).toBe(true);
});

test('queued guest cancellation cannot write a meal after the dialog closes', async({context,page})=>{
  await startGuest(page);
  const other=await context.newPage();
  await other.goto('/');
  await expect(other.getByTestId('guest-day-hub')).toBeVisible();
  await chooseMeal(page,'breakfast','shakshuka');
  await other.evaluate(()=>new Promise<void>(ready=>{
    void navigator.locks.request('rhythm-device-journal-v1',async()=>{
      await new Promise<void>(release=>{
        (window as typeof window & {releaseJournalTestLock?:()=>void}).releaseJournalTestLock=release;ready();
      });
    });
  }));
  await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();
  await page.getByTestId('visual-meal-dialog').getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  await other.evaluate(()=>(window as typeof window & {releaseJournalTestLock?:()=>void}).releaseJournalTestLock?.());
  // A second lock acquisition proves the cancelled writer had its turn.
  await other.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  expect(await dishes(page)).toEqual([]);
});

test('stale meal edit cannot resurrect a record deleted by another guest tab',async({context,page})=>{
  await startGuest(page);
  await chooseMeal(page,'breakfast','shakshuka');
  await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  const id=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]')[0].id,mealsKey);
  const other=await context.newPage();
  await other.goto('/');
  const tile=(p:Page)=>p.locator(`[data-visual-moment-id="${id}"]`);
  await tile(page).click();
  await page.getByTestId('moment-detail-modal').getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByTestId('visual-meal-dialog').getByRole('button',{name:'Dinner',exact:true}).click();
  await tile(other).click();
  other.once('dialog',dialog=>dialog.accept());
  await other.getByTestId('moment-detail-modal').getByRole('button',{name:'Delete',exact:true}).click();
  await expect(other.getByTestId('moment-detail-modal')).toHaveCount(0);
  expect(await dishes(other)).toEqual([]);
  await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog').getByRole('alert')).toContainText('was not saved');
  expect(await dishes(page)).toEqual([]);
});

test('in-flight account GET and POST finish in account scope before queued logout, never with new guest bytes', async ({ context, page, baseURL }) => {
  const remoteMeal={id:'mock-account-only', title:'Synthetic account meal', label:'Lunch', date:'2026-12-24',time:'12:00',category:'lunch',imageUrl:'',tags:[],createdAt:1};
  const uploads: unknown[][]=[];
  let releaseGet!: () => void, releasePost!: () => void;
  let getStarted=false, postStarted=false;
  const getGate=new Promise<void>(resolve=>{releaseGet=resolve;});
  const postGate=new Promise<void>(resolve=>{releasePost=resolve;});
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:{access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-race',email:'qa-race@example.invalid'}}});
    if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});
    if(url.includes('/rest/v1/cary_memory')){
      if(route.request().method()==='POST'){
        uploads.push(route.request().postDataJSON().moments);
        postStarted=true;await postGate;
        return route.fulfill({status:201,body:''});
      }
      getStarted=true;await getGate;
      return route.fulfill({status:200,json:[{moments:[remoteMeal],check_ins:[]}]});
    }
    return route.abort();
  });
  await startGuest(page);
  await page.evaluate(()=>localStorage.setItem('cary_onboarding_v2_complete','true'));
  await page.getByRole('button',{name:'Open account'}).click();
  await page.getByRole('button',{name:/^Sign in/}).click();
  await page.getByLabel('Email address').fill('qa-race@example.invalid');
  await page.getByLabel('Password').fill('synthetic-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect.poll(()=>getStarted).toBe(true);
  await page.getByRole('button',{name:'Open account'}).click();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  // Observe the actual lock queue: a logout cannot activate another scope
  // before the in-flight cloud sync has completed its verified commit.
  await expect.poll(()=>page.evaluate(async()=> (await navigator.locks.query()).pending?.some(lock=>lock.name==='rhythm-device-journal-v1'))).toBe(true);
  releaseGet();
  await expect.poll(()=>postStarted).toBe(true);
  expect(uploads[0]).toEqual([remoteMeal]);
  await expect(page.getByRole('button',{name:/Log your first meal/})).toHaveCount(0);
  releasePost();
  await page.getByRole('button',{name:/Log your first meal/}).click();
  await page.getByTestId('visual-meal-dialog').getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.getByTestId('guest-day-hub')).toBeVisible();
  expect(await dishes(page)).toEqual([]);
  await chooseMeal(page,'breakfast','shakshuka');await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  expect(await dishes(page)).toEqual(['shakshuka']);
  expect(uploads.every(payload=>JSON.stringify(payload)===JSON.stringify([remoteMeal]))).toBe(true);
});

test('missing browser lock support fails closed, leaves persisted history untouched', async ({ page }) => {
  const raw=JSON.stringify([{id:'legacy-local',title:'Private local history',date:'2026-12-24',time:'',tags:[]}]);
  await page.addInitScript(raw=>{
    Object.defineProperty(navigator,'locks',{value:undefined});
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','guest');
    localStorage.setItem('nimmapp_moments_v1',raw);
  },raw);
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('The browser could not acquire the protection needed to access this journal.');
  expect(await page.evaluate(()=>localStorage.getItem('nimmapp_moments_v1'))).toBe(raw);
  expect(await page.evaluate(()=>localStorage.getItem('nimmapp_moments_v2'))).toBeNull();
  await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);
});

test('two returning account tabs serialize refresh of rotating synthetic credentials', async ({ context, page, baseURL }) => {
  let refreshes=0, release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const originalMeal={id:'known-account-meal',title:'Known local account meal',label:'Lunch',date:'2026-12-24',time:'12:00',category:'lunch',tags:[],createdAt:1,imageUrl:''};
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=refresh_token')){
      refreshes++;
      if(refreshes!==1)return route.fulfill({status:401,json:{error:'rotated credential'}});
      expect(route.request().postDataJSON().refresh_token).toBe('synthetic-expired-refresh');
      await gate;
      return route.fulfill({status:200,json:{access_token:'synthetic-fresh-token',refresh_token:'synthetic-rotated-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-refresh',email:'qa-refresh@example.invalid'}}});
    }
    if(url.includes('/rest/v1/cary_memory')) {
      if(route.request().method()==='POST')return route.fulfill({status:201,body:''});
      return route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    }
    return route.abort();
  });
  await context.addInitScript(meal=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-refresh',email:'qa-refresh@example.invalid'},access_token:'synthetic-expired',refresh_token:'synthetic-expired-refresh',expires_at:1}));
    localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'qa-refresh-generation',mode:'account',accountId:'qa-refresh'}));
    localStorage.setItem('nimmapp_moments_v2',JSON.stringify([meal]));
  },originalMeal);
  await page.goto('/');
  await expect.poll(()=>refreshes).toBe(1);
  const other=await context.newPage();await other.goto('/');
  await expect.poll(()=>other.evaluate(async()=>(await navigator.locks.query()).pending?.some(lock=>lock.name==='rhythm-device-journal-v1'))).toBe(true);
  release();
  await expect(page.getByRole('button',{name:'Open account'})).toContainText('qa-refresh@example.invalid');
  await expect(other.getByRole('button',{name:'Open account'})).toContainText('qa-refresh@example.invalid');
  expect(refreshes).toBe(1);
  expect(await other.evaluate(()=>JSON.parse(localStorage.getItem('cary_auth_session_v1')||'{}').refresh_token)).toBe('synthetic-rotated-refresh');
  expect(await other.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),mealsKey)).toEqual([originalMeal]);
});

test('legacy same-mode account identity change hides cached account and blocks sharing', async ({context,page,baseURL})=>{
  const accountMeal={id:'private-account-a',title:'Private account A meal',label:'Lunch',date:'2026-12-24',time:'12:00',category:'lunch',tags:[],createdAt:1,imageUrl:''};
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/rest/v1/cary_memory'))return route.request().method()==='POST' ? route.fulfill({status:201,body:''}) : route.fulfill({status:200,json:[{moments:[accountMeal],check_ins:[]}]});
    return route.abort();
  });
  await context.addInitScript(()=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-account-a',email:'qa-a@example.invalid'},access_token:'synthetic-a',refresh_token:'synthetic-a-refresh',expires_at:Math.floor(Date.now()/1000)+3600}));
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{localStorage.setItem('qa-stale-copy','copied');}}});
  });
  await page.goto('/');
  await expect(page.getByRole('button',{name:'Open account'})).toContainText('qa-a@example.invalid');
  await page.getByTestId('desktop-moments-nav').or(page.getByTestId('mobile-moments-nav')).filter({visible:true}).click();
  await page.getByTestId('timeline-moment-private-account-a').click();
  await expect(page.getByTestId('moment-detail-modal')).toBeVisible();
  const other=await context.newPage();
  await other.goto('/');
  await expect(other.getByRole('button',{name:'Open account'})).toContainText('qa-a@example.invalid');
  // The old application can mutate the session key in the same event turn
  // as a stale clipboard click, before a storage/focus notification arrives.
  await page.evaluate(()=>{
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-account-b',email:'qa-b@example.invalid'},access_token:'synthetic-b',refresh_token:'synthetic-b-refresh',expires_at:Math.floor(Date.now()/1000)+3600}));
    Array.from(document.querySelectorAll('button')).find(button=>button.textContent?.trim()==='Share')?.click();
  });
  await expect(page.getByRole('button',{name:'Copy failed',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('qa-stale-copy'))).toBeNull();
  // Another real tab's same-mode identity write notifies and conceals the
  // obsolete account even if it did not attempt a journal mutation.
  await other.evaluate(()=>localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-account-c',email:'qa-c@example.invalid'},access_token:'synthetic-c',refresh_token:'synthetic-c-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await expect(page.getByRole('alert')).toContainText('The account or journal storage changed');
  await expect(page.getByTestId('moment-detail-modal')).toHaveCount(0);
  await expect(page.getByText('Private account A meal',{exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('qa-stale-copy'))).toBeNull();
});

test('queued visual check-in cancellation and reopening never apply the cancelled delta', async({context,page})=>{
  // The runner's timezone differs from the browser's synthetic CI timezone.
  // Derive the timestamp in the actual context so this always exercises 06:00.
  const localMorning=await page.evaluate(()=>new Date(2026,0,9,6).getTime());
  await page.clock.install({time:new Date(localMorning)});
  await startGuest(page);
  expect(await page.evaluate(()=>[new Date().getDate(),new Date().getHours()])).toEqual([9,6]);
  const other=await context.newPage();await other.goto('/');
  await expect(other.getByTestId('guest-day-hub')).toBeVisible();
  const check=page.getByTestId('visual-check-in-dialog');
  await page.getByTestId('today-visual-check-in').click();
  await expect(check.getByTestId('visual-sleep-check-in')).toBeVisible();
  await check.getByRole('button',{name:'As usual',exact:true}).click();
  await other.evaluate(()=>new Promise<void>(ready=>{
    void navigator.locks.request('rhythm-device-journal-v1',async()=>{
      await new Promise<void>(release=>{
        (window as typeof window & {releaseJournalTestLock?:()=>void}).releaseJournalTestLock=release;ready();
      });
    });
  }));
  await check.getByRole('button',{name:'Save answers',exact:true}).click();
  await check.getByRole('button',{name:'Close',exact:true}).click();
  await expect(check).toHaveCount(0);
  await page.getByTestId('today-visual-check-in').click();
  await expect(check.getByTestId('visual-sleep-check-in')).toBeVisible();
  await check.getByRole('button',{name:'Refreshed',exact:true}).click();
  await other.evaluate(()=>(window as typeof window & {releaseJournalTestLock?:()=>void}).releaseJournalTestLock?.());
  await other.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  await expect(check).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_checkins_v2')||'[]'))).toEqual([]);
  await check.getByRole('button',{name:'Save answers',exact:true}).click();
  await expect(check).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_checkins_v2')||'[]'))).toEqual([
    expect.objectContaining({sleep:{wakeFeeling:'refreshed'}}),
  ]);
});

test('failed refresh locks known account cache, rejects another verified account, and restores only the same verified owner', async ({ context,page,baseURL }) => {
  const localMeal={id:'known-owner-unsynced',title:'Synthetic unsynchronized owner data',label:'Lunch',date:'2026-12-24',time:'12:00',category:'lunch',tags:[],createdAt:1,imageUrl:''};
  const uploads: unknown[][]=[];
  let refreshes=0;
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=refresh_token')){refreshes++;return route.fulfill({status:401,json:{error:'expired synthetic credential'}});}
    if(url.includes('/auth/v1/token?grant_type=password')){
      const email=route.request().postDataJSON().email;
      const owner=email==='owner@example.invalid'?'qa-auth-owner':'qa-different-owner';
      return route.fulfill({status:200,json:{access_token:'synthetic-'+owner,refresh_token:'synthetic-refresh-'+owner,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:owner,email}}});
    }
    if(url.includes('/rest/v1/cary_memory')){
      if(route.request().method()==='POST'){
        const data=route.request().postDataJSON();expect(data.user_id).toBe('qa-auth-owner');uploads.push(data.moments);
        return route.fulfill({status:201,body:''});
      }
      return route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    }
    return route.abort();
  });
  await context.addInitScript(meal=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-auth-owner',email:'owner@example.invalid'},access_token:'synthetic-expired',refresh_token:'synthetic-expired-refresh',expires_at:1}));
    localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'qa-expired-generation',mode:'account',accountId:'qa-auth-owner'}));
    localStorage.setItem('nimmapp_moments_v2',JSON.stringify([meal]));
  },localMeal);
  await page.goto('/');
  const notice=page.getByText('Your session could not be verified.',{exact:false});
  await expect(notice).toBeVisible();
  await expect(page.getByTestId('personal-data-export')).toHaveCount(0);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),mealsKey)).toEqual([localMeal]);
  const locked=await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}'));
  expect(locked.mode).toBe('locked-account');expect(locked.generation).not.toBe('qa-expired-generation');
  expect(refreshes).toBe(1);expect(uploads).toEqual([]);
  await page.reload();await expect(notice).toBeVisible();expect(refreshes).toBe(1);
  await page.getByLabel('Email address').fill('other@example.invalid');
  await page.getByLabel('Password').fill('synthetic-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.locator('#account-form-feedback')).toBeVisible();
  await expect(notice).toBeVisible();
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),mealsKey)).toEqual([localMeal]);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}'))).toEqual(locked);
  expect(uploads).toEqual([]);
  await page.getByLabel('Email address').fill('owner@example.invalid');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('button',{name:'Open account'})).toContainText('owner@example.invalid');
  await expect.poll(()=>uploads.length).toBeGreaterThan(0);
  expect(uploads[0]).toEqual([localMeal]);
  const active=await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}'));
  expect(active).toMatchObject({mode:'account',accountId:'qa-auth-owner'});
  expect(active.generation).not.toBe(locked.generation);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),mealsKey)).toEqual([localMeal]);
});

for(const fault of ['malformed-remote','malformed-baseline'] as const){
  test(`cloud sync fails closed without POST when the ${fault} journal is ambiguous`,async({context,page,baseURL})=>{
    const localMeal={id:'known-local-safe',title:'Synthetic local record',label:'Lunch',date:'2026-12-24',time:'12:00',category:'lunch',tags:[],createdAt:1,imageUrl:''};
    let gets=0,posts=0;
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(url.startsWith(baseURL!))return route.continue();
      if(url.includes('/rest/v1/cary_memory')){
        if(route.request().method()==='POST'){posts++;return route.fulfill({status:201,body:''});}
        gets++;
        return route.fulfill({status:200,json:fault==='malformed-remote'?[{moments:{unexpected:true},check_ins:[]}]:[{moments:[],check_ins:[]}]});
      }
      return route.abort();
    });
    await context.addInitScript(({meal,fault})=>{
      if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
      localStorage.setItem('rhythm_ui_language_v2','en');
      localStorage.setItem('cary_access_mode_v1','account');
      localStorage.setItem('cary_onboarding_v2_complete','true');
      localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-cloud-validation',email:'qa-cloud@example.invalid'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600}));
      localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'qa-cloud-validation-generation',mode:'account',accountId:'qa-cloud-validation'}));
      localStorage.setItem('nimmapp_moments_v2',JSON.stringify([meal]));
      if(fault==='malformed-baseline')localStorage.setItem('nimmapp_cloud_sync_baseline_v2','{"moments":{},"checkIns":[]}');
    },{meal:localMeal,fault});
    await page.goto('/');
    await expect.poll(()=>gets).toBeGreaterThan(0);
    // Acquire after the actual async cloud read completes; no arbitrary sleep.
    await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
    expect(posts).toBe(0);
    expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]'),mealsKey)).toEqual([localMeal]);
    expect(await page.evaluate(()=>localStorage.getItem('nimmapp_cloud_sync_baseline_v2'))).toBe(fault==='malformed-baseline'?'{"moments":{},"checkIns":[]}':null);
  });
}

test('already-open account tab uses fresh rotated credential for its own durable favorite edit',async({context,page,baseURL})=>{
  const localMeal={id:'known-rotate-meal',title:'Synthetic account meal',label:'Lunch',date:'2026-12-24',time:'12:00',category:'lunch',tags:[],createdAt:1,imageUrl:''};
  const uploads:{from:Page,credential:string|undefined,moments:{id:string,isFavorite?:boolean}[]}[]=[];
  let refreshes=0;
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=refresh_token')){
      refreshes++;
      return route.fulfill({status:200,json:{access_token:'synthetic-rotated-token',refresh_token:'synthetic-rotated-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-active-rotate',email:'qa-active@example.invalid'}}});
    }
    if(url.includes('/rest/v1/cary_memory')){
      if(route.request().method()==='POST'){
        uploads.push({from:route.request().frame().page(),credential:route.request().headers().authorization,moments:route.request().postDataJSON().moments});
        return route.fulfill({status:201,body:''});
      }
      return route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    }
    return route.abort();
  });
  await context.addInitScript(meal=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-active-rotate',email:'qa-active@example.invalid'},access_token:'synthetic-initial-token',refresh_token:'synthetic-initial-refresh',expires_at:Math.floor(Date.now()/1000)+180}));
    localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'qa-active-rotate-generation',mode:'account',accountId:'qa-active-rotate'}));
    localStorage.setItem('nimmapp_moments_v2',JSON.stringify([meal]));
  },localMeal);
  await page.goto('/');await expect(page.getByRole('button',{name:'Open account'})).toContainText('qa-active@example.invalid');
  const other=await context.newPage();await other.goto('/');
  await expect(other.getByRole('button',{name:'Open account'})).toContainText('qa-active@example.invalid');
  await expect.poll(()=>uploads.some(item=>item.from===other&&item.credential==='Bearer synthetic-initial-token')).toBe(true);
  await other.getByTestId('desktop-moments-nav').or(other.getByTestId('mobile-moments-nav')).filter({visible:true}).click();
  await other.getByTestId('timeline-moment-known-rotate-meal').click();
  await page.clock.setFixedTime(new Date(Date.now()+240_000));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>refreshes).toBe(1);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cary_auth_session_v1')||'{}').access_token)).toBe('synthetic-rotated-token');
  await other.getByTestId('moment-detail-modal').getByRole('button',{name:'Favorite',exact:true}).click();
  await expect.poll(()=>other.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]')[0]?.isFavorite,mealsKey)).toBe(true);
  await expect.poll(()=>uploads.some(item=>item.from===other&&item.credential==='Bearer synthetic-rotated-token'&&item.moments.some(meal=>meal.id===localMeal.id&&meal.isFavorite===true))).toBe(true);
  expect(uploads.filter(item=>item.moments.some(meal=>meal.isFavorite)).every(item=>item.credential==='Bearer synthetic-rotated-token')).toBe(true);
});

test('corrupt existing account cache is not sanitized into cloud tombstones',async({context,page,baseURL})=>{
  const raw='[{"id":"valid","title":"Synthetic valid record","date":"2026-12-24","time":""},{"id":"corrupted"}]';
  const baseline='{"moments":[{"id":"corrupted","title":"Previously valid remote","date":"2026-12-24","time":""}],"checkIns":[]}';
  let remoteRequests=0;
  await context.route('**/*',route=>{
    if(route.request().url().startsWith(baseURL!))return route.continue();
    if(route.request().url().includes('/rest/v1/cary_memory'))remoteRequests++;
    return route.abort();
  });
  await context.addInitScript(({raw,baseline})=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2','en');
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-corrupt-cache'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600}));
    localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'qa-corrupt-cache-generation',mode:'account',accountId:'qa-corrupt-cache'}));
    localStorage.setItem('nimmapp_moments_v2',raw);
    localStorage.setItem('nimmapp_cloud_sync_baseline_v2',baseline);
  },{raw,baseline});
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('The stored journal entries could not be validated. The app has stopped rather than risk changing them.');
  await expect(page.locator('#rhythm-startup-reason')).toHaveText('journal-invalid');
  expect(await page.evaluate(key=>localStorage.getItem(key),mealsKey)).toBe(raw);
  expect(await page.evaluate(()=>localStorage.getItem('nimmapp_cloud_sync_baseline_v2'))).toBe(baseline);
  await expect(page.getByTestId('personal-data-export')).toHaveCount(0);
  expect(remoteRequests).toBe(0);
});

test('malformed provider login cannot clear a populated guest journal',async({context,page,baseURL})=>{
  await context.route('**/*',route=>{
    if(route.request().url().startsWith(baseURL!))return route.continue();
    if(route.request().url().includes('/auth/v1/token?grant_type=password'))
      return route.fulfill({status:200,json:{user:{id:'qa-malformed',email:'qa-malformed@example.invalid'}}});
    return route.abort();
  });
  await startGuest(page);await chooseMeal(page,'breakfast','shakshuka');await saveMeal(page);
  await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  const scope=await page.evaluate(()=>localStorage.getItem('nimmapp_journal_scope_v1'));
  const original=await page.evaluate(key=>localStorage.getItem(key),mealsKey);
  await page.getByRole('button',{name:'Open account'}).click();
  await page.getByRole('button',{name:/^Sign in/}).click();
  await page.getByLabel('Email address').fill('qa-malformed@example.invalid');
  await page.getByLabel('Password').fill('synthetic-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.locator('#account-form-feedback')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('nimmapp_journal_scope_v1'))).toBe(scope);
  expect(await page.evaluate(key=>localStorage.getItem(key),mealsKey)).toBe(original);
  expect(await page.evaluate(()=>localStorage.getItem('cary_auth_session_v1'))).toBeNull();
  expect(await page.evaluate(()=>localStorage.getItem('cary_access_mode_v1'))).toBe('guest');
});

for(const absent of ['moments','checkIns'] as const){
  test(`missing ${absent} key with nonempty cloud baseline cannot generate tombstones`,async({context,page,baseURL})=>{
    const meal={id:'known-remote-meal',title:'Synthetic remote meal',label:'Lunch',date:'2026-12-24',time:'12:00',category:'lunch',tags:[],createdAt:1,imageUrl:''};
    const checkIn={id:'known-remote-check',date:'2026-12-24',time:'12:00',timeOfDay:'midday',createdAt:1,wellbeing:{energyLevel:3}};
    const baseline={moments:[meal],checkIns:[checkIn]};
    let gets=0,posts=0;
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(url.startsWith(baseURL!))return route.continue();
      if(url.includes('/rest/v1/cary_memory')){
        if(route.request().method()==='POST'){posts++;return route.fulfill({status:201,body:''});}
        gets++;return route.fulfill({status:200,json:[{moments:[meal],check_ins:[checkIn]}]});
      }
      return route.abort();
    });
    await context.addInitScript(({baseline,absent})=>{
      if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
      localStorage.setItem('rhythm_ui_language_v2','en');
      localStorage.setItem('cary_access_mode_v1','account');
      localStorage.setItem('cary_onboarding_v2_complete','true');
      localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:'qa-key-loss'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600}));
      localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'qa-key-loss-generation',mode:'account',accountId:'qa-key-loss'}));
      if(absent!=='moments')localStorage.setItem('nimmapp_moments_v2',JSON.stringify(baseline.moments));
      if(absent!=='checkIns')localStorage.setItem('nimmapp_checkins_v2',JSON.stringify(baseline.checkIns));
      localStorage.setItem('nimmapp_cloud_sync_baseline_v2',JSON.stringify(baseline));
    },{baseline,absent});
    await page.goto('/');
    await expect.poll(()=>gets).toBeGreaterThan(0);
    await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
    expect(posts).toBe(0);
    const stored=await page.evaluate(()=>({moments:localStorage.getItem('nimmapp_moments_v2'),checks:localStorage.getItem('nimmapp_checkins_v2'),baseline:localStorage.getItem('nimmapp_cloud_sync_baseline_v2')}));
    expect(stored).toEqual({moments:absent==='moments'?null:JSON.stringify(baseline.moments),checks:absent==='checkIns'?null:JSON.stringify(baseline.checkIns),baseline:JSON.stringify(baseline)});
  });
}
