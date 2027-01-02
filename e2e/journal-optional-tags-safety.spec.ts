import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import type { DailyCheckIn, FoodMoment } from '../src/types';

test.use({storageState:{cookies:[],origins:[]},timezoneId:'UTC',serviceWorkers:'block'});
const id='synthetic-tag-owner', S='nimmapp_journal_scope_v1', M='nimmapp_moments_v2', C='nimmapp_checkins_v2';
const date='2026-01-09';
const session={user:{id,email:'synthetic@example.invalid'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:4102444800};
const profile={summary:'Synthetic profile',priorities:[],preferences:[],rawIntro:'Synthetic profile',confirmedAt:1,firstPlan:{title:'Synthetic profile',rationale:'',firstStep:'Synthetic step',focusAreas:[],phase:'morning'}};
type Locale='ar'|'en';
type Mode='account'|'guest';
type RawRow=Omit<FoodMoment,'tags'>&{tags?:unknown};
const check:DailyCheckIn={id:'synthetic-check',date,time:'08:15',createdAt:1767946500000,timeOfDay:'morning',food:{mealTitle:'Synthetic meal',category:'breakfast'},wellbeing:{}};
const base:RawRow={id:'synthetic-row',title:'Synthetic meal',date,time:'08:15',createdAt:1767946500000,category:'breakfast',imageUrl:'',label:'Meal',location:'',notes:'Original note'};
const bytes=(page:Page)=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[M,C]);
const durable=(page:Page)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as RawRow[],M);
const timeline=(page:Page)=>page.getByTestId('timeline-heading');
const nav=(page:Page,name:string)=>page.locator(`[data-testid="desktop-${name}-nav"]:visible,[data-testid="mobile-${name}-nav"]:visible`).first();
const detail=(page:Page)=>page.getByTestId('moment-detail-modal');
const entry=(page:Page,id:string)=>page.getByTestId('timeline-moment-'+id);
async function setup(context:BrowserContext,baseURL:string,locale:Locale,mode:Mode,rows:RawRow[],checks:DailyCheckIn[]=[]){
  const traffic:{method:string;path:string;body:string|null}[]=[];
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
    if(/auth\/v1\/|cary_memory/.test(url.pathname))traffic.push({method:req.method(),path:url.pathname,body:req.postData()});
    // Synthetic isolated fixture: never contact actual cloud or model providers.
    return route.abort();
  });
  await context.addInitScript(({S,M,C,raw,checkRaw,locale,mode,id,session,profile})=>{
    if(localStorage.getItem(S)!==null)return;
    const generation='synthetic-optional-tags-g1';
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
  return {raw,checkRaw,traffic};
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

for(const locale of ['ar','en'] as const){
  for(const mode of ['account','guest'] as const){
    for(const [label,tags] of [
      ['legacy string','old string'],['null element',[null]],['mixed number',['normal',12]],['normal',['normal']],['omitted',undefined],
    ] as const){
      test(`${mode} ${locale} opens persisted meal with ${label} tags without changing its bytes`,async({page,context,baseURL})=>{
        const row={...base,...(tags===undefined?{}:{tags})};
        const {raw,checkRaw,traffic}=await setup(context,baseURL!,locale,mode,[row]);
        await start(page,locale,mode);await moments(page);await openRow(page,row.id);
        await page.keyboard.press('Escape');
        await page.locator('[data-testid="ui-language-choice"]:visible').getByRole('button',{name:locale==='ar'?'English':'العربية',exact:true}).click();
        await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'ltr':'rtl');
        await expect(entry(page,row.id)).toBeVisible();expect(await bytes(page)).toEqual([raw,checkRaw]);
        await page.reload();await moments(page);await expect(entry(page,row.id)).toBeVisible();
        expect(await bytes(page)).toEqual([raw,checkRaw]);
        expect(traffic.filter(x=>x.method!=='GET')).toEqual([]);
      });
    }
    test(`${mode} ${locale} only valid string tags reach search and explicit Coach, raw metadata intact`,async({page,context,baseURL,isMobile})=>{
      const rows:RawRow[]=[
        {...base,tags:['unique-searchable',null,{hidden:'opaque-token'},12,'unique-searchable']},
        {...base,id:'fake-source',title:'Another meal',tags:{source:'source-checkin:synthetic-check',hidden:'opaque-source-token'}},
        {...base,id:'scalar',title:'Scalar meal',tags:'opaque-scalar-token'},
        {...base,id:'null-tags',title:'Null meal',tags:null},
        {...base,id:'actual-demo',title:'Demo meal',tags:['demo',null]},
        {...base,id:'moment-1',title:'Seed fixture',tags:['demo',null]},
      ];
      const {raw,checkRaw,traffic}=await setup(context,baseURL!,locale,mode,rows);
      await start(page,locale,mode);await moments(page);
      const search=page.getByTestId('timeline-search');
      await search.fill('unique-searchable');await expect(entry(page,base.id)).toBeVisible();await expect(entry(page,'fake-source')).toHaveCount(0);
      for(const token of ['opaque-token','opaque-source-token','opaque-scalar-token','12']){
        await search.fill(token);await expect(page.getByTestId('timeline-search-empty')).toBeVisible();
      }
      await search.fill('');await expect(entry(page,'fake-source')).toBeVisible();
      if(isMobile)await page.getByRole('navigation').filter({visible:true}).getByRole('button',{name:locale==='ar'?'اكتشافاتك':mode==='account'?'Insights':'Discoveries',exact:true}).click();
      else await nav(page,'discoveries').click();await expect(page.locator('#rhythm-fatal')).toHaveCount(0);
      expect(await bytes(page)).toEqual([raw,checkRaw]);
      expect(traffic.filter(x=>x.method!=='GET')).toEqual([]);
      const downloadPromise=page.waitForEvent('download');
      await page.getByTestId('personal-data-export').filter({visible:true}).click();
      const download=await downloadPromise;
      const exported=JSON.parse(await (await import('node:fs/promises')).readFile((await download.path())!,'utf8'));
      // Existing PersonalDataExport excludes seeded numeric IDs, not user tags.
      expect(exported.moments).toEqual(rows.filter(row=>row.id!=='moment-1'));
      expect(await bytes(page)).toEqual([raw,checkRaw]);
      await page.getByTestId(isMobile?'mobile-coach-nav':'desktop-coach-nav').click();
      const composer=page.getByTestId('cary-chat-composer');await expect(composer).toBeEnabled();
      expect(traffic.filter(x=>x.path==='/api/coach-chat')).toHaveLength(0);
      await composer.fill(locale==='ar'?'سؤال تجريبي':'Synthetic question');await composer.press('Enter');
      await expect.poll(()=>traffic.filter(x=>x.path==='/api/coach-chat').length).toBe(1);
      const body=JSON.parse(traffic.find(x=>x.path==='/api/coach-chat')!.body!);
      expect(body.moments.find((row:RawRow)=>row.id===base.id).tags).toEqual(['unique-searchable','unique-searchable']);
      for(const id of ['fake-source','scalar','null-tags'])expect(body.moments.find((row:RawRow)=>row.id===id).tags).toEqual([]);
      expect(body.moments.find((row:RawRow)=>row.id==='actual-demo').tags).toEqual(['demo']);
      expect(await bytes(page)).toEqual([raw,checkRaw]);
    });
  }
  for (const duplicateSide of ['local','remote','neither'] as const) {
    test(`account ${locale} cloud sync guards malformed duplicate in ${duplicateSide} snapshot only`,async({page,context,baseURL})=>{
      const valid={...base,id:'cloud-duplicate',title:'Valid cloud row',tags:['normal']};
      const malformed={...base,id:'cloud-duplicate',title:'Other local row',tags:{opaque:'raw-keep'}};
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
  test(`guest ${locale} raw null survives explicit note edit and migration avoids competing rows`,async({page,context,baseURL})=>{
    const legacy={...base,id:'legacy-malformed',tags:{old:'opaque-source'}};
    const competitor={...base,id:'legacy-normal',tags:[]};
    const standalone={...base,id:'standalone',tags:null,date:'2026-01-08',title:'Standalone meal'};
    const {raw,checkRaw}=await setup(context,baseURL!,locale,'guest',[legacy,competitor,standalone],[check]);
    await start(page,locale,'guest');
    expect(await bytes(page)).toEqual([raw,checkRaw]);
    expect(await page.evaluate(()=>localStorage.getItem('cary_storage_schema_v3'))).toBe('done');
    await moments(page);await openRow(page,standalone.id);
    await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
    const editor=page.getByRole('dialog');await expect(editor.locator('textarea')).toBeVisible();
    await editor.locator('textarea').fill('Revised note');
    await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();
    await expect(editor).toHaveCount(0);
    const after=await durable(page);
    expect(after.find(row=>row.id===standalone.id)?.tags).toBeNull();
    expect(after.find(row=>row.id===standalone.id)?.notes).toBe('Revised note');
    expect(after.find(row=>row.id===legacy.id)).toEqual(legacy);
    expect(after.find(row=>row.id===competitor.id)).toEqual(competitor);
    expect((await bytes(page))[1]).toBe(checkRaw);
    await openRow(page,standalone.id);page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();
    await expect(detail(page)).toHaveCount(0);
    expect(await durable(page)).toEqual([legacy,competitor]);
    expect((await bytes(page))[1]).toBe(checkRaw);
  });
  test(`guest ${locale} refuses explicit mutations of either duplicate ID sibling when one has malformed tags`,async({page,context,baseURL})=>{
    const valid={...base,id:'duplicate-id',title:'Unique valid title',tags:['personal']};
    const malformed={...base,id:'duplicate-id',title:'Different malformed title',date:'2026-01-08',tags:{source:'opaque-marker'}};
    const unrelated={...base,id:'unrelated',title:'Unrelated valid title',date:'2026-01-07',tags:['personal']};
    const {raw,checkRaw}=await setup(context,baseURL!,locale,'guest',[valid,malformed,unrelated]);
    await start(page,locale,'guest');await moments(page);
    for(const row of [valid,malformed]){
      await entry(page,row.id).filter({hasText:row.title}).click();await expect(detail(page)).toBeVisible();
      await detail(page).getByRole('button',{name:locale==='ar'?'مفضلة':'Favorite',exact:true}).click();
      await expect(detail(page).getByRole('alert')).toBeVisible();
      expect(await bytes(page)).toEqual([raw,checkRaw]);
      page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();
      await expect(detail(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual([raw,checkRaw]);
      await page.keyboard.press('Escape');
      await entry(page,row.id).filter({hasText:row.title}).click();await expect(detail(page)).toBeVisible();
      await detail(page).getByRole('button',{name:locale==='ar'?'تعديل':'Edit',exact:true}).click();
      const editor=page.getByRole('dialog');await expect(editor.locator('textarea')).toBeVisible();
      await editor.locator('textarea').fill('Unsafe duplicate edit');
      await editor.getByRole('button',{name:locale==='ar'?'حفظ التغييرات':'Save changes',exact:true}).click();
      await expect(editor.getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual([raw,checkRaw]);
      await page.keyboard.press('Escape');await expect(editor).toHaveCount(0);
    }
    await openRow(page,unrelated.id);page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();
    await expect(detail(page)).toHaveCount(0);expect(await durable(page)).toEqual([valid,malformed]);
  });
  test(`guest ${locale} explicit voice merge preserves existing malformed tags rather than creating duplicate or coercing`,async({page,context,baseURL,isMobile})=>{
    const tags=[null,'legacy',{opaque:'retain'}];
    const title=locale==='ar'?'بيض مسلوق':'Boiled eggs';
    const transcript=locale==='ar'?'فطرت بيض مسلوق':'I had boiled eggs for breakfast';
    const original={...base,title,tags};
    await setup(context,baseURL!,locale,'guest',[original]);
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
    await start(page,locale,'guest');
    await page.getByTestId(isMobile?'primary-capture-button':'desktop-capture-button').click();
    await page.getByRole('dialog').getByRole('button',{name:locale==='ar'?/احكِ لي/:/Tell me/}).click();
    await page.getByRole('button',{name:locale==='ar'?/ابدأ التسجيل/:'Start recording'}).click();
    await page.getByRole('button',{name:locale==='ar'?/إيقاف التسجيل/:'Stop recording'}).click();
    await expect.poll(()=>voiceRequests).toBe(1);
    await expect.poll(async()=> (await durable(page))[0]?.notes).toContain(locale==='ar'?'أضيفت من رسالة صوتية':'Added from a voice note');
    const rows=await durable(page);expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(original.id);expect(rows[0].tags).toEqual(tags);
    expect(rows[0].notes).toContain('Original note');
    const saved=await bytes(page);await page.reload();await moments(page);await expect(entry(page,original.id)).toBeVisible();expect(await bytes(page)).toEqual(saved);
  });
  test(`account ${locale} exact History edit and repeat preserve malformed raw tags; ambiguous delete fails safely`,async({page,context,baseURL})=>{
    const mixed=['personal',null,{opaque:'keep raw'},'personal'];
    const safe:RawRow={...base,id:'independent',date:'2026-01-08',title:'Shakshuka',tags:mixed,mealSelection:{kind:'catalog',id:'shakshuka'}};
    const blocked:RawRow={...base,id:'ambiguous',tags:[null,'source-checkin:synthetic-check']};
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
    expect(changed.tags).toEqual(mixed);expect(changed.mealSelection).toEqual({kind:'catalog',id:'falafel-plate'});
    await history.getByTestId('guest-review-meal-'+safe.id).click();
    await detail(page).getByTestId('moment-detail-repeat').click();
    await expect(page.getByTestId('account-day-hub')).toBeVisible();
    const repeated=(await durable(page)).find(row=>![safe.id,blocked.id,unrelated.id].includes(row.id))!;
    expect(repeated.tags).toEqual(['Repeated']);expect((await durable(page)).find(row=>row.id===safe.id)?.tags).toEqual(mixed);
    await moments(page);await openRow(page,blocked.id);
    const before=await bytes(page);
    page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();
    await expect(detail(page).getByRole('alert')).toBeVisible();expect(await bytes(page)).toEqual(before);
    await page.keyboard.press('Escape');
    await openRow(page,blocked.id);
    const favorite=detail(page).getByRole('button',{name:locale==='ar'?'مفضلة':'Favorite',exact:true});
    await favorite.click();await expect(favorite).toHaveAttribute('aria-pressed','true');
    expect((await durable(page)).find(row=>row.id===blocked.id)).toEqual({...blocked,isFavorite:true});
    await page.keyboard.press('Escape');
    await openRow(page,unrelated.id);page.once('dialog',dialog=>dialog.accept());await detail(page).getByRole('button',{name:locale==='ar'?'حذف':'Delete',exact:true}).click();
    await expect(detail(page)).toHaveCount(0);
    expect((await durable(page)).some(row=>row.id===unrelated.id)).toBe(false);
    expect((await durable(page)).find(row=>row.id===blocked.id)).toEqual({...blocked,isFavorite:true});
    expect((await bytes(page))[1]).toBe(checkRaw);
  });
}
