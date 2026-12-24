import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { DailyCheckIn } from '../src/types';
const checkKey='nimmapp_checkins_v2';
test.use({ storageState:{cookies:[],origins:[]}, timezoneId:'UTC' });
const date='2026-01-09';
const now=(h:number)=>new Date(`${date}T${String(h).padStart(2,'0')}:00:00Z`);
const rows=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'[]') as DailyCheckIn[],checkKey);
const obs=(page:Page,id:string)=>page.getByTestId(`journey-select-${id}`);
const dialog=(page:Page)=>page.getByTestId('journey-observation-dialog');
async function start(page:Page,locale:'ar'|'en',hour=20){
  await page.clock.install({time:now(hour)});await page.goto('/');
  await page.getByTestId('ui-language-choice').filter({visible:true}).getByRole('button',{name:locale==='ar'?'العربية':'English',exact:true}).click();
  await page.getByRole('button',{name:locale==='ar'?/سجّل أول وجبة/:/Log your first meal/}).click();
  await expect(page.getByTestId('visual-meal-dialog')).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.getByTestId('guest-day-hub')).toBeVisible();
}
const save=(page:Page)=>dialog(page).getByTestId('journey-answer-save').click();
for(const locale of ['ar','en'] as const){
  test(`nine moments ${locale}: explicit selection, no invented energy/meal, reload, review, edit/remove and export`,async({page})=>{
    await start(page,locale);
    const group=page.getByTestId('journey-phase-grid'); await expect(group.locator('button')).toHaveCount(9);
    await expect(page.getByTestId('journey-extra-energy').locator('button')).toHaveCount(2);
    for(const width of [320,390,1440]){ await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1); }
    const before=await rows(page);
    await obs(page,'morning-focus').focus();await page.keyboard.press('Enter');await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByTestId('journey-answer-save')).toBeDisabled();await dialog(page).getByTestId('journey-answer-focused').click();
    await page.keyboard.press('Escape');await expect(obs(page,'morning-focus')).toBeFocused();expect(await rows(page)).toEqual(before);
    for(const [id,answer] of [['morning-focus','focused'],['afternoon','want-coffee'],['homecoming','hungry'],['evening-routine','ate-snack'],['day-end','satisfied']]){
      await obs(page,id).click();await expect(dialog(page)).toBeVisible();await dialog(page).getByTestId(`journey-answer-${answer}`).click();await save(page);
      await expect(dialog(page)).toHaveCount(0);await expect(page.getByTestId(`journey-step-${id}`)).toHaveAttribute('data-state','recorded');
    }
    const recorded=await rows(page);expect(recorded).toHaveLength(5);expect(recorded.every(row=>Object.keys(row.wellbeing).length===0)).toBe(true);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_moments_v2')??'[]'))).toEqual([]);
    await expect(page.getByTestId('journey-step-evening')).toHaveAttribute('data-state','not-recorded');
    await page.reload();await expect(page.getByTestId('guest-today-review')).toBeVisible();await page.getByTestId('guest-today-review').click();
    await expect(page.getByTestId('guest-review-journey').locator('dl > div')).toHaveCount(5);
    await expect(page.getByTestId('guest-review-journey-day-end')).toContainText(locale==='ar'?'راضٍ':'Satisfied');
    await page.getByTestId('guest-review-back').click();await expect(obs(page,'day-end')).toBeVisible();
    await obs(page,'day-end').click();await expect(dialog(page).getByTestId('journey-answer-satisfied')).toHaveAttribute('aria-pressed','true');
    await dialog(page).getByTestId('journey-answer-okay').click();await save(page);await expect(dialog(page)).toHaveCount(0);
    await obs(page,'afternoon').click();await dialog(page).getByTestId('journey-answer-remove').click();await save(page);await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByTestId('journey-step-afternoon')).toHaveAttribute('data-state','not-recorded');
    await expect(page.getByTestId('journey-step-midday')).toHaveAttribute('data-state','not-recorded');
    const revised=await rows(page);expect(revised).toHaveLength(4);expect(revised.find(row=>row.journeyObservation?.moment==='day-end')?.journeyObservation?.answer).toBe('okay');
    const download=page.waitForEvent('download');await page.getByTestId('personal-data-export').filter({visible:true}).click();
    const data=JSON.parse(await readFile(await (await download).path(),'utf8'));expect(data.checkIns).toEqual(revised);expect(data.moments).toEqual([]);
  });
}
test('phase and midnight boundaries cannot publish a stale draft',async({page})=>{
  await start(page,'en',10);await expect(obs(page,'afternoon')).toBeDisabled();await obs(page,'afternoon').evaluate((el:HTMLElement)=>el.click());await expect(dialog(page)).toHaveCount(0);
  await obs(page,'morning-focus').click();await dialog(page).getByTestId('journey-answer-focused').click();
  await page.clock.setSystemTime(now(11));await save(page);await expect(dialog(page).getByRole('alert')).toContainText('time or date changed');expect(await rows(page)).toEqual([]);await page.keyboard.press('Escape');
  await page.clock.setSystemTime(now(23));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await obs(page,'day-end').click();await dialog(page).getByTestId('journey-answer-okay').click();
  await page.clock.setSystemTime(new Date('2026-01-10T00:00:00Z'));await save(page);await expect(dialog(page).getByRole('alert')).toBeVisible();expect(await rows(page)).toEqual([]);
});
test('cross-tab unrelated answers survive; stale same-slot and queued cancelled draft never overwrite',async({page,context})=>{
  await start(page,'en');const other=await context.newPage();await other.clock.install({time:now(20)});await other.goto('/');await expect(other.getByTestId('guest-day-hub')).toBeVisible();
  await obs(page,'morning-focus').click();await dialog(page).getByTestId('journey-answer-focused').click();
  await obs(other,'afternoon').click();await dialog(other).getByTestId('journey-answer-pause').click();
  await Promise.all([save(page),save(other)]);await expect(dialog(page)).toHaveCount(0);await expect(dialog(other)).toHaveCount(0);expect(await rows(page)).toHaveLength(2);
  await obs(page,'day-end').click();await dialog(page).getByTestId('journey-answer-okay').click();await obs(other,'day-end').click();await dialog(other).getByTestId('journey-answer-satisfied').click();
  await save(other);await expect(dialog(other)).toHaveCount(0);await save(page);await expect(dialog(page).getByRole('alert')).toContainText('changed');await page.keyboard.press('Escape');
  expect((await rows(page)).find(r=>r.journeyObservation?.moment==='day-end')?.journeyObservation?.answer).toBe('satisfied');
  await obs(page,'homecoming').click();await dialog(page).getByTestId('journey-answer-hungry').click();
  await other.evaluate(()=>new Promise<void>(ready=>{void navigator.locks.request('rhythm-device-journal-v1',async()=>{await new Promise<void>(release=>{(window as Window&{release?:()=>void}).release=release;ready();});});}));
  await save(page);await page.keyboard.press('Escape');await expect(dialog(page)).toHaveCount(0);
  await other.evaluate(()=>(window as Window&{release?:()=>void}).release?.());await other.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
  expect(await rows(page)).toHaveLength(3);
});
test('single-key quota error retries safely and write-then-throw is recognized as saved',async({page})=>{
  await start(page,'en');await obs(page,'day-end').click();await dialog(page).getByTestId('journey-answer-okay').click();
  await page.evaluate(key=>{const original=Storage.prototype.setItem;(window as Window&{restore?:()=>void}).restore=()=>Storage.prototype.setItem=original;Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('quota','QuotaExceededError');return original.call(this,k,v);};},checkKey);
  await save(page);await expect(dialog(page).getByRole('alert')).toContainText('was not saved');expect(await rows(page)).toEqual([]);
  await page.evaluate(key=>{(window as Window&{restore?:()=>void}).restore?.();const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){original.call(this,k,v);if(k===key)throw Error('after write');};},checkKey);
  await save(page);await expect(dialog(page)).toHaveCount(0);expect(await rows(page)).toHaveLength(1);await expect(page.getByTestId('journey-step-day-end')).toHaveAttribute('data-state','recorded');
});

test('guest observation and pending draft never enter a newly authenticated account',async({page,context,baseURL})=>{
  const uploads: unknown[][]=[];
  await context.route('**/*',route=>{
    const url=route.request().url();if(url.startsWith(baseURL!))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password'))return route.fulfill({status:200,json:{access_token:'synthetic-token',refresh_token:'synthetic-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'nine-journey-local-test',email:'synthetic@example.invalid'}}});
    if(url.includes('/rest/v1/cary_memory')){if(route.request().method()==='POST'){uploads.push(route.request().postDataJSON().check_ins);return route.fulfill({status:201,body:''});}return route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});}return route.abort();
  });
  await start(page,'en');await obs(page,'afternoon').click();await dialog(page).getByTestId('journey-answer-pause').click();await save(page);await expect(dialog(page)).toHaveCount(0);expect(await rows(page)).toHaveLength(1);
  await page.evaluate(()=>localStorage.setItem('cary_onboarding_v2_complete','true'));
  const other=await context.newPage();await other.clock.install({time:now(20)});await other.goto('/');await expect(other.getByTestId('guest-day-hub')).toBeVisible();
  await obs(page,'day-end').click();await dialog(page).getByTestId('journey-answer-okay').click();
  await other.getByRole('button',{name:'Open account'}).click();await other.getByRole('button',{name:/^Sign in/}).click();await other.getByLabel('Email address').fill('synthetic@example.invalid');await other.getByLabel('Password').fill('synthetic-password');await other.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect.poll(()=>uploads.length).toBeGreaterThan(0);
  await save(page);await expect(dialog(page).getByRole('alert')).toBeVisible();expect(await rows(other)).toEqual([]);expect(uploads.flat()).toEqual([]);
});

for(const locale of ['ar','en'] as const){
  const words=locale==='ar'?{high:'5 · مرتفعة جداً',medium:'3 · متوسطة',wake:'منتعش',save:'احفظ الإجابات',previous:'طاقتك المسجّلة في منتصف اليوم:',error:'تعذّر العثور على الوجبة أو حفظ هذه الإجابة'}:{high:'5 · Very high',medium:'3 · Medium',wake:'Refreshed',save:'Save answers',previous:'Your recorded afternoon energy:',error:'This answer or meal is no longer available'};
  test(`malformed journey rows cannot masquerade as sleep or energy ${locale}`,async({page})=>{
    await start(page,locale,14);
    const energy={date,time:'13:00',timeOfDay:'midday',createdAt:+now(13),wellbeing:{energyLevel:5}};
    const malformed=[
      {id:`guest-journey:${date}:afternoon`,...energy,journeyObservation:{moment:'afternoon',answer:'pause',recordedAt:+now(13)}},
      {id:'guest-journey:invalid',...energy},
      {id:'legacy-energy-alias',...energy,journeyObservation:null},
      {id:'legacy-sleep-alias',date,time:'08:00',timeOfDay:'morning',createdAt:+now(8),wellbeing:{},sleep:{durationHours:6,wakeFeeling:'refreshed'},journeyObservation:'broken'},
    ];
    await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:checkKey,value:malformed});
    await page.reload();
    await expect(page.getByTestId('journey-step-afternoon')).toHaveAttribute('data-state','not-recorded');
    await expect(page.getByTestId('journey-step-midday')).toHaveAttribute('data-state','not-recorded');
    await expect(page.getByTestId('journey-step-sleep')).toHaveAttribute('data-state','not-recorded');
    await expect(page.getByTestId('today-visual-check-in')).toHaveAttribute('data-energy-state','available');
    await page.getByTestId('today-visual-discoveries').click();
    await expect(page.getByTestId('guest-insights-overview')).toHaveAttribute('data-observed-days','0');
    await expect(page.getByTestId('discoveries-energy-check-in')).toBeVisible();
    await page.getByTestId('discoveries-energy-check-in').click();
    let quick=page.getByTestId('visual-check-in-dialog');
    await expect(quick.getByRole('button',{name:words.high,exact:true})).toHaveAttribute('aria-pressed','false');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:locale==='ar'?'العودة إلى اليوم':'Back to Today'}).click();
    await page.getByTestId('today-visual-check-in').click();
    quick=page.getByTestId('visual-check-in-dialog');
    await expect(quick.getByRole('button',{name:words.wake,exact:true})).toHaveAttribute('aria-pressed','false');
    await expect(quick.getByTestId('visual-sleep-check-in').locator('select')).toHaveValue('');
    await quick.getByRole('button',{name:words.medium,exact:true}).click();
    await quick.getByRole('button',{name:words.save,exact:true}).click();
    await expect(quick).toHaveCount(0);
    const saved=await rows(page);expect(saved).toEqual(expect.arrayContaining(malformed));expect(saved).toHaveLength(5);
    expect(saved.find(row=>row.id===`visual-checkin:${date}:midday`)?.wellbeing.energyLevel).toBe(3);
    await expect(page.getByTestId('today-visual-check-in')).toHaveAttribute('data-energy-state','recorded');
    await page.clock.setSystemTime(now(20));await page.reload();await page.getByTestId('today-visual-check-in').click();
    await expect(page.getByTestId('visual-energy-check-in').getByText(`${words.previous} ${words.medium}`,{exact:true})).toBeVisible();
  });
  test(`visual slot alias rejects entire combined check-in without changing raw data ${locale}`,async({page})=>{
    await start(page,locale,14);
    const alias={id:`visual-checkin:${date}:midday`,date,time:'13:00',timeOfDay:'midday',createdAt:+now(13),wellbeing:{energyLevel:5},visualObservedAt:{'wellbeing.energyLevel':+now(13)},journeyObservation:{moment:'afternoon',answer:'pause',recordedAt:+now(13)}};
    const raw=JSON.stringify([alias]);
    await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:checkKey,raw});await page.reload();
    await expect(page.getByTestId('today-visual-check-in')).toHaveAttribute('data-energy-state','available');
    await expect(page.getByTestId('guest-today-review')).toHaveCount(0);
    await page.getByTestId('today-visual-check-in').click();
    const quick=page.getByTestId('visual-check-in-dialog');
    await expect(quick.getByRole('button',{name:words.high,exact:true})).toHaveAttribute('aria-pressed','false');
    await quick.getByRole('button',{name:words.medium,exact:true}).click();
    await quick.getByRole('button',{name:words.wake,exact:true}).click();
    await quick.getByRole('button',{name:words.save,exact:true}).click();
    await expect(quick.getByRole('alert')).toContainText(words.error);
    expect(await page.evaluate(key=>localStorage.getItem(key),checkKey)).toBe(raw);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_moments_v2')??'[]'))).toEqual([]);
    await page.keyboard.press('Escape');await page.reload();
    await expect(page.getByTestId('journey-step-midday')).toHaveAttribute('data-state','not-recorded');
    await expect(page.getByTestId('journey-step-sleep')).toHaveAttribute('data-state','not-recorded');
    expect(await page.evaluate(key=>localStorage.getItem(key),checkKey)).toBe(raw);
  });
}
