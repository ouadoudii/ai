import { expect, test, type BrowserContext, type Page } from './support/scopedTest';

const S = 'nimmapp_journal_scope_v1';
const P = 'nimmapp_guest_migration_activation_v1';
const M = 'cary_access_mode_v1';
const A = 'cary_auth_session_v1';
const J = 'nimmapp_moments_v2';
const C = 'nimmapp_checkins_v2';
const V1 = 'nimmapp_moments_v1';
const CV1 = 'nimmapp_checkins_v1';
const OLDJ = 'food_journey_moments_v1';
const OLDC = 'getyourcoach_checkins_v1';
const BASE = 'nimmapp_cloud_sync_baseline_v2';
const OLD_BASE = 'nimmapp_cloud_sync_baseline_v1';
const MARK = 'cary_storage_schema_v3';
const keys = [S,P,M,A,J,C,V1,CV1,OLDJ,OLDC,BASE,OLD_BASE,MARK];
const meal = JSON.stringify([{id:'synthetic-legacy',title:'Synthetic legacy meal',date:'2026-01-09',time:'08:15',createdAt:1,category:'breakfast',imageUrl:'',tags:[]}]);
const guest = {[M]:'guest','rhythm_guest_meal_first_v1':'true','rhythm_voice_entry_seen_v1':'true','cary_onboarding_v2_complete':'true'};

async function prepare(page:Page, context:BrowserContext, baseURL:string, language:'en'|'ar', seed:Record<string,string>, fault:string|null=null) {
  const foreignRequests: string[] = [];
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url === baseURL + '/legacy-migration-fixture') return route.fulfill({ contentType:'text/html', body:'<!doctype html><html><body>Synthetic fixture</body></html>' });
    if (url.includes('/auth/v1/') || url.includes('/rest/v1/cary_memory') || url.includes('/api/')) {
      foreignRequests.push(route.request().method());
      return route.abort();
    }
    if (url.startsWith(baseURL + '/')) return route.continue();
    return route.abort();
  });
  await page.goto('/legacy-migration-fixture');
  await page.evaluate(({seed,language,fault})=>{
    for(const [key,value] of Object.entries(seed))localStorage.setItem(key,value);
    localStorage.setItem('rhythm_ui_language_v2',language);
    if(fault)sessionStorage.setItem('legacy-migration-fault',fault);
  },{seed,language,fault});
  await page.addInitScript(({target,destination,marker,baseline,scope,pointer,keys})=>{
    const f=()=>sessionStorage.getItem('legacy-migration-fault');
    const originalGet=Storage.prototype.getItem, originalSet=Storage.prototype.setItem, originalRemove=Storage.prototype.removeItem;
    let markerReads=0, scopePublished=false, pointerPublished=false, completeWritten=false, pendingWritten=false;
    const dbName='rhythm-guest-activation-v1';
    const nativeOpen=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(name,version){
      if(name===dbName&&(f()==='idb-denied'||(f()==='idb-complete-readback-denied'&&completeWritten)||(f()==='idb-pending-readback-denied'&&pendingWritten)))
        throw new DOMException('SECRET_IDB_OPEN','InvalidStateError');
      return version===undefined?nativeOpen.call(this,name):nativeOpen.call(this,name,version);
    };
    const nativePut=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      const state=(value as {state?:string})?.state;
      const receiptWrite=this.transaction.db.name===dbName && this.name==='activation' && key==='current';
      // A silent adapter no-op keeps a genuine completed IDB transaction
      // but does not publish the requested state.
      if(receiptWrite && f()===`idb-${state}-noop`)return this.get(key);
      const req=key===undefined?nativePut.call(this,value):nativePut.call(this,value,key);
      if(receiptWrite){
        // Arm denial at native request success. Application still waits for
        // actual transaction completion before opening the readback; avoid a
        // listener-order race after its completion promise has resolved.
        req.addEventListener('success',()=>{if(state==='complete')completeWritten=true;if(state==='pending')pendingWritten=true;
          if(f()===`idb-${state}-abort`)this.transaction.abort();},{once:true});
        if(state==='pending'&&f()==='idb-pending-cancel'){
          const tx=this.transaction,previous=tx.oncomplete;
          tx.oncomplete=function(event){window.dispatchEvent(new ErrorEvent('error',{message:'synthetic cancellation'}));previous?.call(this,event);};
        }
      }
      return req;
    };
    const w=window as Window & { legacyWrites?:string[][]; legacySnapshot?:()=>Record<string,string|null> };
    w.legacyWrites=[];
    w.legacySnapshot=()=>Object.fromEntries(keys.map(key=>[key,originalGet.call(localStorage,key)]));
    Storage.prototype.getItem=function(key){
      if(this===localStorage&&key===pointer&&pointerPublished&&f()==='pointer-read-denied')throw new Error('SECRET_POINTER_READ');
      if(this===localStorage&&key===scope&&scopePublished&&(f()==='scope-read-denied'||f()?.endsWith('-read-denied')&&f()?.startsWith('scope-collateral-')))throw new Error('SECRET_SCOPE_READ');
      if(this===localStorage&&key===marker&&f()==='late-baseline-read-drift'&&++markerReads===3)
        originalSet.call(this,baseline,'SYNTHETIC_EXTERNAL_DRIFT');
      return originalGet.call(this,key);
    };
    Storage.prototype.setItem=function(key,value){
      if(this===localStorage){
        w.legacyWrites!.push(['set',key]);
        if(key===destination&&f()==='copy-noop'||key===marker&&f()==='marker-noop')return;
        if(key===pointer){
          if(f()==='pointer-noop')return;pointerPublished=true;
          if(f()==='pointer-committed-throw'){originalSet.call(this,key,value);throw new Error('SECRET_POINTER_WRITE');}
        }
        if(key===scope&&['guest','guest-activation-v1'].includes(JSON.parse(value).mode)){
          if(f()==='scope-noop')return;
          scopePublished=true;
          if(f()==='scope-reserved-downgrade-pointer-loss'){
            originalSet.call(this,key,JSON.stringify({...JSON.parse(value),mode:'guest'}));
            originalRemove.call(this,pointer);
            originalSet.call(this,destination,JSON.stringify([{id:'synthetic-external',title:'SYNTHETIC_EXTERNAL_REPLACEMENT',date:'2026-01-09',time:'08:15'}]));
            return;
          }
          if(f()?.startsWith('scope-collateral-')){
            originalSet.call(this,key,value);
            if(f()?.includes('-target'))originalSet.call(this,destination,JSON.stringify([{id:'synthetic-external',title:'SYNTHETIC_EXTERNAL_REPLACEMENT',date:'2026-01-09',time:'08:15'}]));
            else originalSet.call(this,baseline,'SYNTHETIC_EXTERNAL_DRIFT');
            if(f()?.endsWith('-throw'))throw new Error('SECRET_SCOPE_WRITE');
            return;
          }
          if(f()==='scope-committed-throw'){
            originalSet.call(this,key,value);throw new Error('SECRET_SCOPE_WRITE');
          }
        }
        if(key===destination&&f()==='copy-committed-throw'){
          originalSet.call(this,key,value);
          throw new Error('SECRET_SYNTHETIC_COPY');
        }
      }
      return originalSet.call(this,key,value);
    };
    Storage.prototype.removeItem=function(key){
      if(this===localStorage){
        w.legacyWrites!.push(['remove',key]);
        if(key===target&&f()==='remove-noop')return;
      }
      originalRemove.call(this,key);
      if(this===localStorage&&key===target){
        if(f()==='remove-committed-drift'){
          originalSet.call(this,baseline,'SYNTHETIC_EXTERNAL_DRIFT');
          throw new Error('SECRET_SYNTHETIC_REMOVE');
        }
        if(f()==='source-remove-committed-throw')throw new Error('SECRET_SYNTHETIC_REMOVE');
      }
    };
  },{target:V1,destination:J,marker:MARK,baseline:BASE,scope:S,pointer:P,keys});
  return foreignRequests;
}
const snapshot=(page:Page)=>page.evaluate(keys=>(window as Window & {legacySnapshot?:()=>Record<string,string|null>}).legacySnapshot?.()??Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),keys);
const writes=(page:Page)=>page.evaluate(()=>(window as Window & {legacyWrites?:string[][]}).legacyWrites);
async function readNativeReceipt(page:Page):Promise<{version:number;state:string;generation:string;digest?:string}|null>{
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('rhythm-guest-activation-v1',1);open.onerror=()=>reject(new Error('synthetic receipt open failed'));
    open.onsuccess=()=>{const db=open.result;const tx=db.transaction('activation','readonly');const read=tx.objectStore('activation').get('current');
      tx.oncomplete=()=>{db.close();resolve(read.result??null);};tx.onabort=tx.onerror=()=>{db.close();reject(new Error('synthetic receipt read failed'));};};
  }));
}

async function expectReason(page:Page,reason:string) {
  const panel=page.locator('#rhythm-startup-recovery');
  await expect(panel).toBeVisible();
  await expect(panel.locator('#rhythm-startup-reason')).toHaveText(reason);
  await expect(panel.getByRole('button')).toHaveCount(1);
  await expect(page.locator('#root')).not.toBeVisible();
  await expect(page.getByTestId('guest-day-hub')).toHaveCount(0);
  await expect(page.getByTestId('personal-data-export')).toHaveCount(0);
  expect(await panel.innerText()).not.toContain('SECRET_SYNTHETIC');
}


for(const language of ['en','ar'] as const){
  test(`unscoped migration preserves every raw source when a later legacy source is invalid (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal,[OLDC]:'[{"id":"invalid-late-check"}]'});
    const before=await snapshot(page);
    await page.goto('/');
    await expectReason(page,'legacy-source-invalid');
    expect(await snapshot(page)).toEqual(before);
    expect(await writes(page)).toEqual([]);
    expect(requests).toEqual([]);
  });
  test(`unscoped migration recognizes verified committed removal despite exception (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},'source-remove-committed-throw');
    await page.goto('/');
    await expect(page.getByTestId('guest-day-hub')).toBeVisible({timeout:5000});
    const after=await snapshot(page);
    expect(after[J]).toBe(meal);
    expect(after[V1]).toBeNull();
    expect(after[A]).toBeNull();
    expect(after[BASE]).toBeNull();
    expect(after[OLD_BASE]).toBeNull();
    expect(JSON.parse(after[S]!).mode).toBe('guest-activation-v1');
    expect(requests).toEqual([]);
    await expect(page.locator('#rhythm-startup-recovery')).toHaveCount(0);
  });
  for(const [label,seed,reason] of [
    ['malformed-target',{...guest,[V1]:meal,[J]:'[{"id":"invalid"}]'},'legacy-target-invalid'],
    ['conflicting-ids',{...guest,[V1]:meal,[J]:meal.replace('Synthetic legacy meal','Different version')},'legacy-id-conflict'],
    ['raw-precision-collision',{...guest,[V1]:meal.slice(0,-2)+',"opaque":9007199254740993}]',[J]:meal.slice(0,-2)+',"opaque":9007199254740992}]'},'legacy-source-invalid'],
    ['duplicate-source-properties',{...guest,[V1]:meal.slice(0,-2)+',"opaque":{"a":1,"a":2}}]'},'legacy-source-invalid'],
    ['raw-overflow',{...guest,[V1]:meal.slice(0,-2)+',"opaque":1e400}]'},'legacy-source-invalid'],
  ] as const){
    test(`unscoped migration preserves bytes for ${label} (${language})`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,language,seed);
      const before=await snapshot(page);
      await page.goto('/');
      await expectReason(page,reason);
      expect(await snapshot(page)).toEqual(before);
      expect(await writes(page)).toEqual([]);
      expect(requests).toEqual([]);
    });
  }
  for(const [fault,reason,copyPresent,sourcePresent] of [
    ['copy-noop','legacy-copy-unverified',false,true],
    ['copy-committed-throw','legacy-copy-unverified',true,true],
    ['remove-noop','legacy-removal-unverified',true,true],
    ['marker-noop','legacy-finalization-unverified',true,false],
  ] as const){
    test(`unscoped migration blocks and retries only a verified ${fault} (${language})`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},fault);
      await page.goto('/');
      await expectReason(page,reason);
      const pending=await snapshot(page);
      expect(pending[S]).toBeNull();
      expect(pending[MARK]).toBeNull();
      expect(pending[J]).toBe(copyPresent?meal:null);
      expect(pending[V1]).toBe(sourcePresent?meal:null);
      expect(pending[A]).toBeNull();
      expect(pending[BASE]).toBeNull();
      expect(pending[OLD_BASE]).toBeNull();
      expect(requests).toEqual([]);
      await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));
      const navigation=page.waitForNavigation();
      await page.locator('#rhythm-startup-recovery').getByRole('button').click();
      await navigation;
      await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      const completed=await snapshot(page);
      expect(completed[J]).toBe(meal);
      expect(completed[V1]).toBeNull();
      expect(completed[MARK]).toBe('done');
      expect(JSON.parse(completed[S]!).mode).toBe('guest-activation-v1');
      if(copyPresent)expect(await writes(page)).not.toContainEqual(['set',J]);
      expect(requests).toEqual([]);
    });
  }
  test(`unscoped migration never activates after a committed removal with changed proof (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},'remove-committed-drift');
    await page.goto('/');
    await expectReason(page,'storage-changed');
    const pending=await snapshot(page);
    expect(pending[S]).toBeNull();
    expect(pending[J]).toBe(meal);
    expect(pending[V1]).toBeNull();
    expect(pending[BASE]).toBe('SYNTHETIC_EXTERNAL_DRIFT');
    expect(pending[MARK]).toBeNull();
    expect(await writes(page)).toEqual([['set',J],['remove',V1]]);
    expect(requests).toEqual([]);
  });

  for(const [fault,scopePresent] of [
    ['scope-noop',false],['scope-committed-throw',true],['scope-read-denied',true],
  ] as const){
    test(`unscoped migration preserves verified journal across ${fault} and normal retry (${language})`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},fault);
      await page.goto('/');
      await expectReason(page,'scope-publication-unverified');
      const pending=await snapshot(page);
      expect(pending[J]).toBe(meal);expect(pending[V1]).toBeNull();
      expect(pending[M]).toBe('guest');expect(pending[A]).toBeNull();expect(pending[BASE]).toBeNull();expect(pending[OLD_BASE]).toBeNull();
      if(scopePresent)expect(JSON.parse(pending[S]!).mode).toBe('guest-activation-v1');
      else expect(pending[S]).toBeNull();
      expect((await writes(page))?.filter(([,key])=>key===S)).toEqual([['set',S]]);
      expect(requests).toEqual([]);
      await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));
      await page.reload();
      await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      const completed=await snapshot(page);
      expect(completed[J]).toBe(meal);expect(completed[V1]).toBeNull();
      expect(JSON.parse(completed[S]!).mode).toBe('guest-activation-v1');
      if(scopePresent)expect(completed).toEqual(pending);
      expect(requests).toEqual([]);
    });
  }

  test(`unscoped migration rechecks late baseline after reading marker before source removal (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal,[J]:meal,[MARK]:'done'},'late-baseline-read-drift');
    await page.goto('/');
    await expectReason(page,'storage-changed');
    const pending=await snapshot(page);
    expect(pending[S]).toBeNull();
    expect(pending[J]).toBe(meal);
    expect(pending[V1]).toBe(meal);
    expect(pending[BASE]).toBe('SYNTHETIC_EXTERNAL_DRIFT');
    expect(await writes(page)).toEqual([]);
    expect(requests).toEqual([]);
  });

  for(const [fault,reason] of [
    ['scope-collateral-target','activation-proof-unverified'],
    ['scope-collateral-baseline','activation-proof-unverified'],
    ['scope-collateral-target-read-denied','scope-publication-unverified'],
    ['scope-collateral-baseline-throw','scope-publication-unverified'],
  ] as const){
    test(`activation proof blocks compound publication ${fault} on every restart (${language})`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},fault);
      await page.goto('/');
      await expectReason(page,reason);
      const pending=await snapshot(page);
      expect(pending[V1]).toBeNull();expect(pending[M]).toBe('guest');expect(pending[A]).toBeNull();
      expect(pending[P]).not.toBeNull();expect(JSON.parse(pending[S]!).mode).toBe('guest-activation-v1');
      if(fault.includes('-target'))expect(pending[J]).toContain('SYNTHETIC_EXTERNAL_REPLACEMENT');
      else {expect(pending[J]).toBe(meal);expect(pending[BASE]).toBe('SYNTHETIC_EXTERNAL_DRIFT');}
      expect((await writes(page))?.filter(([operation,key])=>operation==='remove'&&key===P)).toEqual([]);
      await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));
      const receipt=await readNativeReceipt(page);expect(receipt).toMatchObject({state:'pending',digest:expect.stringMatching(/^[a-f0-9]{64}$/)});
      for(let restart=0;restart<2;restart++){
        await page.reload();await expectReason(page,'activation-proof-unverified');
        expect(await snapshot(page)).toEqual(pending);expect(await writes(page)).toEqual([]);
        expect(await readNativeReceipt(page)).toEqual(receipt);
      }
      expect(requests).toEqual([]);
    });
  }
  for(const [fault,reason,physicalPresent,pointerPresent] of [
    ['pointer-noop','activation-proof-unverified',false,false],['pointer-committed-throw','activation-proof-unverified',false,true],
    ['pointer-read-denied','activation-proof-unverified',false,true],['idb-pending-abort','activation-receipt-unverified',false,false],['idb-pending-noop','activation-receipt-unverified',false,false],
    ['idb-pending-readback-denied','activation-receipt-unverified',false,false],
    ['idb-complete-abort','activation-receipt-unverified',true,true],['idb-complete-noop','activation-receipt-unverified',true,true],['idb-complete-readback-denied','activation-receipt-unverified',true,true],
  ] as const){
    test(`native activation receipt failure ${fault} retries only exact proof (${language})`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},fault);
      await page.goto('/');await expectReason(page,reason);
      const pending=await snapshot(page);expect(pending[J]).toBe(meal);expect(pending[V1]).toBeNull();expect(Boolean(pending[S])).toBe(physicalPresent);expect(Boolean(pending[P])).toBe(pointerPresent);
      await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));
      const receipt=await readNativeReceipt(page);
      if(fault==='idb-pending-abort'||fault==='idb-pending-noop')expect(receipt).toBeNull();
      else expect(receipt).toMatchObject({state:fault==='idb-complete-readback-denied'?'complete':'pending'});
      await page.reload();await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      const after=await snapshot(page), complete=await readNativeReceipt(page);
      expect(after[J]).toBe(meal);expect(after[V1]).toBeNull();expect(JSON.parse(after[S]!).mode).toBe('guest-activation-v1');
      expect(complete).toEqual({version:1,state:'complete',generation:JSON.parse(after[S]!).generation});
      expect(JSON.parse(after[P]!).generation).toBe(JSON.parse(after[S]!).generation);
      if(receipt)expect(complete.generation).toBe(receipt.generation);
      expect((await writes(page))?.some(([operation,key])=>key===J||key===V1||operation==='remove'&&key===P)).toBe(false);
      expect(requests).toEqual([]);
    });
  }
  test(`IDB unavailable blocks material legacy without mutating source (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},'idb-denied');
    const original=await snapshot(page);await page.goto('/');await expectReason(page,'activation-receipt-unverified');
    expect(await snapshot(page)).toEqual(original);expect(await writes(page)).toEqual([]);expect(requests).toEqual([]);
  });
  test(`completed activation survives editing and a second tab without a stale digest (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal});
    await page.goto('/');await expect(page.getByTestId('guest-day-hub')).toBeVisible();
    const first=await snapshot(page), complete=await readNativeReceipt(page);
    expect(complete).toEqual({version:1,state:'complete',generation:JSON.parse(first[S]!).generation});
    await page.getByTestId('today-visual-meal').click();
    const dialog=page.getByTestId('visual-meal-dialog');await dialog.getByRole('button',{name:language==='en'?'Shakshuka':'شكشوكة',exact:true}).click();
    await dialog.getByRole('button',{name:language==='en'?'Save meal':'احفظ الوجبة',exact:true}).click();
    await expect(dialog).toHaveCount(0);const initialSave=await snapshot(page);const added=JSON.parse(initialSave[J]!).find((row:{id:string})=>row.id!=='synthetic-legacy');expect(JSON.parse(initialSave[J]!)).toHaveLength(2);
    await page.locator(`[data-visual-moment-id="${added.id}"]`).click();
    await page.getByTestId('moment-detail-modal').getByRole('button',{name:language==='en'?'Edit':'تعديل',exact:true}).click();
    await dialog.getByRole('button',{name:language==='en'?'Lunch':'غداء',exact:true}).click();await dialog.getByRole('button',{name:language==='en'?'Save meal':'احفظ الوجبة',exact:true}).click();await expect(dialog).toHaveCount(0);
    await page.getByTestId('today-visual-check-in').click();const check=page.getByTestId('visual-check-in-dialog');
    await check.getByRole('button',{name:language==='en'?'As usual':'عادي',exact:true}).click();
    await check.getByRole('button',{name:language==='en'?'Save answers':'احفظ الإجابات',exact:true}).click();await expect(check).toHaveCount(0);
    const saved=await snapshot(page);expect(JSON.parse(saved[J]!)).toHaveLength(2);expect(JSON.parse(saved[J]!).find((row:{id:string})=>row.id===added.id)).toMatchObject({category:'lunch'});expect(JSON.parse(saved[C]!)).toHaveLength(1);
    await page.reload();await expect(page.getByTestId('guest-day-hub')).toBeVisible();expect((await snapshot(page))[J]).toBe(saved[J]);expect((await snapshot(page))[C]).toBe(saved[C]);
    const second=await context.newPage();await second.goto('/');await expect(second.getByTestId('guest-day-hub')).toBeVisible();
    expect((await snapshot(second))[J]).toBe(saved[J]);expect((await snapshot(second))[C]).toBe(saved[C]);expect((await snapshot(second))[S]).toBe(first[S]);expect(await readNativeReceipt(second)).toEqual(complete);
    await second.close();expect(requests).toEqual([]);
  });

  for(const kind of ['pending-unmarked','stale-pointer','malformed-pointer','missing-receipt','malformed-receipt','foreign-receipt','missing-pointer','no-pointer-changed-proof'] as const){
    test(`activation proof refuses ${kind} without rewriting journal (${language})`,async({page,context,baseURL})=>{
      const fault=['missing-receipt','malformed-receipt','foreign-receipt','missing-pointer'].includes(kind)?null:kind==='no-pointer-changed-proof'?'pointer-noop':'scope-noop';
      const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},fault);await page.goto('/');
      if(fault)await expectReason(page,kind==='no-pointer-changed-proof'?'activation-proof-unverified':'scope-publication-unverified');
      else await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      await page.evaluate(async ({kind,P,S,J})=>{
        sessionStorage.removeItem('legacy-migration-fault');
        if(kind==='pending-unmarked')localStorage.setItem(S,JSON.stringify({generation:crypto.randomUUID(),mode:'guest',accountId:null}));
        if(kind==='stale-pointer')localStorage.setItem(P,JSON.stringify({version:1,generation:'activation-v1:'+crypto.randomUUID()}));
        if(kind==='malformed-pointer')localStorage.setItem(P,'SECRET_MALFORMED_POINTER');
        if(kind==='missing-pointer')localStorage.removeItem(P);
        if(kind==='no-pointer-changed-proof')localStorage.setItem(J,JSON.stringify([{id:'different',title:'SYNTHETIC_EXTERNAL_REPLACEMENT',date:'2026-01-09',time:'08:15'}]));
        if(['missing-receipt','malformed-receipt','foreign-receipt'].includes(kind))await new Promise<void>((resolve,reject)=>{const open=indexedDB.open('rhythm-guest-activation-v1',1);open.onerror=()=>reject(new Error('synthetic open failed'));open.onsuccess=()=>{const db=open.result,tx=db.transaction('activation','readwrite'),store=tx.objectStore('activation');
          if(kind==='missing-receipt')store.delete('current');else store.put(kind==='malformed-receipt'?{version:1,state:'complete',generation:JSON.parse(localStorage.getItem(S)!).generation,extra:'SECRET'}:{version:1,state:'complete',generation:'activation-v1:'+crypto.randomUUID()},'current');
          tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(new Error('synthetic write failed'));};};});
      },{kind,P,S,J});
      const before=await snapshot(page);await page.reload();await expectReason(page,kind==='malformed-receipt'?'activation-receipt-unverified':'activation-proof-unverified');
      expect(await snapshot(page)).toEqual(before);expect(await writes(page)).toEqual([]);expect(requests).toEqual([]);
    });
  }
  test(`two tabs serialize native material activation into one generation (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal});const other=await context.newPage();
    await Promise.all([page.goto('/'),other.goto('/')]);
    await expect(page.getByTestId('guest-day-hub')).toBeVisible();await expect(other.getByTestId('guest-day-hub')).toBeVisible();
    const one=await snapshot(page),two=await snapshot(other);expect(one).toEqual(two);expect(one[J]).toBe(meal);expect(one[V1]).toBeNull();
    const receipt=await readNativeReceipt(page);expect(receipt).toEqual({version:1,state:'complete',generation:JSON.parse(one[S]!).generation});
    expect(await readNativeReceipt(other)).toEqual(receipt);await other.close();expect(requests).toEqual([]);
  });

  test(`cancellation after native pending transaction cannot publish guest access (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},'idb-pending-cancel');
    await page.goto('/');await expect(page.locator('#rhythm-fatal')).toBeVisible();
    await page.evaluate(()=>navigator.locks.request('rhythm-device-journal-v1',()=>undefined));
    const before=await snapshot(page);expect(before[J]).toBe(meal);expect(before[V1]).toBeNull();expect(before[S]).toBeNull();expect(before[P]).toBeNull();
    expect(await page.getByTestId('guest-day-hub').count()).toBe(0);
    await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));const receipt=await readNativeReceipt(page);expect(receipt).toMatchObject({state:'pending'});
    await page.reload();await expect(page.getByTestId('guest-day-hub')).toBeVisible();const after=await snapshot(page);
    expect(after[J]).toBe(meal);expect(JSON.parse(after[S]!).generation).toBe(receipt!.generation);expect(requests).toEqual([]);
  });
  for(const [label,seed] of [
    ['empty guest',guest],
    ['ordinary established guest',{...guest,[S]:JSON.stringify({generation:'existing-guest',mode:'guest',accountId:null}),[J]:meal,[MARK]:'done'}],
    ['prior baseline quarantine',{...guest,[V1]:meal,[BASE]:'SYNTHETIC_OLD_BASELINE'}],
  ] as const){
    test(`unscoped ${label} requires receipt absence; established guest remains usable without IDB (${language})`,async({page,context,baseURL})=>{
      const requests=await prepare(page,context,baseURL!,language,seed,'idb-denied');const before=await snapshot(page);await page.goto('/');
      if(label!=='ordinary established guest'){
        await expectReason(page,'activation-receipt-unverified');expect(await snapshot(page)).toEqual(before);expect(await writes(page)).toEqual([]);
        await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));await page.reload();
      }
      await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      const after=await snapshot(page);expect(after[P]).toBeNull();expect(JSON.parse(after[S]!).mode).toBe('guest');
      if(label==='ordinary established guest')expect(after[J]).toBe(meal);
      if(label==='prior baseline quarantine'){expect(after[V1]).toBe(meal);expect(after[J]).toBeNull();expect(await page.evaluate(()=>localStorage.getItem('nimmapp_unclaimed_journal_quarantine_v1'))).toContain('synthetic-legacy');}
      expect(requests).toEqual([]);
    });
  }

  test(`reserved guest generation rejects compound downgrade and pointer loss (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal},'scope-reserved-downgrade-pointer-loss');
    await page.goto('/');await expectReason(page,'scope-publication-unverified');
    const injected=await snapshot(page);expect(injected[P]).toBeNull();expect(JSON.parse(injected[S]!)).toMatchObject({mode:'guest',generation:expect.stringMatching(/^activation-v1:/)});
    expect(injected[J]).toContain('SYNTHETIC_EXTERNAL_REPLACEMENT');
    const generation=JSON.parse(injected[S]!).generation;
    const syntheticProfile=()=>page.evaluate(g=>localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(g)),generation);
    expect(await syntheticProfile()).toBeNull();
    await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));const receipt=await readNativeReceipt(page);expect(receipt).toMatchObject({state:'pending',generation:JSON.parse(injected[S]!).generation});
    for(let i=0;i<2;i++){await page.reload();await expectReason(page,'activation-proof-unverified');expect(await snapshot(page)).toEqual(injected);expect(await writes(page)).toEqual([]);expect(await readNativeReceipt(page)).toEqual(receipt);expect(await syntheticProfile()).toBeNull();}
    expect(requests).toEqual([]);
  });
  test(`material unscoped migration rejects a native stored undefined receipt (${language})`,async({page,context,baseURL})=>{
    const requests=await prepare(page,context,baseURL!,language,{...guest,[V1]:meal});
    await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
      const open=indexedDB.open('rhythm-guest-activation-v1',1);open.onupgradeneeded=()=>open.result.createObjectStore('activation');
      open.onerror=()=>reject(new Error('synthetic open failed'));open.onsuccess=()=>{const db=open.result,tx=db.transaction('activation','readwrite');tx.objectStore('activation').put(undefined,'current');
        tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(new Error('synthetic write failed'));};};
    }));
    const before=await snapshot(page);await page.goto('/');await expectReason(page,'activation-receipt-unverified');
    expect(await snapshot(page)).toEqual(before);expect(await writes(page)).toEqual([]);expect(requests).toEqual([]);
    expect(await page.evaluate(()=>new Promise(resolve=>{const open=indexedDB.open('rhythm-guest-activation-v1',1);open.onsuccess=()=>{const db=open.result,tx=db.transaction('activation','readonly'),key=tx.objectStore('activation').getKey('current');tx.oncomplete=()=>{db.close();resolve(key.result);};};}))).toBe('current');
  });

}
