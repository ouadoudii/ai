import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeScope, restoreScopeSession, prepareLockedReauthentication, reauthenticateScope, scopedJournal, JOURNAL_SCOPE_KEY as S, MODE_KEY as M, SESSION_KEY as A, type Scope } from '../../../src/auth/journalScope';
const J='nimmapp_moments_v2', C='nimmapp_checkins_v2', B='nimmapp_cloud_sync_baseline_v2';
const owner='synthetic-a';
const session={user:{id:owner},access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800};
const account:Scope={generation:'synthetic-g1',mode:'account',accountId:owner};
const locked:Scope={...account,mode:'locked-account'};
describe('owned account startup recovery',()=>{
  let records:Map<string,string>, denied:string|null;
  const snapshot=()=>[...records].filter(([key])=>key!==S);
  const fetchMock=vi.fn();
  const seed=(scope=account,raw:string|null=null)=>{
    records.set(S,JSON.stringify(scope)); records.set(M,'account');
    if(raw===null)records.delete(A);else records.set(A,raw);
  };
  beforeEach(()=>{
    records=new Map([[J,'[ {"id":"synthetic","title":"Private synthetic meal","date":"2026-01-09","time":""} ]'],[C,'[ ]'],[B,'{"moments":[],"checkIns":[]}'],['nimmapp_moments_v1','opaque legacy'],['rhythm_intro_profile_v2:account:synthetic-a','opaque profile']]);
    denied=null;fetchMock.mockReset();
    vi.stubGlobal('fetch',fetchMock);
    vi.stubGlobal('localStorage',{getItem:(key:string)=>{if(key===denied)throw Error('read denied');return records.get(key)??null},setItem:(key:string,value:string)=>records.set(key,value),removeItem:(key:string)=>records.delete(key)});
    vi.stubGlobal('navigator',{locks:{request:(_name:string,_opts:unknown,task:()=>unknown)=>Promise.resolve().then(task)}});
  });
  afterEach(()=>vi.unstubAllGlobals());
  it.each([null,'{broken','null','{"user":{}}',JSON.stringify({user:{id:owner}})])('locks known owner without touching raw data: %s',async raw=>{
    seed(account,raw);const before=snapshot();
    const result=await initializeScope();
    expect(result).toMatchObject({mode:'locked-account',accountId:owner});
    expect(result.generation).not.toBe(account.generation);
    expect(await initializeScope()).toEqual(result);
    expect(snapshot()).toEqual(before);expect(fetchMock).not.toHaveBeenCalled();
    const task=vi.fn();await expect(scopedJournal(account,task)).rejects.toThrow();expect(task).not.toHaveBeenCalled();
  });
  it('keeps already locked generation with malformed readable prior credential',async()=>{
    seed(locked,'{broken');const before=[...records];expect(await initializeScope()).toEqual(locked);expect([...records]).toEqual(before);
  });
  it.each(['account','locked-account'] as const)('rejects conflicts and read failures for %s',async mode=>{
    for(const fault of ['owner','mode','journal','session denial','baseline denial']){
      seed({...account,mode},fault==='owner'?JSON.stringify({...session,user:{id:'other'}}):'{broken');
      records.set(M,fault==='mode'?'guest':'account'); records.set(J,fault==='journal'?'[null]':'[]');
      denied=fault==='session denial'?A:fault==='baseline denial'?B:null;
      const before=[...records];await expect(initializeScope()).rejects.toThrow();expect([...records]).toEqual(before);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  });
  it('preserves working account startup',async()=>{
    seed(account,JSON.stringify(session));const before=[...records];expect(await initializeScope()).toEqual(account);expect([...records]).toEqual(before);
  });
  it.each([null,'{broken'])('locks credential lost immediately after initialization: %s',async raw=>{
    seed(account,JSON.stringify(session));expect(await initializeScope()).toEqual(account);
    seed(account,raw);const before=snapshot();const result=await restoreScopeSession(account);
    expect(result.scope.mode).toBe('locked-account');expect(result.session).toBeNull();expect(snapshot()).toEqual(before);expect(fetchMock).not.toHaveBeenCalled();
  });
  it('requires fresh matching owner and preserves every non-auth byte',async()=>{
    seed(locked,'{broken');const before=[...records];const proof=await prepareLockedReauthentication(locked,()=>true);
    await expect(reauthenticateScope(locked,{...session,user:{id:'other'}},()=>true,proof)).rejects.toThrow();expect([...records]).toEqual(before);
    const result=await reauthenticateScope(locked,session,()=>true,proof);
    expect(result.mode).toBe('account');expect(result.accountId).toBe(owner);expect(result.generation).not.toBe(locked.generation);
    expect([...records].filter(([key])=>key!==S&&key!==A)).toEqual(before.filter(([key])=>key!==S&&key!==A));
  });
  it.each([S,M,A,J,C,B])('rejects changed preimage after login began: %s',async key=>{
    seed(locked,'{broken');const proof=await prepareLockedReauthentication(locked,()=>true);
    records.set(key,key===S?JSON.stringify({...locked,generation:'other'}):key===M?'guest':key===J||key===C?'[]':'changed');
    if(key===C)records.set(C,'[]');
    const before=[...records];await expect(reauthenticateScope(locked,session,()=>true,proof)).rejects.toThrow();expect([...records]).toEqual(before);
  });
  it('rejects cancelled and newly denied reads',async()=>{
    seed(locked,'{broken');const before=[...records];await expect(prepareLockedReauthentication(locked,()=>false)).rejects.toThrow();
    const proof=await prepareLockedReauthentication(locked,()=>true);await expect(reauthenticateScope(locked,session,()=>false,proof)).rejects.toThrow();
    denied=J;await expect(reauthenticateScope(locked,session,()=>true,proof)).rejects.toThrow();expect([...records]).toEqual(before);
  });
});
