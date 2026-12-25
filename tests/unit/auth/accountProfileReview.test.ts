import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest';
import { installPersonalScopeFixture,testGuestScope } from '../../support/personal-scope-fixture';
import { personalContextKey } from '../../../src/auth/personalContext';
import type { Scope } from '../../../src/auth/journalScope';
import { accountProfilePlanForDisplay, patchAccountProfileReview, profileReviewPatch, readAccountProfileReview } from '../../../src/utils/introProfile';
const A:Scope={mode:'account',generation:'synthetic-a',accountId:'alpha'};
const B:Scope={mode:'account',generation:'synthetic-b',accountId:'beta'};
const key=personalContextKey('intro',A), otherKey=personalContextKey('intro',B);
const original={
  summary:'Confirmed about A',priorities:['First'],preferences:['Second'],rawIntro:'SECRET transcript A',confirmedAt:123,
  firstPlan:{title:'Your first step',rationale:'Saved reason',focusAreas:['Focus'],firstStep:'Saved action',phase:'midday',unknownNested:{flag:1}},
  unknownTop:{nested:['do not discard',3]},extraNull:null,
} as const;
const raw=JSON.stringify(original,null,2);
let values:Map<string,string>;
beforeEach(()=>{
  values=installPersonalScopeFixture(new Map(),A);
  values.set(key,raw);values.set(otherKey,'FOREIGN');values.set('rhythm_intro_profile_v1','LEGACY');
  vi.stubGlobal('fetch',vi.fn());
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()});
const changed={summary:'Updated',priorities:['One','Two'],preferences:[]};
describe('verified personal profile review CAS',()=>{
  it('projects only actual fields without reading foreign or legacy keys; missing/invalid remain distinguishable',async()=>{
    const read=vi.spyOn(localStorage,'getItem');
    const review=await readAccountProfileReview(A);
    expect(review?.raw).toBe(raw);
    expect(review?.fields).toEqual({summary:original.summary,priorities:['First'],preferences:['Second']});
    expect(review?.plan).not.toHaveProperty('unknownNested');
    expect(read.mock.calls.map(x=>x[0])).not.toContain(otherKey);
    expect(read.mock.calls.map(x=>x[0])).not.toContain('rhythm_intro_profile_v1');
    values.delete(key);expect(await readAccountProfileReview(A)).toBeNull();
    values.set(key,'{"summary":"broken"}');await expect(readAccountProfileReview(A)).rejects.toThrow();
    expect(values.get(key)).toBe('{"summary":"broken"}');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('patches only the three fields with an exact owned-preimage and readback, retaining all other content',async()=>{
    const result=await patchAccountProfileReview(A,raw,changed);
    expect(result.kind).toBe('saved');
    expect(JSON.parse(values.get(key)!)).toEqual({...original,...changed});
    expect(values.get(otherKey)).toBe('FOREIGN');expect(values.get('rhythm_intro_profile_v1')).toBe('LEGACY');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('does not rewrite byte-exact no-op or cancel; never trims an untouched valid old long value',async()=>{
    const review=(await readAccountProfileReview(A))!;
    const set=vi.spyOn(localStorage,'setItem');
    expect((await patchAccountProfileReview(A,raw,review.fields)).kind).toBe('no-changes');
    expect((await patchAccountProfileReview(A,raw,changed,()=>false)).kind).toBe('conflict');
    expect(set).not.toHaveBeenCalled();expect(values.get(key)).toBe(raw);
    const long={...review.fields,priorities:['x'.repeat(500)]};
    expect(profileReviewPatch(long,{...long,summary:'changed'})).toEqual({summary:'changed'});
    expect(profileReviewPatch(long,{...long,priorities:['y'.repeat(500)]})).toBeNull();
  });
  it('rejects invalid bounded changed fields and stale preimage, preserving raw exactly',async()=>{
    for(const bad of [{...changed,summary:'a'.repeat(421)},{...changed,priorities:['']},{...changed,preferences:['a','b','c','d','e','f']}]){
      expect((await patchAccountProfileReview(A,raw,bad)).kind).toBe('invalid');
      expect(values.get(key)).toBe(raw);
    }
    const concurrent=JSON.stringify({...original,summary:'newer edit'});
    values.set(key,concurrent);
    expect((await patchAccountProfileReview(A,raw,changed)).kind).toBe('conflict');
    expect(values.get(key)).toBe(concurrent);
  });
  it('known failed/no-op and commit-then-throw writes are classified by readback, not errors',async()=>{
    const set=vi.spyOn(localStorage,'setItem');
    set.mockImplementation(()=>{throw new Error('denied')});
    expect((await patchAccountProfileReview(A,raw,changed)).kind).toBe('unchanged');
    expect(values.get(key)).toBe(raw);
    set.mockImplementation(()=>{});
    expect((await patchAccountProfileReview(A,raw,changed)).kind).toBe('unchanged');
    set.mockImplementation((k,v)=>{values.set(k,v);throw new Error('after write')});
    expect((await patchAccountProfileReview(A,raw,changed)).kind).toBe('saved');
    expect(JSON.parse(values.get(key)!)).toEqual({...original,...changed});
  });
  it('after attempting a save, unreadable or nonmatching readback is unknown and never repaired',async()=>{
    let attempted=false;
    const get=vi.spyOn(localStorage,'getItem').mockImplementation(k=>{if(k===key&&attempted)throw new Error('blocked readback');return values.get(k)??null;});
    const set=vi.spyOn(localStorage,'setItem').mockImplementation((k,v)=>{values.set(k,v);attempted=true});
    expect((await patchAccountProfileReview(A,raw,changed)).kind).toBe('unknown');
    expect(set).toHaveBeenCalledTimes(1);expect(JSON.parse(values.get(key)!)).toEqual({...original,...changed});
    get.mockRestore();values.set(key,raw);set.mockImplementation(k=>{values.set(k,'unexpected')});
    expect((await patchAccountProfileReview(A,raw,changed)).kind).toBe('unknown');
    expect(values.get(key)).toBe('unexpected');
  });
  it('queued writes cancel or reject after real owner-generation change, guest and invalid credentials cannot read or write',async()=>{
    let release!:()=>void;
    vi.stubGlobal('navigator',{locks:{request:async(_name:unknown,_opts:unknown,task:()=>unknown)=>{await new Promise<void>(resolve=>{release=resolve});return task()}}});
    let active=true;
    const queued=patchAccountProfileReview(A,raw,changed,()=>active);
    active=false;release();expect((await queued).kind).toBe('conflict');expect(values.get(key)).toBe(raw);
    const stale=patchAccountProfileReview(A,raw,changed);
    values.set('nimmapp_journal_scope_v1',JSON.stringify({...A,generation:'new-same-owner'}));
    release();expect((await stale).kind).toBe('conflict');expect(values.get(key)).toBe(raw);
    installPersonalScopeFixture(values,testGuestScope);
    await expect(readAccountProfileReview(testGuestScope)).rejects.toThrow();
    expect((await patchAccountProfileReview(testGuestScope,raw,changed)).kind).toBe('conflict');
    installPersonalScopeFixture(values,A);values.delete('cary_auth_session_v1');
    await expect(readAccountProfileReview(A)).rejects.toThrow();
    expect(values.get(key)).toBe(raw);
  });
  it('translates known built-in plan labels, never invents text for an unavailable Arabic plan',()=>{
    const plan={title:'Your first step',rationale:'Foreign raw rationale',focusAreas:['خبز','Foreign'],firstStep:'Foreign saved step',phase:'midday'} as const;
    const stored={...plan,focusAreas:[...plan.focusAreas]};
    expect(accountProfilePlanForDisplay(stored,'ar')).toEqual({plan:{title:'خطوتك الأولى',rationale:'',focusAreas:['خبز'],firstStep:'',phase:'midday'},omitted:true});
    expect(accountProfilePlanForDisplay(stored,'en')).toEqual({plan:stored,omitted:false});
  });
});
