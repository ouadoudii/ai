import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC',serviceWorkers:'block'});
const id='synthetic-photo-hunger-owner',S='nimmapp_journal_scope_v1',M='nimmapp_moments_v2',C='nimmapp_checkins_v2',date='2026-01-09';
const session={user:{id,email:'synthetic@example.invalid'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:4102444800};
const profile={summary:'Synthetic profile',priorities:[],preferences:[],rawIntro:'Synthetic profile',confirmedAt:1,firstPlan:{title:'Synthetic profile',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}};
type Locale='ar'|'en';type Mode='account'|'guest';
const c={ar:{first:/سجّل أول وجبة/,lang:'العربية',save:'احفظ الوجبة',unlisted:'طبقي ليس هنا',edit:'تعديل',note:'ملاحظة (اختيارية)',clear:'امسح الملاحظة',cancel:'إلغاء'},en:{first:/Log your first meal/,lang:'English',save:'Save meal',unlisted:'My dish isn’t here',edit:'Edit',note:'Note (optional)',clear:'Clear note',cancel:'Cancel'}} as const;
const bytes=(page:Page)=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[M,C]);
const durable=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'[]') as FoodMoment[],M);
const editor=(page:Page)=>page.getByTestId('visual-meal-dialog');
async function setup(context:BrowserContext,baseURL:string,locale:Locale,mode:Mode,initial?:FoodMoment[],checks:DailyCheckIn[]=[],remoteMeals?:FoodMoment[]){
 const origin=new URL(baseURL).origin,api:unknown[]=[],external:string[]=[],uploads:{user_id:string;moments:FoodMoment[];check_ins:unknown[]}[]=[];
 let remote={moments:remoteMeals??initial??[],check_ins:checks as unknown[]};const gets:string[]=[];
 await context.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin){if(url.pathname.startsWith('/api/')){api.push({path:url.pathname,method:req.method(),body:req.postData()});return route.fulfill({status:200,json:{}})}return route.continue()}
   if(url.pathname.includes('cary_memory')){if(req.method()==='POST'){const body=req.postDataJSON();uploads.push(body);remote={moments:body.moments,check_ins:body.check_ins};return route.fulfill({status:201,body:''})}gets.push(req.url());return route.fulfill({status:200,json:[remote]})}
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
 return {api,external,uploads,gets};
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
const rawRow=(id:string,hunger:unknown,own=true):FoodMoment=>({...oldBase,id,notes:'Exact raw note',...(own?{hungerLevel:hunger}:{})}) as FoodMoment;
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

const hc={ar:{title:'ما مستوى جوعك قبل هذه الوجبة؟',labels:['غير جائع','جوع خفيف','جوع متوسط','جوع واضح','جوع شديد'],empty:'بدون إجابة',save:'احفظ الإجابات',detail:'الجوع قبل الأكل',fullness:'شعرت بشبع مريح',remove:'احذف إجابتي'},en:{title:'How hungry were you before this meal?',labels:['Not hungry','A little hungry','Moderately hungry','Hungry','Very hungry'],empty:'No answer',save:'Save answers',detail:'Hunger before',fullness:'Comfortably full',remove:'Remove my answer'}} as const;
const hunger=(page:Page)=>editor(page).getByTestId('visual-meal-hunger');
const choice=(group:ReturnType<Page['getByTestId']>,locale:Locale,level:number)=>group.getByRole('button',{name:new RegExp(' · '+hc[locale].labels[level-1]+'$')});
const quick=(page:Page)=>page.getByTestId('visual-check-in-dialog');
const quickGroup=(page:Page,locale:Locale)=>quick(page).getByRole('group',{name:hc[locale].title,exact:true});
const openQuick=async(page:Page,id:string)=>{await page.getByTestId('today-visual-check-in').click();await expect(quick(page)).toBeVisible();await quick(page).getByTestId('check-in-meal-'+id).click();};
const checkLabels=async(group:ReturnType<Page['getByTestId']>,locale:Locale)=>{for(let level=1;level<=5;level++)await expect(choice(group,locale,level)).toBeVisible()};
const makeToday=(row:FoodMoment)=>({...row,date,time:'08:15',createdAt:Date.parse(date+'T08:15:00Z')});
const invalid=[null,0,6,2.5,'3',false,['SYNTHETIC_ANNOTATION_HUNGER_ARRAY'],{opaque:'SYNTHETIC_ANNOTATION_HUNGER_OBJECT'}];
for(const mode of ['account','guest'] as const)for(const locale of ['ar','en'] as const){
 for(const kind of ['catalog','unlisted','own-photo'] as const)test(`${mode} ${locale} ${kind}: direct five hunger levels, cancel, quick edit, clear, note/fullness exact`,async({page,context,baseURL,isMobile})=>{
  const traffic=await setup(context,baseURL!,locale,mode);await start(page,locale,mode);
  await expect(hunger(page)).toHaveCount(0);const before=await bytes(page);await select(page,locale,kind);
  await expect(hunger(page)).toBeVisible();await checkLabels(hunger(page),locale);
  await expect(hunger(page).getByRole('button',{name:hc[locale].empty,exact:true})).toHaveAttribute('aria-pressed','true');
  for(let level=1;level<=5;level++)await expect(choice(hunger(page),locale,level)).toHaveAttribute('aria-pressed','false');
  for(let level=1;level<=5;level++){await choice(hunger(page),locale,level).click();await expect(choice(hunger(page),locale,level)).toHaveAttribute('aria-pressed','true');await expect(hunger(page).locator('button[aria-pressed="true"]')).toHaveCount(1);}
  await note(page).fill('SYNTHETIC_ANNOTATION_HUNGER_NOTE');expect(await bytes(page)).toEqual(before);expect(JSON.stringify(traffic.uploads)).not.toContain('SYNTHETIC_ANNOTATION_HUNGER_NOTE');
  for(const width of (isMobile?[320,390]:[1440])){
   await page.setViewportSize({width,height:844});expect(await editor(page).evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
   for(const button of await hunger(page).getByRole('button').all()){const box=(await button.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);}
   await editor(page).locator('fieldset').nth(1).getByRole('button').last().focus();await page.keyboard.press('Tab');await expect(choice(hunger(page),locale,1)).toBeFocused();await expect(choice(hunger(page),locale,1)).toHaveCSS('outline-style','solid');
   const focused=(await choice(hunger(page),locale,1).boundingBox())!,footer=(await save(page,locale).boundingBox())!;expect(focused.y+focused.height).toBeLessThanOrEqual(footer.y+1);
   await page.keyboard.press('Enter');await expect(choice(hunger(page),locale,1)).toHaveAttribute('aria-pressed','true');
  }
  await page.keyboard.press('Escape');await expect(editor(page)).toHaveCount(0);expect(await bytes(page)).toEqual(before);
  await direct(page,mode).click();await select(page,locale,kind);await expect(note(page)).toHaveValue('');await expect(hunger(page).getByRole('button',{name:hc[locale].empty,exact:true})).toHaveAttribute('aria-pressed','true');
  await choice(hunger(page),locale,3).click();await editor(page).getByRole('button',{name:hc[locale].fullness,exact:true}).click();
  const exactNote='  SYNTHETIC_ANNOTATION_HUNGER_NOTE العربية\nsecond line  ';await note(page).fill(exactNote);
  await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  const saved=(await durable(page))[0];expect(saved.mealSelection?.kind).toBe(kind);expect(saved.hungerLevel).toBe(3);expect(saved.mealFullness).toBe('comfortably-full');expect(saved.notes).toBe(exactNote);
  await page.reload();await entry(page,saved.id).click();await expect(detail(page)).toContainText(hc[locale].labels[2]);await expect(detail(page).getByText('3/5',{exact:true})).toBeVisible();await page.keyboard.press('Escape');
  if(kind!=='unlisted'){
   await openQuick(page,saved.id);await checkLabels(quickGroup(page,locale),locale);await expect(choice(quickGroup(page,locale),locale,3)).toHaveAttribute('aria-pressed','true');
   await choice(quickGroup(page,locale),locale,4).click();await quick(page).getByRole('button',{name:hc[locale].save,exact:true}).click();await expect(quick(page)).toHaveCount(0);
   expect((await durable(page))[0]).toEqual({...saved,hungerLevel:4});
  }
  await openEdit(page,locale,saved.id);await expect(choice(hunger(page),locale,kind==='unlisted'?3:4)).toHaveAttribute('aria-pressed','true');
  await choice(hunger(page),locale,5).click();await expect(note(page)).toHaveValue(exactNote);await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  expect((await durable(page))[0]).toEqual({...saved,hungerLevel:5});
  await rawExport(page,[{...saved,hungerLevel:5}]);
  await openEdit(page,locale,saved.id);await hunger(page).getByRole('button',{name:hc[locale].empty,exact:true}).click();await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  const cleared=(await durable(page))[0];expect(cleared).not.toHaveProperty('hungerLevel');const {hungerLevel:_omit,...expected}=saved;expect(cleared).toEqual(expected);expect((await bytes(page))[1]).toBe(before[1]);
  await page.reload();await entry(page,saved.id).click();await expect(detail(page).getByText(hc[locale].detail,{exact:true})).toHaveCount(0);noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: past date valid and opaque hunger values preserve exact raw and linked prior fields`,async({page,context,baseURL})=>{
  const rows=[rawRow('missing',undefined,false),rawRow('valid',4),...invalid.map((v,i)=>rawRow('legacy-'+i,v))];
  rows.forEach((row,i)=>{if(row.id.startsWith('legacy-'))row.tags=['source-checkin:synthetic-linked-'+i]});
  const checks=rows.filter(row=>row.id.startsWith('legacy-')).map((row,i):DailyCheckIn=>({id:row.tags![0].slice('source-checkin:'.length),date:oldDate,time:row.time,createdAt:row.createdAt,timeOfDay:'morning',food:{mealTitle:row.title,category:'breakfast',...(i%3===0?{hungerBefore:2}:i%3===1?{hungerBefore:{opaque:'SYNTHETIC_ANNOTATION_PRIOR_HUNGER'} as unknown as number}:{})},wellbeing:{note:'Prior check-in note'}}));
  const traffic=await setup(context,baseURL!,locale,mode,rows,checks);await start(page,locale,mode,true);await openHistory(page,mode);
  const before=await bytes(page);expect(before).toEqual([JSON.stringify(rows),JSON.stringify(checks)]);
  const validReport=page.getByTestId('guest-review-meal-valid').getByTestId('guest-review-meal-hunger');await expect(validReport).toContainText(hc[locale].labels[3]);
  await expect(page.getByTestId('guest-review-meal-missing').getByTestId('guest-review-meal-hunger')).toHaveCount(0);
  for(const row of rows){
   const malformed=row.id.startsWith('legacy-');
   if(malformed)await expect(page.getByTestId('guest-review-meal-'+row.id).getByTestId('guest-review-meal-hunger')).toHaveCount(0);
   await page.getByTestId('guest-review-meal-'+row.id).click();await expect(detail(page)).toBeVisible();
   if(malformed)await expect(detail(page).getByText(hc[locale].detail,{exact:true})).toHaveCount(0);
   await detail(page).getByRole('button',{name:c[locale].edit,exact:true}).click();await expect(hunger(page)).toBeVisible();
   if(malformed){await expect(hunger(page).getByTestId('visual-meal-hunger-preserved')).toBeVisible();await expect(hunger(page).getByRole('button')).toHaveCount(0);}
   else if(row.id==='valid')await expect(choice(hunger(page),locale,4)).toHaveAttribute('aria-pressed','true');
   else await expect(hunger(page).getByRole('button',{name:hc[locale].empty,exact:true})).toHaveAttribute('aria-pressed','true');
   await editor(page).getByTestId('visual-dish-falafel-plate').click();await note(page).fill('SYNTHETIC_ANNOTATION_HUNGER_EDIT');
   await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
   const actual=(await durable(page)).find(r=>r.id===row.id)!;
   expect(actual.date).toBe(oldDate);expect(actual.time).toBe(row.time);expect(actual.createdAt).toBe(row.createdAt);
   expect(actual.notes).toBe('SYNTHETIC_ANNOTATION_HUNGER_EDIT');
   expect(Object.hasOwn(actual,'hungerLevel')).toBe(Object.hasOwn(row,'hungerLevel'));expect(actual.hungerLevel).toEqual(row.hungerLevel);
   if(malformed){
    const original=checks.find(check=>row.tags!.includes('source-checkin:'+check.id))!;
    const after=(JSON.parse((await bytes(page))[1]!) as DailyCheckIn[]).find(check=>check.id===original.id)!;
    expect(Object.hasOwn(after.food!,'hungerBefore')).toBe(Object.hasOwn(original.food!,'hungerBefore'));
    expect(after.food?.hungerBefore).toEqual(original.food?.hungerBefore);expect(after.wellbeing.note).toBe(actual.notes);
   }
  }
  const final=await durable(page);await rawExport(page,final);await page.reload();await openHistory(page,mode);expect(await durable(page)).toEqual(final);noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: quick check-in opaque hunger readonly, fullness-only raw retained`,async({page,context,baseURL})=>{
  const rows=invalid.map((v,i)=>makeToday(rawRow('quick-legacy-'+i,v)));
  const traffic=await setup(context,baseURL!,locale,mode,rows);await start(page,locale,mode,true);
  for(const row of rows){
   const before=await bytes(page);await openQuick(page,row.id);const readonly=quick(page).getByTestId('visual-check-in-hunger-preserved');await expect(readonly).toBeVisible();await expect(readonly.getByRole('button')).toHaveCount(0);
   await expect(quick(page).getByRole('button',{name:hc[locale].save,exact:true})).toBeDisabled();expect(await bytes(page)).toEqual(before);
   await quick(page).getByRole('button',{name:hc[locale].fullness,exact:true}).click();await quick(page).getByRole('button',{name:hc[locale].save,exact:true}).click();await expect(quick(page)).toHaveCount(0);
   expect((await durable(page)).find(r=>r.id===row.id)).toEqual({...row,mealFullness:'comfortably-full'});
   expect((await bytes(page))[1]).toBe(before[1]);
  }
  noUnexpectedEgress(traffic,mode);
 });
 for(const malformedFirst of [true,false])test(`${mode} ${locale}: duplicate visual hunger rejects direct and quick writes, invalid first=${malformedFirst}`,async({page,context,baseURL})=>{
  const valid=makeToday(rawRow('duplicate',2));
  const malformed={...makeToday(rawRow('duplicate',{opaque:'SYNTHETIC_ANNOTATION_HUNGER_DUPLICATE'})),mealSelection:{kind:'catalog',id:'falafel-plate'} as const,title:'Falafel plate'};
  const rows=malformedFirst?[malformed,valid]:[valid,malformed];
  const traffic=await setup(context,baseURL!,locale,mode,rows);await start(page,locale,mode,true);const before=await bytes(page);
  if(mode==='account')await expect(page.getByTestId('cloud-journal-tags-conflict')).toBeVisible();
  expect(traffic.gets).toEqual([]);expect(traffic.uploads).toEqual([]);
  // Account day summaries intentionally exclude ambiguous duplicates; use the actual timeline.
  if(mode==='account')await nav(page).click();
  const rowButtons=page.locator('[data-visual-moment-id="duplicate"]:visible');await expect(rowButtons).toHaveCount(2);
  for(let i=0;i<2;i++){
   await rowButtons.nth(i).click();await expect(detail(page)).toBeVisible();
   await detail(page).getByRole('button',{name:c[locale].edit,exact:true}).click();await expect(hunger(page)).toBeVisible();
   await editor(page).getByTestId('visual-dish-vegetable-couscous').click();await save(page,locale).click();await expect(editor(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual(before);await page.keyboard.press('Escape');
  }
  if(mode==='account')await page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:locale==='ar'?'اليوم':'Today',exact:true}).click();
  await page.getByTestId('today-visual-check-in').click();await quick(page).getByTestId('check-in-meal-duplicate').first().click();await quick(page).getByRole('button',{name:hc[locale].fullness,exact:true}).click();await quick(page).getByRole('button',{name:hc[locale].save,exact:true}).click();await expect(quick(page).getByRole('alert')).toBeVisible();
  expect(await bytes(page)).toEqual(before);expect(traffic.gets).toEqual([]);expect(traffic.uploads).toEqual([]);noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: quota, queued cancel and stale generation hold hunger draft`,async({page,context,baseURL})=>{
  const traffic=await setup(context,baseURL!,locale,mode);await start(page,locale,mode);await select(page,locale,'catalog');const before=await bytes(page);
  await choice(hunger(page),locale,4).click();await note(page).fill('SYNTHETIC_ANNOTATION_HUNGER_DRAFT');
  await page.evaluate(key=>{const native=Storage.prototype.setItem;let deny=true;Object.defineProperty(window,'__allowHungerSave',{value:()=>{deny=false}});Storage.prototype.setItem=function(k,v){if(k===key&&deny)throw new DOMException('synthetic quota','QuotaExceededError');return native.call(this,k,v)}},M);
  await save(page,locale).click();await expect(editor(page).getByRole('alert')).toBeVisible();await expect(choice(hunger(page),locale,4)).toHaveAttribute('aria-pressed','true');expect(await bytes(page)).toEqual(before);
  await page.evaluate(()=>(window as unknown as {__allowHungerSave:()=>void}).__allowHungerSave());
  await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseHunger:()=>void}).__releaseHunger=release})})}));
  await save(page,locale).click();await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);
  await page.keyboard.press('Escape');await expect(editor(page)).toHaveCount(0);await page.evaluate(()=>(window as unknown as {__releaseHunger:()=>void}).__releaseHunger());await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>{}));expect(await bytes(page)).toEqual(before);
  await direct(page,mode).click();await select(page,locale,'catalog');await expect(hunger(page).getByRole('button',{name:hc[locale].empty,exact:true})).toHaveAttribute('aria-pressed','true');await choice(hunger(page),locale,5).click();
  await page.evaluate(async key=>{await navigator.locks.request('rhythm-device-journal-v1',()=>{const scope=JSON.parse(localStorage.getItem(key)!);localStorage.setItem(key,JSON.stringify({...scope,generation:'synthetic-hunger-later-generation'}))})},S);
  await save(page,locale).click();await expect(editor(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual(before);await expect(choice(hunger(page),locale,5)).toHaveAttribute('aria-pressed','true');expect(JSON.stringify(traffic.uploads)).not.toContain('SYNTHETIC_ANNOTATION_HUNGER_DRAFT');noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: actual repeat never copies hunger or note`,async({page,context,baseURL})=>{
  const initial=rawRow('repeat-source',4);const traffic=await setup(context,baseURL!,locale,mode,[initial]);await start(page,locale,mode,true);
  await openHistory(page,mode);await page.getByTestId('guest-review-meal-'+initial.id).click();await expect(detail(page)).toBeVisible();
  if(mode==='account')await detail(page).getByTestId('moment-detail-repeat').click();
  else{await detail(page).getByTestId('pin-meal-button').click();await page.keyboard.press('Escape');await page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:locale==='ar'?'اليوم':'Today',exact:true}).click();await page.getByTestId('repeat-pinned-meal-'+initial.id).click();}
  await expect.poll(async()=> (await durable(page)).length).toBe(2);const rows=await durable(page);expect(rows.find(row=>row.id===initial.id)).toEqual(initial);const repeated=rows.find(row=>row.id!==initial.id)!;expect(repeated).not.toHaveProperty('hungerLevel');expect(repeated).not.toHaveProperty('notes');expect((await bytes(page))[1]).toBe(checkRaw);noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: unanswered new row absent, genuine quick valid clear reflected in visual editor`,async({page,context,baseURL})=>{
  const traffic=await setup(context,baseURL!,locale,mode);await start(page,locale,mode);await select(page,locale,'catalog');const before=await bytes(page);
  await save(page,locale).click();await expect(editor(page)).toHaveCount(0);
  const initial=(await durable(page))[0];expect(initial).not.toHaveProperty('hungerLevel');expect((await bytes(page))[1]).toBe(before[1]);
  await openQuick(page,initial.id);await choice(quickGroup(page,locale),locale,2).click();await quick(page).getByRole('button',{name:hc[locale].save,exact:true}).click();await expect(quick(page)).toHaveCount(0);
  expect((await durable(page))[0]).toEqual({...initial,hungerLevel:2});
  await openEdit(page,locale,initial.id);await expect(choice(hunger(page),locale,2)).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Escape');
  await openQuick(page,initial.id);await quickGroup(page,locale).getByRole('button',{name:hc[locale].remove,exact:true}).click();await quick(page).getByRole('button',{name:hc[locale].save,exact:true}).click();await expect(quick(page)).toHaveCount(0);
  expect(await durable(page)).toEqual([initial]);expect((await bytes(page))[1]).toBe(before[1]);await openEdit(page,locale,initial.id);
  await expect(hunger(page).getByRole('button',{name:hc[locale].empty,exact:true})).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Escape');noUnexpectedEgress(traffic,mode);
 });
 test(`${mode} ${locale}: queued exact edit cannot overwrite newer raw opaque hunger`,async({page,context,baseURL})=>{
  const initial=rawRow('cas-hunger',2),traffic=await setup(context,baseURL!,locale,mode,[initial]);await start(page,locale,mode,true);
  await openHistory(page,mode);await editHistory(page,locale,initial.id);await choice(hunger(page),locale,5).click();
  await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseHungerCAS:()=>void}).__releaseHungerCAS=release})})}));
  await save(page,locale).click();await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);
  const changed=JSON.stringify([{...initial,hungerLevel:{opaque:'SYNTHETIC_ANNOTATION_LATER_HUNGER'}}]);
  await page.evaluate(({key,changed})=>{localStorage.setItem(key,changed);(window as unknown as {__releaseHungerCAS:()=>void}).__releaseHungerCAS()},{key:M,changed});
  await expect(editor(page).getByRole('alert')).toBeVisible();await expect(choice(hunger(page),locale,5)).toHaveAttribute('aria-pressed','true');expect(await bytes(page)).toEqual([changed,checkRaw]);noUnexpectedEgress(traffic,mode);
 });

}
for(const locale of ['ar','en'] as const)for(const fixture of ['remote-duplicate','unique-opaque','ordinary-valid-duplicate'] as const)test(`account ${locale}: cloud ${fixture} exact visual hunger identity safety`,async({page,context,baseURL})=>{
 const valid=makeToday(rawRow('cloud-hunger',3)),opaque=makeToday(rawRow('cloud-hunger',{opaque:'SYNTHETIC_ANNOTATION_HUNGER_CLOUD'}));
 const sibling={...valid,hungerLevel:5};
 const local=fixture==='remote-duplicate'?[valid]:fixture==='ordinary-valid-duplicate'?[valid,sibling]:[opaque],remote=fixture==='remote-duplicate'?[valid,opaque]:[valid];
 const traffic=await setup(context,baseURL!,locale,'account',local,[],remote);await start(page,locale,'account',true);
 await expect.poll(()=>traffic.gets.length).toBeGreaterThan(0);
 if(fixture==='remote-duplicate'){await expect(page.getByTestId('cloud-journal-tags-conflict')).toBeVisible();expect(traffic.uploads).toEqual([]);}
 else{await expect.poll(()=>traffic.uploads.length).toBeGreaterThan(0);expect(traffic.uploads[0].moments).toEqual(fixture==='ordinary-valid-duplicate'?[sibling]:local);await expect(page.getByTestId('cloud-journal-tags-conflict')).toHaveCount(0);}
 const expected=fixture==='ordinary-valid-duplicate'?[sibling]:local;
 await expect.poll(()=>bytes(page)).toEqual([JSON.stringify(expected),checkRaw]);noUnexpectedEgress(traffic,'account');
});
