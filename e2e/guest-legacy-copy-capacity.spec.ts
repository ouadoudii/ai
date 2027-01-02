import {test,expect,type Page,type BrowserContext} from './support/scopedTest';

test.use({storageState:{cookies:[],origins:[]},serviceWorkers:'block',timezoneId:'UTC'});
const M='cary_access_mode_v1', A='cary_auth_session_v1', S='nimmapp_journal_scope_v1', P='nimmapp_guest_migration_activation_v1';
const J='nimmapp_moments_v2', C='nimmapp_checkins_v2', V1='nimmapp_moments_v1', CV1='nimmapp_checkins_v1', OLDJ='food_journey_moments_v1', OLDC='getyourcoach_checkins_v1', B='nimmapp_cloud_sync_baseline_v2', OB='nimmapp_cloud_sync_baseline_v1', MARK='cary_storage_schema_v3', Q='nimmapp_unclaimed_journal_quarantine_v1', FILL='synthetic-unrelated-capacity-filler';
const keys=[M,A,S,P,J,C,V1,CV1,OLDJ,OLDC,B,OB,MARK,Q,FILL];
const proofKeys=[J,C,V1,CV1,OLDJ,OLDC,MARK];
const row={id:'synthetic-escrow-photo',title:'SYNTHETIC_PRIVATE_ESCROW_PHOTO',date:'2026-01-08',time:'08:15',createdAt:Date.parse('2026-01-08T08:15:00Z'),category:'breakfast',imageUrl:'data:image/jpeg;base64,synthetic',tags:[],opaque:{exact:'  Arabic العربية "'}};
const prior={...row,id:'synthetic-prior-v2',title:'Synthetic previous meal',imageUrl:''};
const source=JSON.stringify([row],null,2), target=JSON.stringify([prior]), merged=JSON.stringify([prior,row]);
const check=JSON.stringify([{id:'synthetic-escrow-check',date:row.date,time:'09:00',timeOfDay:'morning',sleep:{durationHours:7},wellbeing:{}}]);
type Lang='ar'|'en';
type EventLog={kind:string;key?:string;state?:string;name?:string;native?:boolean;protected?:boolean;strict?:boolean};
const state=async(page:Page)=>page.evaluate(keys=>(window as Window&{escrowRaw?:(keys:string[])=>Record<string,string|null>}).escrowRaw?.(keys)??Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys);
const events=async(page:Page)=>page.evaluate(()=>(window as Window&{escrowEvents?:EventLog[]}).escrowEvents??[]);
const relevant=async(page:Page)=> (await events(page)).filter(e=>e.key&&keys.includes(e.key)||e.state);
const receipt=async(page:Page)=>page.evaluate(()=>new Promise<Record<string,unknown>|null>((resolve,reject)=>{
  const open=(window as Window&{escrowNativeOpen?:typeof IDBFactory.prototype.open}).escrowNativeOpen??IDBFactory.prototype.open;
  const req=open.call(indexedDB,'rhythm-guest-activation-v1',1);req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>req.result.createObjectStore('activation');
  req.onsuccess=()=>{const db=req.result,tx=db.transaction('activation','readonly'),r=tx.objectStore('activation').get('current');tx.oncomplete=()=>{db.close();resolve(r.result??null)};tx.onabort=tx.onerror=()=>{db.close();reject(new Error('synthetic read failed'))}};
}));
const hold=async(page:Page,reason?:string)=>{
  const panel=page.locator('#rhythm-startup-recovery');await expect(panel).toBeVisible();if(reason)await expect(panel.locator('#rhythm-startup-reason')).toHaveText(reason);
  await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);await expect(page.getByTestId('personal-data-export')).toHaveCount(0);await expect(page.locator('#root')).not.toBeVisible();await expect(panel.getByRole('button')).toHaveCount(1);expect(await panel.innerText()).not.toContain('SYNTHETIC_PRIVATE_ESCROW_PHOTO');expect(await panel.innerText()).not.toContain('SECRET_SYNTHETIC');
};
const clearFault=async(page:Page)=>page.evaluate(()=>sessionStorage.removeItem('escrow-fault'));
const reload=async(page:Page)=>{const nav=page.waitForNavigation();await page.locator('#rhythm-startup-recovery').getByRole('button').click();await nav;};
async function setup(page:Page,context:BrowserContext,baseURL:string,language:Lang,fault:string|null,actual=false,headroom=4096){
  const traffic:string[]=[];
  const privateText=(value:string)=>value.includes('SYNTHETIC_PRIVATE_ESCROW_PHOTO')||value.includes('data:image/jpeg;base64,')||value.includes('synthetic-escrow-photo');
  page.on('console',message=>{if(privateText(message.text()))traffic.push('private-log');});
  page.on('pageerror',error=>{if(privateText(error.message))traffic.push('private-error');});
  await context.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(baseURL+'/')&&privateText(url+' '+(route.request().postData()??'')))traffic.push('private-egress');if(url===baseURL+'/quota-fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body>Synthetic capacity fixture</body></html>'});if(url.includes('/auth/v1/')||url.includes('/rest/v1/cary_memory')||url.includes('/api/')){traffic.push(route.request().method());return route.abort();}if(url.startsWith(baseURL+'/'))return route.continue();return route.abort();});
  await page.goto('/quota-fixture');await page.clock.setFixedTime(new Date('2026-01-09T12:00:00Z'));
  const info=await page.evaluate(({language,M,V1,J,CV1,FILL,source,target,check,actual,headroom,fault})=>{
    localStorage.setItem(M,'guest');localStorage.setItem('rhythm_guest_meal_first_v1','true');localStorage.setItem('rhythm_voice_entry_seen_v1','true');localStorage.setItem('cary_onboarding_v2_complete','true');localStorage.setItem('rhythm_ui_language_v2',language);
    localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify({summary:'Synthetic local profile'}));
    if(fault)sessionStorage.setItem('escrow-fault',fault);
    localStorage.setItem(J,target);localStorage.setItem(CV1,check);
    if(!actual){localStorage.setItem(V1,source);return null;}
    const measure=(key:string)=>{let lo=0,hi=12*1024*1024;while(lo<hi){const middle=Math.ceil((lo+hi)/2);try{localStorage.setItem(key,'x'.repeat(middle));lo=middle}catch(e){if(!(e instanceof DOMException)||e.name!=='QuotaExceededError')throw e;hi=middle-1;}}localStorage.removeItem(key);return lo;};
    const capacity=measure('synthetic-capacity-probe');let side=1400,url='';
    for(let n=0;n<8;n++){
      const canvas=document.createElement('canvas');canvas.width=side;canvas.height=side;const ctx=canvas.getContext('2d')!,img=ctx.createImageData(side,side);let x=873691;
      for(let i=0;i<img.data.length;i+=4){x^=x<<13;x^=x>>>17;x^=x<<5;img.data[i]=x&255;img.data[i+1]=(x>>>8)&255;img.data[i+2]=(x>>>16)&255;img.data[i+3]=255;}
      ctx.putImageData(img,0,0);url=canvas.toDataURL('image/jpeg',0.95);
      if(url.length>=capacity*0.53&&url.length<=capacity*0.75)break;side=Math.max(200,Math.round(side*Math.sqrt(capacity*0.62/url.length)));
    }
    if(!url.startsWith('data:image/jpeg;base64,')||url.length<=capacity/2||url.length>capacity*0.8)throw new Error('Synthetic photo size did not fit');
    const rows=JSON.parse(source);rows[0].imageUrl=url;localStorage.setItem(V1,JSON.stringify(rows));const maxFiller=measure(FILL);const fillerLength=Math.max(0,maxFiller-headroom);localStorage.setItem(FILL,'x'.repeat(fillerLength));
    return {capacity,sourceLength:localStorage.getItem(V1)!.length,photoLength:url.length,fillerLength,headroom};
  },{language,M,V1,J,CV1,FILL,source,target,check,actual,headroom,fault});
  await page.addInitScript(({S,P,J,C,V1,CV1,B,A,MARK,actual})=>{
    const f=()=>sessionStorage.getItem('escrow-fault');
    const w=window as unknown as Window&{escrowEvents:EventLog[];escrowRaw:(keys:string[])=>Record<string,string|null>;escrowNativeOpen:typeof IDBFactory.prototype.open};
    w.escrowEvents=[];
    const get=Storage.prototype.getItem,set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
    w.escrowRaw=keys=>Object.fromEntries(keys.map(key=>[key,get.call(localStorage,key)]));
    const nativeOpen=IDBFactory.prototype.open;w.escrowNativeOpen=nativeOpen;
    const nativePut=IDBObjectStore.prototype.put,nativeGet=IDBObjectStore.prototype.get;
    let lastCommittedState:string|null=null,lastReopenedState:string|null=null,denialState:string|null=null;
    IDBFactory.prototype.open=function(name,version){
      if(name==='rhythm-guest-activation-v1'&&(f()==='idb-denied'||denialState!==null&&f()===denialState+'-readback-denied'))throw new DOMException('SECRET_SYNTHETIC_OPEN','InvalidStateError');
      return version===undefined?nativeOpen.call(this,name):nativeOpen.call(this,name,version);
    };
    IDBObjectStore.prototype.get=function(key){
      const req=nativeGet.call(this,key);
      if(this.transaction.db.name==='rhythm-guest-activation-v1'&&this.name==='activation'&&this.transaction.mode==='readonly'&&key==='current'){
        const tx=this.transaction;req.addEventListener('success',()=>{const state=req.result?.state;if(typeof state==='string')tx.addEventListener('complete',()=>{lastReopenedState=state;w.escrowEvents.push({kind:'idb-read-complete',state})},{once:true})},{once:true});
      }return req;
    };
    IDBObjectStore.prototype.put=function(value,key){
      const receiptWrite=this.transaction.db.name==='rhythm-guest-activation-v1'&&this.name==='activation'&&key==='current';
      const state=(value as {state?:string})?.state;
      if(receiptWrite&&state){w.escrowEvents.push({kind:'idb-put',state,strict:this.transaction.durability==='strict'});if(f()===state+'-noop')return this.get(key);}
      const req=key===undefined?nativePut.call(this,value):nativePut.call(this,value,key);
      if(receiptWrite&&state){
        const tx=this.transaction;req.addEventListener('success',()=>{
          denialState=state;
          if(f()===state+'-abort')tx.abort();
          if(state==='complete'&&f()==='cleanup-precommit-target')set.call(localStorage,J,'[{"id":"SYNTHETIC_EXTERNAL_REPLACE","title":"Synthetic replacement","date":"2026-01-08","time":"09:00"}]');
          if(state==='complete'&&f()==='cleanup-precommit-baseline')set.call(localStorage,B,'SYNTHETIC_EXTERNAL_BASELINE');
        },{once:true});
        tx.addEventListener('complete',()=>{lastCommittedState=state;w.escrowEvents.push({kind:'idb-write-complete',state});if(state==='complete'&&f()==='cleanup-postcommit-baseline')set.call(localStorage,B,'SYNTHETIC_EXTERNAL_BASELINE');if(f()===state+'-commit-cancel')window.dispatchEvent(new ErrorEvent('error',{message:'synthetic cancellation'}));},{once:true});
      }return req;
    };
    Storage.prototype.getItem=function(key){
      const value=get.call(this,key);
      if(this===localStorage&&key===MARK&&f()==='late-escrow-baseline-read'&&get.call(this,V1)!==null&&JSON.parse(get.call(this,S)||'null')?.mode==='guest-migration-escrow-v1')
        set.call(this,B,'SYNTHETIC_EXTERNAL_BASELINE');
      return value;
    };
    Storage.prototype.setItem=function(key,value){
      if(this!==localStorage)return set.call(this,key,value);
      w.escrowEvents.push({kind:'set',key});
      const mode=key===S?JSON.parse(value).mode:null,initialCopy=key===J&&get.call(this,V1)!==null&&get.call(this,S)===null;
      try{
        if(initialCopy&&!actual&&f()!=='check-in-quota'){
          if(f()==='initial-quota-committed-throw')set.call(this,key,value);
          throw new DOMException('SECRET_SYNTHETIC_QUOTA','QuotaExceededError');
        }
        if(key===P&&f()==='pointer-noop'||mode==='guest-migration-escrow-v1'&&f()==='marker-noop'||mode==='guest-activation-v1'&&f()==='final-scope-noop')return;
        if(key===C&&get.call(this,CV1)!==null&&get.call(this,S)===null&&f()==='check-in-quota'||key===P&&f()==='pointer-quota'||mode==='guest-migration-escrow-v1'&&f()==='marker-quota'||key===J&&get.call(this,V1)===null&&f()==='second-target-quota'||key===C&&f()==='remaining-target-quota')throw new DOMException('SECRET_SYNTHETIC_QUOTA','QuotaExceededError');
        const result=set.call(this,key,value);
        if(mode==='guest-migration-escrow-v1'&&f()==='marker-collateral-baseline')set.call(this,B,'SYNTHETIC_EXTERNAL_BASELINE');
        if(mode==='guest-migration-escrow-v1'&&f()==='marker-collateral-session')set.call(this,A,'SYNTHETIC_FOREIGN_SESSION');
        if(key===J&&get.call(this,V1)===null&&f()==='target-committed-throw'||mode==='guest-activation-v1'&&f()==='final-scope-committed-throw'||mode==='guest-migration-escrow-v1'&&f()==='marker-committed-throw')throw new Error('SECRET_SYNTHETIC_COMMITTED');
        return result;
      }catch(e){w.escrowEvents.push({kind:'error',key,name:e instanceof Error?e.name:'unknown',native:e instanceof DOMException});throw e;}
    };
    Storage.prototype.removeItem=function(key){
      if(this!==localStorage)return remove.call(this,key);
      const marker=JSON.parse(get.call(this,S)||'null'),pointer=JSON.parse(get.call(this,P)||'null');
      const protectedSource=(key===V1||key===CV1)&&marker?.mode==='guest-migration-escrow-v1'&&marker.generation===pointer?.generation&&(lastCommittedState==='escrow'||lastReopenedState==='escrow')&&lastReopenedState==='escrow';
      w.escrowEvents.push({kind:'remove',key,protected:protectedSource});
      if(key===V1&&f()==='source-remove-noop')return;
      const result=remove.call(this,key);
      if(key===V1&&f()==='source-remove-committed-throw')throw new Error('SECRET_SYNTHETIC_REMOVE');
      return result;
    };
  },{S,P,J,C,V1,CV1,B,A,MARK,actual});
  return {traffic,info};
}
async function complete(page:Page,originalSource=source,originalTarget=target){
  await expect(page.getByTestId('guest-day-hub')).toBeVisible(originalSource.length>1024*1024?{timeout:15_000}:undefined);const after=await state(page);
  expect(after[J]===JSON.stringify([...JSON.parse(originalTarget),...JSON.parse(originalSource)])).toBe(true);expect(after[C]).toBe(check);expect(after[V1]).toBeNull();expect(after[CV1]).toBeNull();expect(after[MARK]).toBe('done');expect(after[A]).toBeNull();expect(after[B]).toBeNull();expect(after[OB]).toBeNull();
  const physical=JSON.parse(after[S]!);expect(physical.mode).toBe('guest-activation-v1');expect(JSON.parse(after[P]!)).toEqual({version:1,generation:physical.generation});expect(await receipt(page)).toEqual({version:1,state:'complete',generation:physical.generation});
  return physical.generation as string;
}
const assertEscrow=async(page:Page,preimage:unknown[],stateName='escrow')=>{
  const saved=await receipt(page);expect(saved).toMatchObject({version:1,state:stateName,sourceIndex:2,digest:expect.stringMatching(/^[a-f0-9]{64}$/)});expect(JSON.stringify(saved?.preimage)===JSON.stringify(preimage)).toBe(true);return saved!;
};
const assertNoRemove=async(page:Page)=>expect((await relevant(page)).filter(e=>e.kind==='remove')).toEqual([]);

for(const language of ['ar','en'] as const){
  test(`native real quota ${language}: large valid JPEG, exact prior/source recovery, real first write and cross-tab reload`,async({page,context,baseURL})=>{
    const {info,traffic}=await setup(page,context,baseURL!,language,null,true);expect(info!.sourceLength).toBeGreaterThan(info!.capacity/2);
    const before=await state(page),raw=before[V1]!;await page.goto('/');const generation=await complete(page,raw,before[J]!);
    const trace=await relevant(page);expect(trace).toContainEqual({kind:'error',key:J,name:'QuotaExceededError',native:true});const reclaim=trace.findIndex(e=>e.kind==='remove'&&e.key===V1);
    expect(reclaim).toBeGreaterThan(trace.findIndex(e=>e.kind==='idb-write-complete'&&e.state==='escrow'));expect(reclaim).toBeGreaterThan(trace.findIndex(e=>e.kind==='idb-read-complete'&&e.state==='escrow'));expect(trace[reclaim].protected).toBe(true);expect(trace.filter(e=>e.kind==='idb-put')).toEqual([{kind:'idb-put',state:'escrow',strict:true},{kind:'idb-put',state:'escrow-pending',strict:true},{kind:'idb-put',state:'complete',strict:true}]);
    expect((await state(page))[FILL]===before[FILL]).toBe(true);expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_moments_v2')!)[1].imageUrl.startsWith('data:image/jpeg;base64,'))).toBe(true);
    // Actual scoped first meal write; keep the exact preexisting large image.
    await page.getByTestId('today-visual-meal').click();const editor=page.getByTestId('visual-meal-dialog');
    await expect(editor).toBeVisible();await editor.getByRole('button',{name:language==='ar'?'شكشوكة':'Shakshuka',exact:true}).click();await editor.getByRole('button',{name:language==='ar'?'احفظ الوجبة':'Save meal',exact:true}).click();await expect(editor).toHaveCount(0);
    const saved=(await state(page))[J]!;expect(JSON.stringify(JSON.parse(saved).find((x:{id:string})=>x.id===row.id))===JSON.stringify(JSON.parse(raw)[0])).toBe(true);expect(JSON.parse(saved)).toHaveLength(3);
    await page.reload();await expect(page.getByTestId('guest-day-hub')).toBeVisible();expect((await state(page))[J]===saved).toBe(true);expect(JSON.parse((await state(page))[S]!).generation).toBe(generation);
    const second=await context.newPage();await second.goto('/');await expect(second.getByTestId('guest-day-hub')).toBeVisible();expect((await state(second))[J]===saved).toBe(true);expect(await receipt(second)).toEqual({version:1,state:'complete',generation});expect(traffic).toEqual([]);
  });
  test(`real native capacity exhausted even for marker ${language}: intact original and retained escrow until room exists`,async({page,context,baseURL})=>{
    const {info,traffic}=await setup(page,context,baseURL!,language,null,true,0);const before=await state(page);await page.goto('/');await hold(page,'legacy-copy-recovery-unverified');await assertNoRemove(page);const after=await state(page);
    for(const k of proofKeys)expect(after[k]===before[k]).toBe(true);const saved=await assertEscrow(page,proofKeys.map(k=>before[k]));
    expect((await events(page)).some(e=>e.kind==='error'&&e.native&&e.name==='QuotaExceededError'&&(e.key===P||e.key===S))).toBe(true);
    await page.evaluate(({FILL,size})=>localStorage.setItem(FILL,'x'.repeat(size)),{FILL,size:info!.fillerLength-4096});await reload(page);expect(await complete(page,before[V1]!,before[J]!)).toBe(saved.generation);expect(traffic).toEqual([]);
  });
  for(const [fault,reason] of [
    ['escrow-abort','activation-receipt-unverified'],['escrow-noop','activation-receipt-unverified'],['escrow-readback-denied','activation-receipt-unverified'],
    ['pointer-noop','legacy-copy-recovery-unverified'],['pointer-quota','legacy-copy-recovery-unverified'],['marker-noop','legacy-copy-recovery-unverified'],['marker-quota','legacy-copy-recovery-unverified'],['marker-committed-throw','legacy-copy-recovery-unverified'],['source-remove-noop','legacy-copy-recovery-unverified'],
  ] as const)test(`protected quota ${language}: ${fault} before reclaim holds original, exact retry`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,fault);const before=await state(page);await page.goto('/');await hold(page,reason);
    const after=await state(page);for(const k of proofKeys)expect(after[k]).toBe(before[k]);if(fault!=='source-remove-noop')await assertNoRemove(page);
    if(fault==='escrow-abort'||fault==='escrow-noop')expect(await receipt(page)).toBeNull();else await assertEscrow(page,proofKeys.map(k=>before[k]));
    await clearFault(page);await reload(page);await complete(page);expect(traffic).toEqual([]);
  });
  for(const [fault,reason,phase] of [
    ['second-target-quota','legacy-copy-recovery-unverified','escrow'],['remaining-target-quota','legacy-copy-recovery-unverified','escrow'],
    ['target-committed-throw','legacy-copy-recovery-unverified','escrow'],['escrow-pending-abort','activation-receipt-unverified','escrow'],
    ['escrow-pending-noop','activation-receipt-unverified','escrow'],['escrow-pending-readback-denied','activation-receipt-unverified','escrow-pending'],
    ['final-scope-noop','scope-publication-unverified','escrow-pending'],['final-scope-committed-throw','scope-publication-unverified','escrow-pending'],
    ['complete-abort','activation-receipt-unverified','escrow-pending'],['complete-noop','activation-receipt-unverified','escrow-pending'],['complete-readback-denied','activation-receipt-unverified','complete'],
  ] as const)test(`protected quota ${language}: ${fault} retains exact committed phase and retries without duplicate reclaim`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,fault);const original=await state(page);await page.goto('/');await hold(page,reason);const after=await state(page);
    expect(after[V1]).toBeNull();if(fault==='second-target-quota'||fault==='remaining-target-quota')expect(after[CV1]).toBe(check);
    const saved=phase==='complete'?await receipt(page):await assertEscrow(page,proofKeys.map(k=>original[k]),phase);
    expect(saved?.state).toBe(phase);expect((await relevant(page)).filter(e=>e.kind==='remove'&&e.key===V1)).toEqual([{kind:'remove',key:V1,protected:true}]);
    if(fault==='second-target-quota'||fault==='remaining-target-quota')expect((await relevant(page)).filter(e=>e.kind==='remove')).toHaveLength(1);
    await clearFault(page);await reload(page);expect(await complete(page)).toBe(saved!.generation);expect((await relevant(page)).filter(e=>e.kind==='remove'&&e.key===V1)).toEqual([]);expect(traffic).toEqual([]);
  });
  test(`protected quota ${language}: committed source removal exception still completes only after exact proof`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'source-remove-committed-throw');await page.goto('/');await complete(page);expect((await relevant(page)).filter(e=>e.kind==='remove'&&e.key===V1)).toEqual([{kind:'remove',key:V1,protected:true}]);expect(traffic).toEqual([]);
  });
  for(const fault of ['marker-collateral-baseline','marker-collateral-session','late-escrow-baseline-read','cleanup-precommit-target','cleanup-precommit-baseline'] as const)test(`protected quota ${language}: ${fault} aborts, raw escrow survives and no reload admission`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,fault);const original=await state(page);await page.goto('/');await hold(page);const after=await state(page),saved=await assertEscrow(page,proofKeys.map(k=>original[k]),fault.startsWith('cleanup')?'escrow-pending':'escrow');
    if(!fault.startsWith('cleanup')){expect(after[V1]).toBe(source);await assertNoRemove(page);}else expect(after[V1]).toBeNull();
    await clearFault(page);await reload(page);await hold(page);expect(await state(page)).toEqual(after);expect(await receipt(page)).toEqual(saved);expect((await relevant(page)).filter(e=>['set','remove','idb-put'].includes(e.kind))).toEqual([]);expect(traffic).toEqual([]);
  });
  for(const fault of ['escrow-commit-cancel','escrow-pending-commit-cancel'] as const)test(`protected quota ${language}: ${fault} stops mount and reload resumes exact generation`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,fault);const original=await state(page);await page.goto('/');await expect(page.locator('#rhythm-fatal')).toBeVisible();await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);
    await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));const saved=await assertEscrow(page,proofKeys.map(k=>original[k]),fault==='escrow-commit-cancel'?'escrow':'escrow-pending');if(fault==='escrow-commit-cancel')expect((await state(page))[V1]).toBe(source);
    await clearFault(page);await page.reload();expect(await complete(page)).toBe(saved.generation);expect(traffic).toEqual([]);
  });
  for(const variant of ['scope-lost','pointer-lost','both-lost','orphan-baseline','orphan-empty','foreign-ordinary-reserved'] as const)test(`protected quota ${language}: ${variant} never escapes retained escrow`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'second-target-quota');const original=await state(page);await page.goto('/');await hold(page,'legacy-copy-recovery-unverified');const saved=await assertEscrow(page,proofKeys.map(k=>original[k]));
    await page.evaluate(({variant,S,P,J,C,V1,CV1,OLDJ,OLDC,MARK,B})=>{
      if(variant==='scope-lost'||variant==='both-lost'||variant==='orphan-baseline'||variant==='orphan-empty')localStorage.removeItem(S);
      if(variant==='pointer-lost'||variant==='both-lost'||variant==='orphan-baseline'||variant==='orphan-empty')localStorage.removeItem(P);
      if(variant==='orphan-baseline')localStorage.setItem(B,'SYNTHETIC_EXTERNAL_BASELINE');
      if(variant==='orphan-empty')for(const key of [J,C,V1,CV1,OLDJ,OLDC,MARK])localStorage.removeItem(key);
      if(variant==='foreign-ordinary-reserved'){const scope=JSON.parse(localStorage.getItem(S)!);localStorage.setItem(S,JSON.stringify({generation:scope.generation,mode:'guest',accountId:null}));localStorage.removeItem(P);}
    },{variant,S,P,J,C,V1,CV1,OLDJ,OLDC,MARK,B});
    const injected=await state(page);await clearFault(page);await reload(page);await hold(page);expect(await state(page)).toEqual(injected);expect(await receipt(page)).toEqual(saved);expect((await relevant(page)).filter(e=>['set','remove','idb-put'].includes(e.kind))).toEqual([]);expect(injected[Q]).toBeNull();expect(traffic).toEqual([]);
  });
  test(`protected quota ${language}: native DOMException after committed initial copy is NOT eligible`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'initial-quota-committed-throw');await page.goto('/');await hold(page,'legacy-copy-unverified');const after=await state(page);expect(after[J]).toBe(merged);expect(after[V1]).toBe(source);expect(after[S]).toBeNull();expect(after[P]).toBeNull();expect(await receipt(page)).toBeNull();await assertNoRemove(page);
    await clearFault(page);await reload(page);await complete(page);expect((await relevant(page)).filter(e=>e.kind==='idb-put'&&e.state==='escrow')).toEqual([]);expect(traffic).toEqual([]);
  });
  test(`protected quota ${language}: later check-in source triggers the one escrow, earlier verified normal copy retained`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'check-in-quota');await page.goto('/');await complete(page);
    const trace=await relevant(page);expect(trace).toContainEqual({kind:'error',key:C,name:'QuotaExceededError',native:true});
    const removals=trace.filter(e=>e.kind==='remove');expect(removals).toEqual([{kind:'remove',key:V1,protected:false},{kind:'remove',key:CV1,protected:true}]);
    expect(trace.findIndex(e=>e.kind==='remove'&&e.key===V1)).toBeLessThan(trace.findIndex(e=>e.kind==='idb-write-complete'&&e.state==='escrow'));expect(traffic).toEqual([]);
  });
  for(const kind of ['idb-denied','malformed','foreign'] as const)test(`protected quota ${language}: existing escrow ${kind} never mutates its protected phase`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'second-target-quota');const original=await state(page);await page.goto('/');await hold(page,'legacy-copy-recovery-unverified');const saved=await assertEscrow(page,proofKeys.map(k=>original[k]));const before=await state(page);
    if(kind==='idb-denied')await page.evaluate(()=>sessionStorage.setItem('escrow-fault','idb-denied'));
    else{
      await clearFault(page);
      await page.evaluate(({kind,saved})=>new Promise<void>((resolve,reject)=>{
        const open=(window as unknown as Window&{escrowNativeOpen:typeof IDBFactory.prototype.open}).escrowNativeOpen;const request=open.call(indexedDB,'rhythm-guest-activation-v1',1);request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('activation','readwrite');tx.objectStore('activation').put(kind==='malformed'?{...saved,extra:'SYNTHETIC_INVALID'}:{...saved,generation:'activation-v1:e0f0b070-4bd0-4fa2-a73e-96f2ad58bc60'},'current');tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error);};
      }),{kind,saved});
    }
    const beforeReceipt=await receipt(page);await reload(page);await hold(page);expect(await state(page)).toEqual(before);expect(await receipt(page)).toEqual(beforeReceipt);expect((await relevant(page)).filter(e=>['set','remove','idb-put'].includes(e.kind))).toEqual([]);expect(traffic).toEqual([]);
  });
  test(`protected quota ${language}: native Web Lock serializes two tabs resuming a reclaimed source`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'second-target-quota');const original=await state(page);await page.goto('/');await hold(page,'legacy-copy-recovery-unverified');const saved=await assertEscrow(page,proofKeys.map(k=>original[k]));
    await clearFault(page);const second=await context.newPage();await Promise.all([page.reload(),second.goto('/')]);expect(await complete(page)).toBe(saved.generation);expect(await complete(second)).toBe(saved.generation);expect((await relevant(page)).filter(e=>e.kind==='remove'&&e.key===V1)).toEqual([]);expect(traffic).toEqual([]);
  });

  test(`protected quota ${language}: post-commit baseline drift cannot admit current or later startup`,async({page,context,baseURL})=>{
    const {traffic}=await setup(page,context,baseURL!,language,'cleanup-postcommit-baseline');await page.goto('/');await hold(page,'activation-proof-unverified');const after=await state(page),saved=await receipt(page);
    expect(saved).toEqual({version:1,state:'complete',generation:JSON.parse(after[S]!).generation});expect(after[J]).toBe(merged);expect(after[C]).toBe(check);expect(after[B]).toBe('SYNTHETIC_EXTERNAL_BASELINE');
    await clearFault(page);await reload(page);await hold(page,'activation-proof-unverified');expect(await state(page)).toEqual(after);expect(await receipt(page)).toEqual(saved);expect((await relevant(page)).filter(e=>['set','remove','idb-put'].includes(e.kind))).toEqual([]);expect(traffic).toEqual([]);
  });

}
