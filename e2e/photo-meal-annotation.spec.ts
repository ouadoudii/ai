import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC',serviceWorkers:'block'});
const id='synthetic-photo-note-owner',S='nimmapp_journal_scope_v1',M='nimmapp_moments_v2',C='nimmapp_checkins_v2',date='2026-01-09';
const session={user:{id,email:'synthetic@example.invalid'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:4102444800};
const profile={summary:'Synthetic profile',priorities:[],preferences:[],rawIntro:'Synthetic profile',confirmedAt:1,firstPlan:{title:'Synthetic profile',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}};
type Locale='ar'|'en';type Mode='account'|'guest';
const c={ar:{first:/سجّل أول وجبة/,lang:'العربية',save:'احفظ الوجبة',unlisted:'طبقي ليس هنا',edit:'تعديل',note:'ملاحظة (اختيارية)',clear:'امسح الملاحظة',cancel:'إلغاء'},en:{first:/Log your first meal/,lang:'English',save:'Save meal',unlisted:'My dish isn’t here',edit:'Edit',note:'Note (optional)',clear:'Clear note',cancel:'Cancel'}} as const;
const bytes=(page:Page)=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[M,C]);
const durable=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'[]') as FoodMoment[],M);
const editor=(page:Page)=>page.getByTestId('visual-meal-dialog');
async function setup(context:BrowserContext,baseURL:string,locale:Locale,mode:Mode,initial?:FoodMoment[],checks:DailyCheckIn[]=[]){
 const origin=new URL(baseURL).origin,api:unknown[]=[],external:string[]=[],uploads:{user_id:string;moments:FoodMoment[];check_ins:unknown[]}[]=[];
 let remote={moments:initial??[],check_ins:checks as unknown[]};
 await context.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin){if(url.pathname.startsWith('/api/')){api.push({path:url.pathname,method:req.method(),body:req.postData()});return route.fulfill({status:200,json:{}})}return route.continue()}
   if(url.pathname.includes('cary_memory')){if(req.method()==='POST'){const body=req.postDataJSON();uploads.push(body);remote={moments:body.moments,check_ins:body.check_ins};return route.fulfill({status:201,body:''})}return route.fulfill({status:200,json:[remote]})}
   external.push(req.url()+'\n'+(req.postData()??''));return route.abort();
 });
 await context.addInitScript(({S,M,C,locale,mode,id,session,profile,initial,checks})=>{
   if(localStorage.getItem(S)!==null)return;
   localStorage.setItem('rhythm_ui_language_v2',locale);
   if(mode==='guest'&&!initial)return;
   localStorage.setItem(S,JSON.stringify({generation:'synthetic-annotation-g1',mode,accountId:mode==='account'?id:null}));
   localStorage.setItem('cary_access_mode_v1',mode);if(mode==='account')localStorage.setItem('cary_auth_session_v1',JSON.stringify(session));else localStorage.setItem('rhythm_guest_meal_first_v1','true');
   localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');
   localStorage.setItem('rhythm_intro_profile_v2:account:'+id,JSON.stringify(profile));localStorage.setItem(M,JSON.stringify(initial??[]));localStorage.setItem(C,JSON.stringify(checks));
   sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
 },{S,M,C,locale,mode,id,session,profile,initial,checks});
 return {api,external,uploads};
}
async function start(page:Page,locale:Locale,mode:Mode,established=false){
 await page.clock.setFixedTime(new Date(date+'T12:00:00Z'));await page.goto('/');
 await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
 if(established){await expect(page.getByTestId(mode==='account'?'account-day-hub':'guest-day-hub')).toBeVisible();return;}
 if(mode==='guest'){await page.getByRole('button',{name:c[locale].first}).click()}
 else {await expect(page.getByTestId('account-day-hub')).toBeVisible();await page.getByTestId('today-account-photo').click()}
 await expect(editor(page)).toBeVisible();
}

const note=(page:Page)=>editor(page).getByTestId('visual-meal-note');
const save=(page:Page,locale:Locale)=>editor(page).getByRole('button',{name:c[locale].save,exact:true});
const detail=(page:Page)=>page.getByTestId('moment-detail-modal');
const entry=(page:Page,id:string)=>page.locator(`[data-visual-moment-id="${id}"]:visible`).first();
const nav=(page:Page)=>page.locator('[data-testid="desktop-moments-nav"]:visible,[data-testid="mobile-moments-nav"]:visible').first();
const direct=(page:Page,mode:Mode)=>page.getByTestId(mode==='account'?'today-account-photo':'today-visual-meal');
async function select(page:Page,locale:Locale,kind:'catalog'|'unlisted'|'own-photo'){
  if(kind==='catalog')await editor(page).getByTestId('visual-dish-shakshuka').click();
  else if(kind==='unlisted')await editor(page).getByRole('button',{name:c[locale].unlisted,exact:true}).click();
  else {const png=Buffer.from(await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=48;canvas.height=32;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#987234';ctx.fillRect(0,0,48,32);return canvas.toDataURL('image/png').split(',')[1]}),'base64');await editor(page).getByTestId('visual-meal-file').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:png});await expect(editor(page).getByTestId('visual-meal-photo-preview')).toBeVisible()}
  await expect(note(page)).toBeVisible();await expect(note(page)).toHaveAccessibleName(c[locale].note);
}
async function openEdit(page:Page,locale:Locale,id:string){
  await entry(page,id).click();await expect(detail(page)).toBeVisible();
  await detail(page).getByRole('button',{name:c[locale].edit,exact:true}).click();await expect(editor(page)).toBeVisible();await expect(note(page)).toBeVisible();
}
const oldDate='2026-01-08';
const oldBase:FoodMoment={id:'synthetic-old',title:'Shakshuka',label:'',date:oldDate,time:'08:15',createdAt:1767860100000,category:'breakfast',imageUrl:'',location:'',tags:[],mealSelection:{kind:'catalog',id:'shakshuka'}};
const rawRow=(id:string,notes:unknown,own=true):FoodMoment=>({...oldBase,id,...(own?{notes}:{})}) as FoodMoment;
const checkRaw='[]';
async function openHistory(page:Page,mode:Mode){
  if(mode==='account')await page.locator('[data-account-history-entry]:visible').click();
  else await page.getByTestId('today-visual-journal').click();
  await page.getByTestId('guest-history-card-'+oldDate).click();
  await expect(page.getByTestId('guest-review-heading')).toBeFocused();
}
async function editHistory(page:Page,locale:Locale,id:string){
  await page.getByTestId('guest-review-meal-'+id).click();await expect(detail(page)).toBeVisible();
  await detail(page).getByRole('button',{name:c[locale].edit,exact:true}).click();await expect(note(page)).toBeVisible();
}
async function rawExport(page:Page,expected:FoodMoment[]){
  const dp=page.waitForEvent('download');await page.getByTestId('personal-data-export').filter({visible:true}).click();
  const dl=await dp;const raw=JSON.parse(await (await import('node:fs/promises')).readFile((await dl.path())!,'utf8'));expect(raw.moments).toEqual(expected);
}
const noUnexpectedEgress=(traffic:Awaited<ReturnType<typeof setup>>,mode:Mode)=>{
  expect(traffic.api).toEqual([]);
  expect(JSON.stringify(traffic.external)).not.toContain('SYNTHETIC_ANNOTATION_');
  if(mode==='guest')expect(traffic.uploads).toEqual([]);
  else expect(traffic.uploads.every(row=>row.user_id===id)).toBe(true);
};
for(const mode of ['account','guest'] as const)for(const locale of ['ar','en'] as const){
 for(const kind of ['catalog','unlisted','own-photo'] as const)test(`${mode} ${locale} ${kind}: deliberate optional note add, cancel, reload, edit, clear, exact export`,async({page,context,baseURL,isMobile})=>{
  const traffic=await setup(context,baseURL!,locale,mode);await start(page,locale,mode);
  await expect(note(page)).toHaveCount(0);await expect(save(page,locale)).toBeDisabled();
  const before=await bytes(page);await select(page,locale,kind);
  await expect(note(page)).toHaveAccessibleDescription(mode==='account'?/sync|مزامنتها/:/device|الجهاز/);
  const original='  SYNTHETIC_ANNOTATION_ONE العربية 😀\nsecond line  ';
  await note(page).fill(original);expect(await bytes(page)).toEqual(before);
  expect(JSON.stringify(traffic.uploads)).not.toContain('SYNTHETIC_ANNOTATION_ONE');
  for(const width of (isMobile?[320,390]:[768,1440])){
    await page.setViewportSize({width,height:844});const box=await note(page).boundingBox();expect(box!.width).toBeGreaterThanOrEqual(44);expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(await editor(page).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await editor(page).locator('fieldset').last().getByRole('button').last().focus();await page.keyboard.press('Tab');await expect(note(page)).toBeFocused();await expect(note(page)).toHaveCSS('outline-style','solid');
    const focused=(await note(page).boundingBox())!,footer=(await save(page,locale).boundingBox())!;expect(focused.y+focused.height).toBeLessThanOrEqual(footer.y+1);
  }
  await editor(page).getByRole('button',{name:c[locale].cancel,exact:true}).click();await expect(editor(page)).toHaveCount(0);
  expect(await bytes(page)).toEqual(before);
  await direct(page,mode).click();await select(page,locale,kind);await expect(note(page)).toHaveValue('');
  await note(page).fill(original);
  const photo=kind==='own-photo'?await editor(page).getByTestId('visual-meal-photo-preview').getAttribute('src'):null;
  await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  const saved=(await durable(page))[0];expect(saved.mealSelection?.kind).toBe(kind);expect(saved.notes).toBe(original);expect(saved.date).toBe(date);expect(saved.time).toBe('');
  if(photo)expect(saved.imageUrl).toBe(photo);expect((await bytes(page))[1]).toBe(before[1]);
  await page.reload();await expect(entry(page,saved.id)).toBeVisible();await entry(page,saved.id).click();
  const shown=detail(page).locator('p bdi').filter({hasText:'SYNTHETIC_ANNOTATION_ONE'});await expect(shown).toBeVisible();
  expect(await shown.textContent()).toBe(original);await expect(shown.locator('..')).toHaveCSS('white-space','pre-wrap');
  await detail(page).getByRole('button',{name:c[locale].edit,exact:true}).click();await expect(note(page)).toHaveValue(original);
  const updated='SYNTHETIC_ANNOTATION_TWO\n  مراجعة  ';await note(page).fill(updated);
  await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  const changed=(await durable(page))[0];expect(changed).toEqual({...saved,notes:updated});
  await rawExport(page,[changed]);
  if(mode==='account'){
   await nav(page).click();await page.getByTestId('timeline-search-scope').selectOption('notes');await page.getByTestId('timeline-search').fill('SYNTHETIC_ANNOTATION_TWO');
   await expect(page.getByTestId('timeline-moment-'+saved.id)).toBeVisible();await page.getByTestId('timeline-search').fill('SYNTHETIC_ANNOTATION_ONE');await expect(page.getByTestId('timeline-search-empty')).toBeVisible();await page.getByTestId('timeline-search').fill('');
  }
  await openEdit(page,locale,saved.id);await editor(page).getByRole('button',{name:c[locale].clear,exact:true}).click();await expect(note(page)).toHaveValue('');
  await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  const cleared=(await durable(page))[0];expect(cleared).not.toHaveProperty('notes');const {notes:_removed,...expected}=changed;expect(cleared).toEqual(expected);expect((await bytes(page))[1]).toBe(before[1]);
  await page.reload();await expect(entry(page,saved.id)).toBeVisible();await entry(page,saved.id).click();await expect(detail(page)).not.toContainText('SYNTHETIC_ANNOTATION_TWO');
  noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: exact legacy own note states and changed-back preserve raw past-date values`,async({page,context,baseURL})=>{
  const rows=[rawRow('missing',undefined,false),rawRow('empty',''),rawRow('spaces','  	 '),rawRow('crlf',' first\r\nsecond\rthird  '),rawRow('long','x'.repeat(601)),rawRow('opaque',{opaque:'SYNTHETIC_ANNOTATION_OPAQUE'}),rawRow('null',null),rawRow('array',['SYNTHETIC_ANNOTATION_OPAQUE_ARRAY']),rawRow('number',12),rawRow('bool',false)];
  const traffic=await setup(context,baseURL!,locale,mode,rows);await start(page,locale,mode,true);
  await openHistory(page,mode);const before=await bytes(page);expect(before).toEqual([JSON.stringify(rows),checkRaw]);
  for(const row of rows){
   await editHistory(page,locale,row.id);
   const malformed=row.notes!==undefined&&typeof row.notes!=='string';
   if(malformed){await expect(note(page)).toBeDisabled();await expect(note(page)).toHaveValue('');await expect(editor(page).getByTestId('visual-meal-note-preserved')).toBeVisible();await expect(editor(page)).not.toContainText('SYNTHETIC_ANNOTATION_OPAQUE');}
   else{
    const original=(row.notes??'').replace(/\r\n?/g,'\n');await expect(note(page)).toHaveValue(original);
    if(row.id==='long'||row.id==='crlf'){await note(page).fill('changed temporarily');await note(page).fill(original);await expect(editor(page).getByTestId('visual-meal-note-limit')).toHaveCount(0);}
   }
   await editor(page).getByTestId('visual-dish-falafel-plate').click();
   await expect(save(page,locale)).toBeEnabled();await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
   const actual=(await durable(page)).find(r=>r.id===row.id)!;
   expect(actual.date).toBe(oldDate);expect(actual.time).toBe(row.time);expect(actual.createdAt).toBe(row.createdAt);
   expect(actual.mealSelection).toEqual({kind:'catalog',id:'falafel-plate'});
   expect(Object.prototype.hasOwnProperty.call(actual,'notes')).toBe(Object.prototype.hasOwnProperty.call(row,'notes'));
   expect(actual.notes).toEqual(row.notes);
  }
  // An explicit clear can remove even an existing empty own field.
  await editHistory(page,locale,'empty');await editor(page).getByRole('button',{name:c[locale].clear,exact:true}).click();await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  expect((await durable(page)).find(row=>row.id==='empty')).not.toHaveProperty('notes');
  await editHistory(page,locale,'spaces');await note(page).fill('   \n');await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  expect((await durable(page)).find(row=>row.id==='spaces')).not.toHaveProperty('notes');
  const final=await durable(page);expect((await bytes(page))[1]).toBe(checkRaw);
  await rawExport(page,final);await page.reload();await openHistory(page,mode);
  expect(await durable(page)).toEqual(final);noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: real 600/601 UTF16 limit, optional blank, quota draft and exact retry`,async({page,context,baseURL})=>{
  const traffic=await setup(context,baseURL!,locale,mode);await start(page,locale,mode);await select(page,locale,'catalog');
  const before=await bytes(page);const tooLong='😀'.repeat(300)+'x';expect(tooLong.length).toBe(601);
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(baseURL!).origin});
  await page.evaluate(value=>navigator.clipboard.writeText(value),tooLong);await note(page).focus();await page.keyboard.press('Control+V');await expect(note(page)).toHaveValue(tooLong);await expect(note(page)).toHaveAttribute('aria-invalid','true');
  await expect(editor(page).getByTestId('visual-meal-note-limit')).toBeVisible();await expect(save(page,locale)).toBeDisabled();expect(await bytes(page)).toEqual(before);
  const exactly='😀'.repeat(299)+'\nX';expect(exactly.length).toBe(600);await note(page).fill(exactly);await expect(note(page)).toHaveValue(exactly);await expect(save(page,locale)).toBeEnabled();await expect(editor(page).getByTestId('visual-meal-note-limit')).toHaveCount(0);
  await page.evaluate(key=>{const native=Storage.prototype.setItem;let deny=true;Object.defineProperty(window,'__allowNoteSave',{value:()=>{deny=false}});Storage.prototype.setItem=function(k,v){if(k===key&&deny)throw new DOMException('synthetic quota','QuotaExceededError');return native.call(this,k,v)}},M);
  await save(page,locale).click();await expect(editor(page).getByRole('alert')).toBeVisible();await expect(note(page)).toHaveValue(exactly);expect(await bytes(page)).toEqual(before);
  await page.evaluate(()=>(window as unknown as {__allowNoteSave:()=>void}).__allowNoteSave());
  await save(page,locale).click();await expect(editor(page)).toHaveCount(0);expect((await durable(page))[0].notes).toBe(exactly);
  await direct(page,mode).click();await select(page,locale,'unlisted');await expect(note(page)).toHaveValue('');await save(page,locale).click();await expect(editor(page)).toHaveCount(0);expect((await durable(page)).find(row=>row.mealSelection?.kind==='unlisted')).not.toHaveProperty('notes');
  noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: queued visual edit cannot overwrite changed note preimage`,async({page,context,baseURL})=>{
  const initial=rawRow('queued','Original note');
  const traffic=await setup(context,baseURL!,locale,mode,[initial]);await start(page,locale,mode,true);await openHistory(page,mode);await editHistory(page,locale,initial.id);
  await note(page).fill('SYNTHETIC_ANNOTATION_STALE_DRAFT');
  await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseNoteEdit:()=>void}).__releaseNoteEdit=release})})}));
  await save(page,locale).click();await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);
  const changed=JSON.stringify([{...initial,notes:'Newer raw note'}]);
  await page.evaluate(({key,changed})=>{localStorage.setItem(key,changed);(window as unknown as {__releaseNoteEdit:()=>void}).__releaseNoteEdit()},{key:M,changed});
  await expect(editor(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual([changed,checkRaw]);await expect(note(page)).toHaveValue('SYNTHETIC_ANNOTATION_STALE_DRAFT');
  noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: note draft is not replayed after queued cancel or owner generation change`,async({page,context,baseURL})=>{
  const traffic=await setup(context,baseURL!,locale,mode);await start(page,locale,mode);await select(page,locale,'catalog');
  const before=await bytes(page);await note(page).fill('SYNTHETIC_ANNOTATION_CANCELLED');
  await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseNoteCancel:()=>void}).__releaseNoteCancel=release})})}));
  await save(page,locale).click();await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);
  await page.keyboard.press('Escape');await expect(editor(page)).toHaveCount(0);
  await page.evaluate(()=>(window as unknown as {__releaseNoteCancel:()=>void}).__releaseNoteCancel());
  await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>{}));expect(await bytes(page)).toEqual(before);
  await direct(page,mode).click();await select(page,locale,'unlisted');await expect(note(page)).toHaveValue('');await note(page).fill('SYNTHETIC_ANNOTATION_STALE_OWNER');
  // Same identity, different durable generation before the stale renderer can
  // receive the storage notification; the existing journal lock must deny.
  await page.evaluate(async key=>{await navigator.locks.request('rhythm-device-journal-v1',()=>{const scope=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify({...scope,generation:'synthetic-annotation-later-generation'}))})},S);
  await save(page,locale).click();await expect(editor(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual(before);await expect(note(page)).toHaveValue('SYNTHETIC_ANNOTATION_STALE_OWNER');
  expect(JSON.stringify(traffic.uploads)).not.toContain('SYNTHETIC_ANNOTATION_');noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: repeating an actual past visual meal never copies its private note`,async({page,context,baseURL})=>{
  const initial=rawRow('repeat-source','SYNTHETIC_ANNOTATION_PRIVATE_REPEAT');
  const traffic=await setup(context,baseURL!,locale,mode,[initial]);await start(page,locale,mode,true);
  await openHistory(page,mode);await page.getByTestId('guest-review-meal-'+initial.id).click();await expect(detail(page)).toBeVisible();
  if(mode==='account')await detail(page).getByTestId('moment-detail-repeat').click();
  else {await detail(page).getByTestId('pin-meal-button').click();await page.keyboard.press('Escape');await page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:locale==='ar'?'اليوم':'Today',exact:true}).click();await page.getByTestId('repeat-pinned-meal-'+initial.id).click();}
  await expect.poll(async()=> (await durable(page)).length).toBe(2);
  const rows=await durable(page);expect(rows.find(row=>row.id===initial.id)).toEqual(initial);
  const repeated=rows.find(row=>row.id!==initial.id)!;expect(repeated).not.toHaveProperty('notes');expect(repeated.date).toBe(date);expect((await bytes(page))[1]).toBe(checkRaw);
  noUnexpectedEgress(traffic,mode);
 });

 test(`${mode} ${locale}: linked visual note partial persistence shows honest warning and exact retry`,async({page,context,baseURL})=>{
  const original=rawRow('linked','Prior note');original.tags=['source-checkin:synthetic-linked'];
  const check:DailyCheckIn={id:'synthetic-linked',date:original.date,time:original.time,createdAt:original.createdAt,timeOfDay:'morning',food:{mealTitle:original.title,category:'breakfast'},wellbeing:{note:'Prior note'}};
  const traffic=await setup(context,baseURL!,locale,mode,[original],[check]);await start(page,locale,mode,true);await openHistory(page,mode);await editHistory(page,locale,original.id);
  const old=await bytes(page);expect(old).toEqual([JSON.stringify([original]),JSON.stringify([check])]);
  const intended='SYNTHETIC_ANNOTATION_LINKED';await note(page).fill(intended);
  // A real combined journal mutation writes the check-in first. Deny the meal
  // write AND the rollback, preserving the existing explicit partial warning.
  await page.evaluate(({meals,checks})=>{const native=Storage.prototype.setItem;let deny=true,count=0;Object.defineProperty(window,'__allowLinkedSave',{value:()=>{deny=false}});Storage.prototype.setItem=function(k,v){if(deny&&k===meals)throw new DOMException('synthetic quota','QuotaExceededError');if(deny&&k===checks&&++count>1)throw new DOMException('synthetic rollback','QuotaExceededError');return native.call(this,k,v)}},{meals:M,checks:C});
  await save(page,locale).click();await expect(editor(page).getByRole('alert')).toContainText(locale==='ar'?/جزئي/:/partially/);await expect(note(page)).toHaveValue(intended);
  expect((await bytes(page))[0]).toBe(old[0]);expect(JSON.parse((await bytes(page))[1]!)[0].wellbeing.note).toBe(intended);
  await page.evaluate(()=>(window as unknown as {__allowLinkedSave:()=>void}).__allowLinkedSave());await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  expect((await durable(page))[0].notes).toBe(intended);expect(JSON.parse((await bytes(page))[1]!)[0].wellbeing.note).toBe(intended);
  noUnexpectedEgress(traffic,mode);
 });

}
