import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeScope, JournalStartupFailure, scopedJournal } from '../../../src/auth/journalScope';

import { installGuestActivationReceiptFixture } from './guestActivationReceiptFixture';
import { guestActivationPointer, guestActivationScope } from '../../../src/auth/guestActivationReceipt';

const P='nimmapp_guest_migration_activation_v1';
const S='nimmapp_journal_scope_v1', M='cary_access_mode_v1', A='cary_auth_session_v1';
const J='nimmapp_moments_v2', C='nimmapp_checkins_v2', V1='nimmapp_moments_v1', CV1='nimmapp_checkins_v1';
const OLDJ='food_journey_moments_v1', OLDC='getyourcoach_checkins_v1';
const B='nimmapp_cloud_sync_baseline_v2', OB='nimmapp_cloud_sync_baseline_v1', MARK='cary_storage_schema_v3';
const meal={id:'synthetic-meal',title:'Soup',date:'2026-01-09',time:'08:15',createdAt:1,category:'breakfast',tags:[]};
const check={id:'synthetic-check',date:meal.date,time:meal.time,createdAt:1,timeOfDay:'morning',food:{mealTitle:meal.title,category:meal.category}};
const raw=JSON.stringify([meal]), rawCheck=JSON.stringify([check]);
let records: Map<string,string>, operations: string[][];
let db: ReturnType<typeof installGuestActivationReceiptFixture>;
let getFault:(key:string)=>string|null|undefined;
let setFault:(key:string,value:string)=>boolean;
let removeFault:(key:string)=>boolean;
beforeEach(()=>{
  db=installGuestActivationReceiptFixture();
  records=new Map([[M,'guest']]);
  operations=[];
  getFault=()=>undefined;setFault=()=>false;removeFault=()=>false;
  vi.stubGlobal('localStorage',{
    getItem:(key:string)=>{const override=getFault(key);return override===undefined?records.get(key)??null:override;},
    setItem:(key:string,value:string)=>{operations.push(['set',key]);if(!setFault(key,value))records.set(key,value);},
    removeItem:(key:string)=>{operations.push(['remove',key]);if(!removeFault(key))records.delete(key);},
  });
  vi.stubGlobal('navigator',{locks:{request:(_name:string,_options:unknown,task:()=>unknown)=>Promise.resolve().then(task)}});
});
afterEach(()=>vi.unstubAllGlobals());
async function expectReason(reason:string) {
  const error=await initializeScope().catch(error=>error);
  expect(error).toBeInstanceOf(JournalStartupFailure);
  expect(error).toMatchObject({reason,message:''});
  expect(records.has(S)).toBe(false);
}
describe('unscoped guest migration preflight',()=>{
  it.each([V1,CV1,OLDJ,OLDC])('preserves every raw byte when %s is malformed',async source=>{
    records.set(J,raw);records.set(C,rawCheck);records.set(V1,raw);
    records.set(source,'[{"id":"invalid"}]');
    const before=[...records];
    await expectReason('legacy-source-invalid');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it.each([J,C])('preserves malformed target %s before touching old sources',async target=>{
    records.set(V1,raw);records.set(target,'[{"id":"invalid-target"}]');
    const before=[...records];await expectReason('legacy-target-invalid');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it.each([J,V1,OLDJ])('refuses conflicting same-ID row in %s without choosing one version',async source=>{
    records.set(V1,raw);
    const conflict={...meal,title:'different'};
    if(source===V1)records.set(V1,JSON.stringify([meal,conflict]));
    else records.set(source,JSON.stringify([conflict]));
    const before=[...records];await expectReason('legacy-id-conflict');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it.each([
    ['precision loss','"opaque":9007199254740993'],
    ['overflow','"opaque":1e400'],
    ['duplicate property','"opaque":{"a":1,"a":2}'],
    ['negative zero','"opaque":-0'],
  ])('does not reserialize an unverified raw source with %s',async (_label,field)=>{
    const source=raw.slice(0,-2)+','+field+'}]';
    records.set(V1,source);
    const before=[...records];await expectReason('legacy-source-invalid');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it('does not remove a precision-colliding source despite identical parsed same-ID values',async()=>{
    records.set(J,raw.slice(0,-2)+',"opaque":9007199254740992}]');
    records.set(V1,raw.slice(0,-2)+',"opaque":9007199254740993}]');
    expect(JSON.parse(records.get(J)!)).toEqual(JSON.parse(records.get(V1)!));
    const before=[...records];await expectReason('legacy-source-invalid');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it('does not overwrite a target with ambiguous raw nested properties',async()=>{
    records.set(J,raw.slice(0,-2)+',"opaque":{"a":1,"a":2}}]');
    records.set(V1,raw);
    const before=[...records];await expectReason('legacy-target-invalid');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it('accepts formatted JSON with exact generated strings, opaque objects and escapes',async()=>{
    const row={...meal,opaque:{text:'  whitespace " quote \\ line\n العربية',nested:[1,null,'  ']}};
    const formatted=JSON.stringify([row],null,2);
    records.set(V1,formatted);
    expect((await initializeScope()).mode).toBe('guest');
    expect(records.get(J)).toBe(JSON.stringify([row]));expect(records.has(V1)).toBe(false);
  });
  it('rechecks identity after reading expected journal keys and before a write',async()=>{
    records.set(V1,raw);
    let readMarker=0;
    getFault=key=>{if(key===MARK&&++readMarker===2)records.set(M,'choice');return undefined;};
    await expectReason('storage-changed');
    expect(records.get(V1)).toBe(raw);expect(records.has(J)).toBe(false);expect(operations).toEqual([]);
  });
  it('rechecks late baseline drift during final read before removing an already-copied source',async()=>{
    records.set(V1,raw);records.set(J,raw);records.set(MARK,'done');
    const trace:string[]=[];
    let markerReads=0;
    getFault=key=>{
      trace.push(key);
      if(key===MARK&&++markerReads===3)records.set(B,'external baseline');
      return undefined;
    };
    await expectReason('storage-changed');
    expect(records.get(V1)).toBe(raw);expect(records.get(J)).toBe(raw);
    expect(records.get(B)).toBe('external baseline');expect(operations).toEqual([]);
    const lastMarker=trace.lastIndexOf(MARK);
    expect(trace.slice(lastMarker+1)).toContain(B);
  });
  it('honors startup cancellation during preflight without writes',async()=>{
    records.set(V1,raw);
    let active=true;
    getFault=key=>{if(key===MARK)active=false;return undefined;};
    const original=[...records];
    await expect(initializeScope(()=>active)).rejects.toBeInstanceOf(Error);
    expect([...records]).toEqual(original);expect(operations).toEqual([]);
  });
  it('distinguishes denied read before mutation',async()=>{
    records.set(V1,raw);
    getFault=key=>{if(key===OLDC)throw new Error('SECRET');return undefined;};
    const before=[...records];await expectReason('storage-unreadable');
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it('detects changed provenance before copy',async()=>{
    records.set(V1,raw);
    let reads=0;
    getFault=key=>{if(key===V1&&++reads===1)records.set(OB,'external baseline');return undefined;};
    await expectReason('storage-changed');
    expect(records.get(V1)).toBe(raw);expect(records.has(J)).toBe(false);expect(operations).toEqual([]);
  });
});
describe('unscoped guest migration verified copy and removal',()=>{
  it('copies supported rows, links only after removal, and activates only once',async()=>{
    records.set(V1,raw);records.set(CV1,rawCheck);
    const scope=await initializeScope();
    expect(scope.mode).toBe('guest');expect(records.has(V1)).toBe(false);expect(records.has(CV1)).toBe(false);
    expect(JSON.parse(records.get(J)!)).toEqual([{...meal,tags:['source-checkin:'+check.id]}]);
    expect(records.get(C)).toBe(rawCheck);expect(records.get(MARK)).toBe('done');
    expect(operations).toEqual([['set',J],['remove',V1],['set',C],['remove',CV1],['set',J],['set',MARK],['set',P],['set',S]]);
    operations=[];expect(await initializeScope()).toEqual(scope);expect(operations).toEqual([]);
  });
  it('does not rewrite an exact already-copied destination before verified removal',async()=>{
    const formatted='[ '+JSON.stringify(meal)+' ]';
    records.set(J,formatted);records.set(V1,raw);records.set(MARK,'done');
    const scope=await initializeScope();
    expect(scope.mode).toBe('guest');expect(records.get(J)).toBe(formatted);expect(records.has(V1)).toBe(false);
    expect(operations).toEqual([['remove',V1],['set',P],['set',S]]);
  });
  it.each(['before-throw','no-op','after-throw'])('failed copy %s never deletes source; retry verifies copied target',async kind=>{
    records.set(V1,raw);
    setFault=(key,value)=>{
      if(key!==J)return false;
      if(kind==='no-op')return true;
      if(kind==='after-throw')records.set(key,value);
      throw new Error('SECRET_COPY');
    };
    await expectReason('legacy-copy-unverified');
    expect(records.get(V1)).toBe(raw);expect(operations).toEqual([['set',J]]);
    setFault=()=>false;operations=[];
    expect((await initializeScope()).mode).toBe('guest');expect(records.has(V1)).toBe(false);expect(records.get(J)).toBe(raw);
    if(kind==='after-throw')expect(operations).not.toContainEqual(['set',J]);
  });
  it.each(['before-throw','no-op'])('unverified source removal %s blocks and leaves both copies',async kind=>{
    records.set(V1,raw);
    removeFault=key=>{if(key!==V1)return false;if(kind==='no-op')return true;throw new Error('SECRET_REMOVE');};
    await expectReason('legacy-removal-unverified');
    expect(records.get(V1)).toBe(raw);expect(records.get(J)).toBe(raw);expect(records.has(MARK)).toBe(false);
    removeFault=()=>false;operations=[];
    expect((await initializeScope()).mode).toBe('guest');
    expect(operations).not.toContainEqual(['set',J]);expect(records.has(V1)).toBe(false);
  });
  it('accepts a source removal that committed then threw only after complete proof',async()=>{
    records.set(V1,raw);
    removeFault=key=>{if(key!==V1)return false;records.delete(key);throw new Error('SECRET_REMOVE');};
    expect((await initializeScope()).mode).toBe('guest');
    expect(records.has(V1)).toBe(false);expect(records.get(J)).toBe(raw);
    expect(operations.filter(([operation,key])=>operation==='remove'&&key===V1)).toHaveLength(1);
  });
  it.each([J,A,B,OB,M,CV1])('does not activate after committed removal if %s changed',async changed=>{
    records.set(V1,raw);
    removeFault=key=>{if(key!==V1)return false;records.delete(key);records.set(changed,'external drift');throw new Error('SECRET_REMOVE');};
    await expectReason('storage-changed');
    expect(records.get(changed)).toBe('external drift');
    expect(records.has(MARK)).toBe(false);expect(operations).toEqual([['set',J],['remove',V1]]);
  });
  it('blocks unverified final marker without publishing a scope; safe retry completes',async()=>{
    records.set(V1,raw);
    setFault=key=>key===MARK;
    await expectReason('legacy-finalization-unverified');
    expect(records.get(J)).toBe(raw);expect(records.has(V1)).toBe(false);expect(records.has(MARK)).toBe(false);
    setFault=()=>false;operations=[];
    expect((await initializeScope()).mode).toBe('guest');
    expect(operations).toEqual([['set',MARK],['set',P],['set',S]]);
  });
  // The final scope publication remains the existing atomic single-key
  // operation. A failed write must never remove or corrupt verified journal
  // bytes. A later normal startup can use a valid exact scope or retry safely.
  it.each(['scope-noop','scope-committed-throw','scope-read-denied'])('preserves verified migration across %s and normal retry',async kind=>{
    records.set(V1,raw);
    let published=false;
    setFault=(key,value)=>{
      if(key!==S)return false;
      if(kind==='scope-noop')return true;
      published=true;
      if(kind==='scope-committed-throw'){records.set(key,value);throw new Error('SECRET_SCOPE_WRITE');}
      return false;
    };
    if(kind==='scope-read-denied')getFault=key=>{if(published&&key===S)throw new Error('SECRET_SCOPE_READ');return undefined;};
    const error=await initializeScope().catch(error=>error);
    expect(error).toBeInstanceOf(JournalStartupFailure);
    expect(error).toMatchObject({reason:'scope-publication-unverified',message:''});
    expect(records.get(J)).toBe(raw);expect(records.has(V1)).toBe(false);
    expect(records.get(M)).toBe('guest');expect(records.has(A)).toBe(false);expect(records.has(B)).toBe(false);expect(records.has(OB)).toBe(false);
    if(kind==='scope-noop')expect(records.has(S)).toBe(false);
    else expect(JSON.parse(records.get(S)!).mode).toBe('guest-activation-v1');
    expect(db.record).toMatchObject({state:'pending'});
    expect(records.get(P)).toBe(guestActivationPointer((db.record as {generation:string}).generation));
    expect(operations.filter(([,key])=>key===S)).toEqual([['set',S]]);
    setFault=()=>false;getFault=()=>undefined;operations=[];
    expect((await initializeScope()).mode).toBe('guest');
    expect(records.get(J)).toBe(raw);expect(records.has(V1)).toBe(false);
    expect(operations).toEqual(kind==='scope-noop'?[['set',S]]:[]);
    expect(db.record).toEqual({version:1,state:'complete',generation:JSON.parse(records.get(S)!).generation});
  });
});


describe('durable guest activation proof',()=>{
  it.each([J,B,OB])('blocks compound publication mutation of %s now and on restart',async changed=>{
    records.set(V1,raw);
    setFault=(key,value)=>{
      if(key!==S)return false;
      records.set(key,value);records.set(changed,changed===J?JSON.stringify([{...meal,title:'external replacement'}]):'external baseline');
      throw new Error('SECRET_PUBLICATION');
    };
    await expect(initializeScope()).rejects.toMatchObject({reason:'scope-publication-unverified'});
    expect(records.get(S)).toBe(guestActivationScope((db.record as {generation:string}).generation));
    expect(db.record).toMatchObject({state:'pending'});expect(records.has(P)).toBe(true);
    const after=[...records], receipt=structuredClone(db.record);operations=[];setFault=()=>false;
    for(let i=0;i<2;i++){await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});expect([...records]).toEqual(after);expect(operations).toEqual([]);expect(db.record).toEqual(receipt);}
  });
  it.each(['pointer-noop','pointer-committed-throw','pointer-readback-denied'])('keeps pending proof across %s and exact retry',async kind=>{
    records.set(V1,raw);let attempted=false;
    setFault=(key,value)=>{if(key!==P)return false;attempted=true;if(kind==='pointer-noop')return true;if(kind==='pointer-committed-throw'){records.set(key,value);throw new Error('SECRET_POINTER');}return false;};
    if(kind==='pointer-readback-denied')getFault=key=>{if(attempted&&key===P)throw new Error('SECRET_POINTER');return undefined;};
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});
    expect(records.get(J)).toBe(raw);expect(records.has(S)).toBe(false);expect(db.record).toMatchObject({state:'pending'});
    setFault=()=>false;getFault=()=>undefined;operations=[];const scope=await initializeScope();
    expect(scope.mode).toBe('guest');expect(records.get(S)).toBe(guestActivationScope(scope.generation));
    expect(operations).toEqual(kind==='pointer-noop'?[['set',P],['set',S]]:[['set',S]]);
    expect(db.record).toEqual({version:1,state:'complete',generation:scope.generation});
  });
  it('does not publish when pending IDB commit readback is denied, and exact retry uses the same generation',async()=>{
    records.set(V1,raw);db.denyReadback='pending';
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-receipt-unverified'});
    expect(records.get(J)).toBe(raw);expect(records.has(S)).toBe(false);expect(records.has(P)).toBe(false);
    const generation=(db.record as {generation:string}).generation;operations=[];db.denyReadback=null;
    expect(await initializeScope()).toEqual({generation,mode:'guest',accountId:null});
    expect(operations).toEqual([['set',P],['set',S]]);
  });
  it('prevents a mount on unverified completion, allows only native complete proof on reload',async()=>{
    records.set(V1,raw);db.denyReadback='complete';
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-receipt-unverified'});
    const generation=(db.record as {generation:string}).generation;
    expect(db.record).toEqual({version:1,state:'complete',generation});
    const callback=vi.fn();await expect(scopedJournal({generation,mode:'guest',accountId:null},callback)).rejects.toThrow();expect(callback).not.toHaveBeenCalled();
    operations=[];db.denyReadback=null;expect(await initializeScope()).toEqual({generation,mode:'guest',accountId:null});expect(operations).toEqual([]);
  });
  it('blocks stale, missing or foreign durable proof without writing',async()=>{
    records.set(V1,raw);setFault=key=>key===S;
    await expect(initializeScope()).rejects.toMatchObject({reason:'scope-publication-unverified'});
    const saved=structuredClone(db.record);const generation=(saved as {generation:string}).generation;
    setFault=()=>false;records.set(S,JSON.stringify({generation,mode:'guest',accountId:null}));operations=[];
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});expect(operations).toEqual([]);
    records.set(S,guestActivationScope(generation));records.delete(P);
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});expect(operations).toEqual([]);
    records.set(P,guestActivationPointer(generation));db.record=undefined;
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});expect(operations).toEqual([]);
  });
  it('does not rely on the pending digest after admission and rejects a mutated marker',async()=>{
    records.set(V1,raw);const scope=await initializeScope();const newRaw=JSON.stringify([{...meal,title:'legitimate edit'}]);records.set(J,newRaw);
    operations=[];expect(await initializeScope()).toEqual(scope);expect(records.get(J)).toBe(newRaw);expect(operations).toEqual([]);
    records.set(P,'malformed');const callback=vi.fn();await expect(scopedJournal(scope,callback)).rejects.toThrow();expect(callback).not.toHaveBeenCalled();
  });
  it('rejects same-generation downgrade of a mounted physical marker repeatedly',async()=>{
    records.set(V1,raw);const scope=await initializeScope();records.set(S,JSON.stringify(scope));
    const callback=vi.fn();for(let attempt=0;attempt<2;attempt++)await expect(scopedJournal(scope,callback)).rejects.toThrow();
    expect(callback).not.toHaveBeenCalled();
  });
  it('fails closed without IDB for both material and apparently empty unscoped guest; established guest remains independent',async()=>{
    records.set(V1,raw);db.denied=true;const original=[...records];
    await expect(initializeScope()).rejects.toMatchObject({reason:'activation-receipt-unverified'});expect([...records]).toEqual(original);expect(operations).toEqual([]);
    records.delete(V1);const empty=[...records];await expect(initializeScope()).rejects.toMatchObject({reason:'activation-receipt-unverified'});expect([...records]).toEqual(empty);expect(operations).toEqual([]);
    db.denied=false;expect((await initializeScope()).mode).toBe('guest');expect(records.has(P)).toBe(false);
    db.denied=true;records.set(J,raw);operations=[];expect((await initializeScope()).mode).toBe('guest');expect(operations).toEqual([]);
  });
  it('keeps established account/choice independent of unavailable IDB; prior-baseline quarantine requires verified receipt absence',async()=>{
    db.denied=true;records.set(M,'account');records.set(A,JSON.stringify({user:{id:'qa'},access_token:'synthetic',refresh_token:'synthetic'}));
    const owned={generation:'known-account',mode:'account',accountId:'qa'};records.set(S,JSON.stringify(owned));records.set(J,raw);
    const before=[...records];expect(await initializeScope()).toEqual(owned);expect([...records]).toEqual(before);expect(operations).toEqual([]);
    records=new Map();operations=[];expect((await initializeScope()).mode).toBe('choice');expect(records.has(P)).toBe(false);
    records=new Map([[M,'guest'],[V1,raw],[B,'prior baseline']]);operations=[];const preQuarantine=[...records];await expect(initializeScope()).rejects.toMatchObject({reason:'activation-receipt-unverified'});expect([...records]).toEqual(preQuarantine);expect(operations).toEqual([]);db.denied=false;expect((await initializeScope()).mode).toBe('guest');
    expect(records.get(V1)).toBe(raw);expect(records.has(P)).toBe(false);
    expect(JSON.parse(records.get('nimmapp_unclaimed_journal_quarantine_v1')!)).toContainEqual({key:V1,raw});
  });

  it.each(['guest','account','choice'])('rejects an ordinary %s reserved generation with no pointer or IDB access',async mode=>{
    db.denied=true;records.set(S,JSON.stringify({generation:'activation-v1:not-a-valid-uuid',mode,accountId:mode==='account'?'qa':null}));
    if(mode==='choice')records.delete(M);else records.set(M,mode);
    if(mode==='account')records.set(A,JSON.stringify({user:{id:'qa'},access_token:'synthetic',refresh_token:'synthetic'}));
    const before=[...records];await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});
    expect([...records]).toEqual(before);expect(operations).toEqual([]);
  });
  it('keeps pending proof blocked when scope publication substitutes ordinary same-generation guest and drops the pointer',async()=>{
    records.set(V1,raw);setFault=(key,value)=>{
      if(key!==S)return false;const physical=JSON.parse(value);records.set(S,JSON.stringify({...physical,mode:'guest'}));records.delete(P);records.set(J,JSON.stringify([{...meal,title:'external replacement'}]));return true;
    };
    await expect(initializeScope()).rejects.toMatchObject({reason:'scope-publication-unverified'});
    expect(db.record).toMatchObject({state:'pending',generation:JSON.parse(records.get(S)!).generation});expect(records.has(P)).toBe(false);
    const before=[...records], receipt=structuredClone(db.record);operations=[];setFault=()=>false;db.denied=true;
    for(let i=0;i<2;i++){await expect(initializeScope()).rejects.toMatchObject({reason:'activation-proof-unverified'});expect([...records]).toEqual(before);expect(operations).toEqual([]);expect(db.record).toEqual(receipt);}
  });

  it('accepts a previously ordinary bare UUID guest without IDB',async()=>{
    db.denied=true;const scope={generation:crypto.randomUUID(),mode:'guest',accountId:null};records.set(S,JSON.stringify(scope));records.set(J,raw);records.set(MARK,'done');
    expect(await initializeScope()).toEqual(scope);expect(operations).toEqual([]);
  });

});
