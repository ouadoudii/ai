import { expect, test, type BrowserContext, type Page } from './support/scopedTest';

const S = 'nimmapp_journal_scope_v1';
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
const keys = [S,M,A,J,C,V1,CV1,OLDJ,OLDC,BASE,OLD_BASE,MARK];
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
  await page.addInitScript(({target,destination,marker,baseline,scope,keys})=>{
    const f=()=>sessionStorage.getItem('legacy-migration-fault');
    const originalGet=Storage.prototype.getItem, originalSet=Storage.prototype.setItem, originalRemove=Storage.prototype.removeItem;
    let markerReads=0, scopePublished=false;
    const w=window as Window & { legacyWrites?:string[][]; legacySnapshot?:()=>Record<string,string|null> };
    w.legacyWrites=[];
    w.legacySnapshot=()=>Object.fromEntries(keys.map(key=>[key,originalGet.call(localStorage,key)]));
    Storage.prototype.getItem=function(key){
      if(this===localStorage&&key===scope&&scopePublished&&f()==='scope-read-denied')throw new Error('SECRET_SCOPE_READ');
      if(this===localStorage&&key===marker&&f()==='late-baseline-read-drift'&&++markerReads===3)
        originalSet.call(this,baseline,'SYNTHETIC_EXTERNAL_DRIFT');
      return originalGet.call(this,key);
    };
    Storage.prototype.setItem=function(key,value){
      if(this===localStorage){
        w.legacyWrites!.push(['set',key]);
        if(key===destination&&f()==='copy-noop'||key===marker&&f()==='marker-noop')return;
        if(key===scope&&JSON.parse(value).mode==='guest'){
          if(f()==='scope-noop')return;
          scopePublished=true;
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
  },{target:V1,destination:J,marker:MARK,baseline:BASE,scope:S,keys});
  return foreignRequests;
}
const snapshot=(page:Page)=>page.evaluate(keys=>(window as Window & {legacySnapshot?:()=>Record<string,string|null>}).legacySnapshot?.()??Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])),keys);
const writes=(page:Page)=>page.evaluate(()=>(window as Window & {legacyWrites?:string[][]}).legacyWrites);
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
    expect(JSON.parse(after[S]!).mode).toBe('guest');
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
      expect(JSON.parse(completed[S]!).mode).toBe('guest');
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
      if(scopePresent)expect(JSON.parse(pending[S]!).mode).toBe('guest');
      else expect(pending[S]).toBeNull();
      expect((await writes(page))?.filter(([,key])=>key===S)).toEqual([['set',S]]);
      expect(requests).toEqual([]);
      await page.evaluate(()=>sessionStorage.removeItem('legacy-migration-fault'));
      await page.reload();
      await expect(page.getByTestId('guest-day-hub')).toBeVisible();
      const completed=await snapshot(page);
      expect(completed[J]).toBe(meal);expect(completed[V1]).toBeNull();
      expect(JSON.parse(completed[S]!).mode).toBe('guest');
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

}
