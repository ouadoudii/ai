import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC',serviceWorkers:'block'});
const id='synthetic-note-owner', S='nimmapp_journal_scope_v1', M='nimmapp_moments_v2', C='nimmapp_checkins_v2';
const date='2026-01-09';
const session={user:{id,email:'synthetic@example.invalid'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:4102444800};
const profile={summary:'Synthetic profile',priorities:[],preferences:[],rawIntro:'Synthetic profile',confirmedAt:1,firstPlan:{title:'Synthetic profile',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}};
type Locale='ar'|'en';
type Mode='account'|'guest';
type RawRow=Omit<FoodMoment,'notes'>&{notes?:unknown};
const check:DailyCheckIn={id:'synthetic-check',date,time:'08:15',createdAt:1767946500000,timeOfDay:'morning',food:{mealTitle:'Synthetic meal',category:'breakfast'},wellbeing:{}};
const base:RawRow={id:'synthetic-row',title:'Synthetic meal',date,time:'08:15',createdAt:1767946500000,category:'breakfast',imageUrl:'',label:'Meal',location:'',notes:'Original note',tags:[]};
const bytes=(page:Page)=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[M,C]);
const durable=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as RawRow[],M);
const timeline=(page:Page)=>page.getByTestId('timeline-heading');
const nav=(page:Page,name:string)=>page.locator(`[data-testid="desktop-${name}-nav"]:visible,[data-testid="mobile-${name}-nav"]:visible`).first();
const detail=(page:Page)=>page.getByTestId('moment-detail-modal');
const entry=(page:Page,id:string)=>page.getByTestId('timeline-moment-'+id);
async function setup(context:BrowserContext,baseURL:string,locale:Locale,mode:Mode,rows:RawRow[],checks:DailyCheckIn[]=[]){
  const traffic:{method:string;path:string;body:string|null}[]=[];
  const blockedExternal:string[]=[];
  const raw=JSON.stringify(rows),checkRaw=JSON.stringify(checks),origin=new URL(baseURL).origin;
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin){
      if(url.pathname==='/api/coach-chat'){
        traffic.push({method:req.method(),path:url.pathname,body:req.postData()});
        return route.fulfill({status:200,json:{reply:locale==='ar'?'إجابة تجريبية':'Synthetic response'}});
      }
      if(url.pathname.startsWith('/api/')){traffic.push({method:req.method(),path:url.pathname,body:req.postData()});return route.fulfill({status:200,json:{}});}
      return route.continue();
    }
    blockedExternal.push(req.url()+'\n'+(req.postData()??''));
    if(/auth\/v1\/|cary_memory/.test(url.pathname))traffic.push({method:req.method(),path:url.pathname,body:req.postData()});
    // Synthetic isolated fixture: never contact actual cloud or model providers.
    return route.abort();
  });
  await context.addInitScript(({S,M,C,raw,checkRaw,locale,mode,id,session,profile})=>{
    if(localStorage.getItem(S)!==null)return;
    const generation='synthetic-optional-notes-g1';
    localStorage.setItem(S,JSON.stringify({generation,mode,accountId:mode==='account'?id:null}));
    localStorage.setItem('cary_access_mode_v1',mode);
    if(mode==='account')localStorage.setItem('cary_auth_session_v1',JSON.stringify(session));
    localStorage.setItem(M,raw);localStorage.setItem(C,checkRaw);
    localStorage.setItem('rhythm_ui_language_v2',locale);
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    localStorage.setItem('rhythm_intro_profile_v2:'+(mode==='account'?'account:'+id:'guest:'+generation),JSON.stringify(profile));
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{S,M,C,raw,checkRaw,locale,mode,id,session,profile});
  return {raw,checkRaw,traffic,blockedExternal};
}
async function start(page:Page,locale:Locale,mode:Mode){
  await page.clock.setFixedTime(new Date(date+'T12:00:00Z'));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
  if(mode==='account')await expect(page.getByTestId('account-day-hub')).toBeVisible();
  await expect(nav(page,'moments')).toBeVisible();
  await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
  await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);
}
async function moments(page:Page){await nav(page,'moments').click();await expect(timeline(page)).toBeVisible();}
async function openRow(page:Page,id:string){await entry(page,id).click();await expect(detail(page)).toBeVisible();}



const malformed={...base,notes:{opaque:'SYNTHETIC_OPAQUE_NOTE_TOKEN'}};
const good={...base,id:'valid-note',title:'Valid meal',notes:'  SYNTHETIC_VALID_NOTE_TOKEN العربية  '};
const arr={...base,notes:['SYNTHETIC_OPAQUE_ARRAY_TOKEN']};
const shapes:RawRow[]=[malformed,{...arr,id:'array',title:'Array meal'},{...base,id:'number',title:'Number meal',notes:98765},{...base,id:'boolean',title:'Boolean meal',notes:true},{...base,id:'null',title:'Null meal',notes:null},good,{...base,id:'missing',title:'Missing note meal',notes:undefined}];
for(const locale of ['ar','en'] as const)for(const mode of ['account','guest'] as const){
  test(`${mode} ${locale} malformed notes are absent from actual detail/search/Coach; exact raw export and reload`,async({page,context,baseURL,isMobile})=>{
    const {raw,checkRaw,traffic,blockedExternal}=await setup(context,baseURL!,locale,mode,shapes);
    await start(page,locale,mode);await moments(page);
    for(const row of shapes){
      await openRow(page,row.id);
      if(row===good)await expect(detail(page).getByText(good.notes.trim(),{exact:true})).toBeVisible();
      else for(const token of ['SYNTHETIC_OPAQUE_NOTE_TOKEN','SYNTHETIC_OPAQUE_ARRAY_TOKEN','98765','[object Object]'])await expect(detail(page)).not.toContainText(token);
      await page.keyboard.press('Escape');
    }
    const search=page.getByTestId('timeline-search');
    for(const searchScope of ['all','notes'] as const){
      await page.getByTestId('timeline-search-scope').selectOption(searchScope);
      for(const token of ['object object','SYNTHETIC_OPAQUE_NOTE_TOKEN','SYNTHETIC_OPAQUE_ARRAY_TOKEN','98765','true']){
        await search.fill(token);await expect(page.getByTestId('timeline-search-empty')).toBeVisible();
      }
      await search.fill('SYNTHETIC_VALID_NOTE_TOKEN');await expect(entry(page,good.id)).toBeVisible();await expect(entry(page,base.id)).toHaveCount(0);
    }
    await search.fill('');
    await page.locator('[data-testid="ui-language-choice"]:visible').getByRole('button',{name:locale==='ar'?'English':'العربية',exact:true}).click();
    await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'ltr':'rtl');
    await page.reload();await moments(page);await expect(entry(page,base.id)).toBeVisible();
    expect(await bytes(page)).toEqual([raw,checkRaw]);expect(traffic.filter(x=>x.method!=='GET')).toEqual([]);
    const downloaded=page.waitForEvent('download');await page.getByTestId('personal-data-export').filter({visible:true}).click();
    const file=await downloaded;
    const exported=JSON.parse(await (await import('node:fs/promises')).readFile((await file.path())!,'utf8'));
    expect(exported.moments).toEqual(JSON.parse(raw));expect(await bytes(page)).toEqual([raw,checkRaw]);
    await page.getByTestId(isMobile?'mobile-coach-nav':'desktop-coach-nav').click();
    const composer=page.getByTestId('cary-chat-composer');await expect(composer).toBeEnabled();
    expect(traffic.filter(x=>x.path==='/api/coach-chat')).toHaveLength(0);
    await composer.fill('Synthetic question');await composer.press('Enter');
    await expect.poll(()=>traffic.filter(x=>x.path==='/api/coach-chat').length).toBe(1);
    const body=JSON.parse(traffic.find(x=>x.path==='/api/coach-chat')!.body!);
    expect(body.moments.find((row:RawRow)=>row.id===good.id).notes).toBe(good.notes);
    for(const row of shapes.filter(row=>row!==good))expect(Object.prototype.hasOwnProperty.call(body.moments.find((m:RawRow)=>m.id===row.id),'notes')).toBe(false);
    expect(await bytes(page)).toEqual([raw,checkRaw]);await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
    expect(JSON.stringify([...traffic,...blockedExternal])).not.toContain('SYNTHETIC_OPAQUE_');
  });
  test(`${mode} ${locale} unrelated text edit retains opaque note and linked prior wellbeing note; valid edit/clear and favorite safe`,async({page,context,baseURL})=>{
    const linked={...arr,tags:['source-checkin:synthetic-check']};
    const prior={...check,wellbeing:{note:'Prior check-in note'}};
    const {raw,checkRaw,traffic,blockedExternal}=await setup(context,baseURL!,locale,mode,[linked,good],[prior]);
    await start(page,locale,mode);await moments(page);await openRow(page,linked.id);
    // The fallback ordinary text editor applies to the actual legacy meal, not catalog selections.
    await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    const editor=page.getByRole('dialog');await expect(editor.getByTestId('legacy-note-preserved')).toBeVisible();
    await expect(editor.locator('textarea')).toBeDisabled();await expect(editor.locator('textarea')).toHaveValue('');
    expect(await bytes(page)).toEqual([raw,checkRaw]);
    await editor.getByRole('button',{name:locale==='ar'?'حذف':'Remove',exact:true}).click();
    const title=editor.locator('input[autocomplete="off"]');await title.fill('Synthetic revised meal');await title.press('Enter');
    await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();
    await expect(editor).toHaveCount(0);
    expect((await durable(page)).find(row=>row.id===linked.id)?.notes).toEqual(linked.notes);
    expect((await durable(page)).find(row=>row.id===linked.id)?.title).toBe('Synthetic revised meal');
    expect(JSON.parse((await bytes(page))[1]!)[0].food.mealTitle).toBe('Synthetic revised meal');
    expect(JSON.parse((await bytes(page))[1]!)[0].wellbeing.note).toBe(prior.wellbeing.note);
    await openRow(page,linked.id);
    const favorite=detail(page).getByRole('button',{name:locale==='ar'?'مفضلة':'Favorite',exact:true});await favorite.click();await expect(favorite).toHaveAttribute('aria-pressed','true');
    await page.keyboard.press('Escape');expect((await durable(page)).find(row=>row.id===linked.id)?.notes).toEqual(linked.notes);
    await openRow(page,good.id);await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    await expect(editor.locator('textarea')).toHaveValue(good.notes);await editor.locator('textarea').fill('Revised valid note');
    await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();await expect(editor).toHaveCount(0);
    expect((await durable(page)).find(row=>row.id===good.id)?.notes).toBe('Revised valid note');
    await openRow(page,good.id);await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    await editor.locator('textarea').fill('');await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();await expect(editor).toHaveCount(0);
    expect((await durable(page)).find(row=>row.id===good.id)).not.toHaveProperty('notes');
    const saved=await bytes(page);await page.reload();await moments(page);await expect(entry(page,linked.id)).toBeVisible();expect(await bytes(page)).toEqual(saved);
    expect(traffic.filter(x=>x.method!=='GET')).toEqual([]);await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
    expect(JSON.stringify([...traffic,...blockedExternal])).not.toContain('SYNTHETIC_OPAQUE_');
  });
  test(`${mode} ${locale} ambiguous duplicate notes deny identity-addressed writes`,async({page,context,baseURL})=>{
    const valid={...good,id:'same-id'},opaque={...malformed,id:'same-id',title:'Opaque sibling',date:'2026-01-08'};
    const {raw,checkRaw,traffic}=await setup(context,baseURL!,locale,mode,[valid,opaque]);
    await start(page,locale,mode);await moments(page);
    for(const row of [valid,opaque]){
      await entry(page,row.id).filter({hasText:row.title}).click();await expect(detail(page)).toBeVisible();
      await detail(page).getByRole('button',{name:locale==='ar'?'مفضلة':'Favorite',exact:true}).click();
      await expect(detail(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual([raw,checkRaw]);
      page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();
      await expect(detail(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual([raw,checkRaw]);
      await page.keyboard.press('Escape');
      await entry(page,row.id).filter({hasText:row.title}).click();await expect(detail(page)).toBeVisible();
      await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
      const editor=page.getByRole('dialog');
      await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();
      await expect(editor.getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual([raw,checkRaw]);
      await page.keyboard.press('Escape');await expect(editor).toHaveCount(0);
    }
    expect(traffic.filter(x=>x.method!=='GET')).toEqual([]);await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
  });
  test(`${mode} ${locale} queued edit cannot overwrite a changed raw opaque preimage`,async({page,context,baseURL})=>{
    const {checkRaw,traffic}=await setup(context,baseURL!,locale,mode,[malformed]);
    await start(page,locale,mode);await moments(page);await openRow(page,malformed.id);
    await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    const editor=page.getByRole('dialog');await expect(editor.getByTestId('legacy-note-preserved')).toBeVisible();
    await page.evaluate(()=>new Promise<void>(acquired=>{void navigator.locks.request('rhythm-device-journal-v1',{mode:'exclusive'},()=>{acquired();return new Promise<void>(release=>{(window as unknown as {__releaseNoteEdit:()=>void}).__releaseNoteEdit=release;});});}));
    await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();
    await expect.poll(()=>page.evaluate(async()=>Boolean((await navigator.locks.query()).pending?.some(x=>x.name==='rhythm-device-journal-v1')))).toBe(true);
    const changedRaw=JSON.stringify([{...malformed,notes:{opaque:'SYNTHETIC_LATER_PREIMAGE'}}]);
    await page.evaluate(({key,changedRaw})=>{localStorage.setItem(key,changedRaw);(window as unknown as {__releaseNoteEdit:()=>void}).__releaseNoteEdit();},{key:M,changedRaw});
    await expect(editor.getByRole('alert')).toBeVisible();
    expect(await bytes(page)).toEqual([changedRaw,checkRaw]);expect(traffic.filter(x=>x.method!=='GET')).toEqual([]);
    await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
  });
}

for(const locale of ['ar','en'] as const){
  for (const duplicateSide of ['local','remote','neither'] as const) {
    test(`account ${locale} cloud sync guards malformed note duplicate in ${duplicateSide} snapshot only`,async({page,context,baseURL})=>{
      const valid={...base,id:'cloud-duplicate',title:'Valid cloud row',tags:[],notes:'Valid note'};
      const malformed={...base,id:'cloud-duplicate',title:'Other local row',tags:[],notes:{opaque:'raw-keep'}};
      const local=duplicateSide==='local'?[valid,malformed]:[malformed];
      const remote=duplicateSide==='remote'?[valid,malformed]:[valid];
      const {raw,checkRaw}=await setup(context,baseURL!,locale,'account',local);
      const baseline=JSON.stringify({moments:local,checkIns:[]});
      await context.addInitScript(value=>{if(localStorage.getItem('nimmapp_cloud_sync_baseline_v2')===null)localStorage.setItem('nimmapp_cloud_sync_baseline_v2',value)},baseline);
      let gets=0;const posts:any[]=[];
      await page.route('**/rest/v1/cary_memory?*',route=>{
        if(route.request().method()==='POST'){posts.push(route.request().postDataJSON());return route.fulfill({status:201,body:''});}
        gets++;return route.fulfill({status:200,json:[{moments:remote,check_ins:[]}]});
      });
      await start(page,locale,'account');
      const notice=page.getByTestId('cloud-journal-tags-conflict');
      if(duplicateSide==='neither'){
        await expect.poll(()=>posts.length).toBeGreaterThan(0);
        expect(posts[0].moments).toEqual(local);
        await expect(notice).toHaveCount(0);
      }else{
        await expect(notice).toBeVisible();
        expect(posts).toEqual([]);
        expect(gets===0).toBe(duplicateSide==='local');
        // On reload, automatic sync remains safe and no new mutation is made.
        await page.reload();await expect(notice).toBeVisible();expect(posts).toEqual([]);
      }
      expect(await bytes(page)).toEqual([raw,checkRaw]);
      expect(await page.evaluate(()=>localStorage.getItem('nimmapp_cloud_sync_baseline_v2'))).toBe(baseline);
    });
  }
  for(const mode of ['guest','account'] as const) test(`${mode} ${locale} explicit voice merge blocks matched opaque legacy note without partial write`,async({page,context,baseURL,isMobile})=>{
    const notes={opaque:'SYNTHETIC_OPAQUE_NOTE_TOKEN'};
    const title=locale==='ar'?'بيض مسلوق':'Boiled eggs';
    const transcript=locale==='ar'?'فطرت بيض مسلوق':'I had boiled eggs for breakfast';
    const original={...base,title,notes};
    const {raw,checkRaw}=await setup(context,baseURL!,locale,mode,[original]);
    await page.addInitScript(text=>{
      delete (window as any).SpeechRecognition;delete (window as any).webkitSpeechRecognition;
      class FakeRecorder {
        static isTypeSupported(){return true}
        state='inactive';mimeType='audio/webm';ondataavailable:any=null;onstop:any=null;
        start(){this.state='recording'}
        stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['voice'],{type:'audio/webm'})});this.onstop?.()}
      }
      (window as any).MediaRecorder=FakeRecorder;
      Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
      class FakeAudioContext{
        async decodeAudioData(){return {numberOfChannels:1,length:3200,sampleRate:16000,getChannelData:()=>new Float32Array(3200).fill(.2)}}
        async close(){}
      }
      (window as any).AudioContext=FakeAudioContext;
      class FakeWorker{
        onmessage:any=null;
        postMessage(message:any){if(message.type==='audio')setTimeout(()=>this.onmessage?.({data:{id:message.id,type:'result',text}}),5)}
        terminate(){}
      }
      (window as any).Worker=FakeWorker;
    },transcript);
    let voiceRequests=0;
    await page.route('**/api/voice-checkin',route=>{
      voiceRequests++;
      expect(route.request().postDataJSON().transcript).toBe(transcript);
      return route.fulfill({status:200,json:{coachFeedback:{title:'Synthetic',message:'Synthetic',type:'praise',badge:'Voice'},extractedData:{mealItems:[title],mealTitle:title,mealCategory:'breakfast',meals:[{category:'breakfast',timeOfDay:'morning',time:base.time,mealTitle:title,mealItems:[title],hungerBefore:0,fullnessAfter:0}],wellbeingEntries:[]}}});
    });
    await start(page,locale,mode);
    await page.getByTestId(isMobile?'primary-capture-button':'desktop-capture-button').click();
    await page.getByRole('dialog').getByRole('button',{name:locale==='ar'?/احكِ لي/:/Tell me/}).click();
    await page.getByRole('button',{name:locale==='ar'?/ابدأ التسجيل/:'Start recording'}).click();
    await page.getByRole('button',{name:locale==='ar'?/إيقاف التسجيل/:'Stop recording'}).click();
    await expect.poll(()=>voiceRequests).toBe(1);
    await expect(page.getByTestId('moment-persistence-error')).toBeVisible();
    expect(await bytes(page)).toEqual([raw,checkRaw]);
    await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
  });
  test(`account ${locale} exact History edit and repeat preserve malformed note with visual editor`,async({page,context,baseURL})=>{
    const notes={opaque:'SYNTHETIC_OPAQUE_NOTE_TOKEN'};
    const safe:RawRow={...base,id:'independent',date:'2026-01-08',title:'Shakshuka',tags:[],notes,mealSelection:{kind:'catalog',id:'shakshuka'}};
    const blocked:RawRow={...base,id:'ambiguous',tags:[],notes:null};
    const unrelated:RawRow={...base,id:'normal',date:'2026-01-07',tags:['valid']};
    const {checkRaw}=await setup(context,baseURL!,locale,'account',[safe,blocked,unrelated],[check]);
    await start(page,locale,'account');await page.locator('[data-account-history-entry]:visible').click();
    const history=page.getByTestId('account-history');await expect(history).toBeVisible();
    await history.getByTestId('guest-history-card-'+safe.date).click();
    await history.getByTestId('guest-review-meal-'+safe.id).click();await expect(detail(page)).toBeVisible();
    await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    const editor=page.getByTestId('visual-meal-dialog');await expect(editor).toBeVisible();
    await editor.getByTestId('visual-dish-falafel-plate').click();
    await editor.getByRole('button',{name:locale==='ar'?'احفظ الوجبة':'Save meal',exact:true}).click();
    await expect(editor).toHaveCount(0);
    const changed=(await durable(page)).find(row=>row.id===safe.id)!;
    expect(changed.notes).toEqual(notes);expect(changed.mealSelection).toEqual({kind:'catalog',id:'falafel-plate'});
    await history.getByTestId('guest-review-meal-'+safe.id).click();
    await detail(page).getByTestId('moment-detail-repeat').click();
    await expect(page.getByTestId('account-day-hub')).toBeVisible();
    const repeated=(await durable(page)).find(row=>![safe.id,blocked.id,unrelated.id].includes(row.id))!;
    expect(repeated.tags).toEqual(['Repeated']);expect((await durable(page)).find(row=>row.id===safe.id)?.notes).toEqual(notes);expect(repeated).not.toHaveProperty('notes');
    expect((await bytes(page))[1]).toBe(checkRaw);
  });
}
