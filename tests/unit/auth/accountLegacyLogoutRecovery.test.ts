import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeScope, restoreScopeSession, prepareLockedReauthentication, reauthenticateScope, scopedJournal, JOURNAL_SCOPE_KEY as S, MODE_KEY as M, SESSION_KEY as A, type Scope } from '../../../src/auth/journalScope';
const J='nimmapp_moments_v2', C='nimmapp_checkins_v2', B='nimmapp_cloud_sync_baseline_v2';
const owner='synthetic-a';
const session={user:{id:owner},access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800};
const account:Scope={generation:'synthetic-g1',mode:'account',accountId:owner};
const locked:Scope={...account,mode:'locked-account'};
describe('legacy shell removed both identity keys',()=>{
 let records:Map<string,string>,denied:string|null,writeFault:string|null,faultKind:'throw'|'noop'|'after'|'deny-read'|'wrong'|'mutate-journal'|'cancel',writes:string[],active:boolean;
 const fetchMock=vi.fn();
 const immutable=()=>[...records].filter(([key])=>![S,M,A].includes(key));
 const seed=(scope=account)=>{records.set(S,JSON.stringify(scope));records.delete(M);records.delete(A);};
 const state=()=>JSON.parse(records.get(S)!);
 beforeEach(()=>{
  records=new Map([[J,'[ {"id":"synthetic","title":"Private synthetic meal","date":"2026-01-09","time":""} ]'],[C,'[ ]'],[B,'{"moments":[],"checkIns":[]}'],['nimmapp_moments_v1','opaque legacy'],['rhythm_intro_profile_v2:account:synthetic-a','opaque profile']]);
  denied=null;writeFault=null;faultKind='throw';writes=[];active=true;fetchMock.mockReset();
  vi.stubGlobal('fetch',fetchMock);
  vi.stubGlobal('localStorage',{
   getItem:(key:string)=>{if(key===denied)throw Error('read denied');return records.get(key)??null},
   setItem:(key:string,value:string)=>{
    writes.push(key);
    if(key===writeFault&&faultKind==='throw')throw Error('write denied');
    if(key===writeFault&&faultKind==='noop')return;
    if(key===writeFault&&faultKind==='wrong'){records.set(key,key===S?JSON.stringify({...account,generation:'other'}):'wrong');return;}
    records.set(key,value);
    if(key===writeFault&&faultKind==='mutate-journal')records.set(J,'[]');
    if(key===writeFault&&faultKind==='cancel')active=false;
    if(key===writeFault&&faultKind==='after')throw Error('reported after write');
    if(key===writeFault&&faultKind==='deny-read')denied=key;
   },
   removeItem:(key:string)=>{writes.push(key);records.delete(key);}
  });
  vi.stubGlobal('navigator',{locks:{request:(_name:string,_opts:unknown,task:()=>unknown)=>Promise.resolve().then(task)}});
 });
 afterEach(()=>vi.unstubAllGlobals());
 it.each([account,locked])('locks recognized owner without recreating absent mode/session: $mode',async scope=>{
  seed(scope);const before=immutable();const result=await initializeScope();
  expect(result.mode).toBe('locked-account');expect(result.accountId).toBe(owner);
  expect(result.generation===scope.generation).toBe(scope.mode==='locked-account');
  expect(await initializeScope()).toEqual(result);expect(immutable()).toEqual(before);
  expect(writes).toEqual(scope.mode==='account'?[S]:[]);expect(records.has(M)).toBe(false);expect(records.has(A)).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();const task=vi.fn();await expect(scopedJournal(account,task)).rejects.toThrow();expect(task).not.toHaveBeenCalled();
 });
 it('handles both keys disappearing between initialization and serialized restoration',async()=>{
  seed(account);records.set(M,'account');records.set(A,JSON.stringify(session));expect(await initializeScope()).toEqual(account);
  records.delete(M);records.delete(A);const before=immutable();const result=await restoreScopeSession(account);
  expect(result.scope.mode).toBe('locked-account');expect(result.session).toBeNull();expect(immutable()).toEqual(before);expect(writes).toEqual([S]);expect(fetchMock).not.toHaveBeenCalled();
 });
 it.each([account,locked])('rejects every present conflicting legacy identity key: $mode',async scope=>{
  for(const [mode,raw] of [['',null],['guest',null],['choice',null],['invalid',null],[null,''],[null,'null'],[null,'{broken'],[null,'{}'],[null,JSON.stringify(session)],[null,JSON.stringify({...session,user:{id:'other'}})]]){
   seed(scope);if(mode!==null)records.set(M,mode);if(raw!==null)records.set(A,raw);
   const before=[...records];await expect(initializeScope()).rejects.toThrow();expect([...records]).toEqual(before);expect(writes).toEqual([]);expect(fetchMock).not.toHaveBeenCalled();
  }
 });
 it.each([M,A,J,C,B])('rejects unreadable key rather than equating it with absence: %s',async key=>{
  seed(account);denied=key;const before=[...records];await expect(initializeScope()).rejects.toThrow();expect([...records]).toEqual(before);expect(writes).toEqual([]);
 });
 it('rejects malformed or blocked scope and corrupt V2 without writes',async()=>{
  seed(account);records.set(J,'[null]');const corrupt=[...records];await expect(initializeScope()).rejects.toThrow();expect([...records]).toEqual(corrupt);
  records.set(J,'[]');
  for(const invalid of ['{broken',JSON.stringify({...account,mode:'blocked',accountId:null}),JSON.stringify({...account,accountId:null})]){
   records.set(S,invalid);const before=[...records];await expect(initializeScope()).rejects.toThrow();expect([...records]).toEqual(before);
  }
  expect(writes).toEqual([]);
 });
 it('only explicit matching owner can recreate mode then session then scope',async()=>{
  seed(locked);const before=[...records],data=immutable();const proof=await prepareLockedReauthentication(locked,()=>active);
  expect([...records]).toEqual(before);expect(writes).toEqual([]);
  await expect(reauthenticateScope(locked,{...session,user:{id:'other'}},()=>active,proof)).rejects.toThrow();expect([...records]).toEqual(before);
  const result=await reauthenticateScope(locked,session,()=>active,proof);
  expect(result).toMatchObject({mode:'account',accountId:owner});expect(result.generation).not.toBe(locked.generation);
  expect(writes).toEqual([M,A,S]);expect(state()).toEqual(result);expect(records.get(A)).toBe(JSON.stringify(session));expect(immutable()).toEqual(data);
 });
 it.each([S,M,A,J,C,B])('refuses stale preimage after fresh auth began: %s',async key=>{
  seed(locked);const proof=await prepareLockedReauthentication(locked,()=>active);
  records.set(key,key===S?JSON.stringify({...locked,generation:'other'}):key===M?'account':key===J||key===C?'[]':'changed');
  const before=[...records];await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();expect([...records]).toEqual(before);expect(writes).toEqual([]);
 });
 it('cancelled auth does not recreate either key',async()=>{
  seed(locked);const before=[...records];const proof=await prepareLockedReauthentication(locked,()=>active);active=false;
  await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();expect([...records]).toEqual(before);expect(writes).toEqual([]);
 });
 it.each([M,A])('failed intermediate write %s never promotes and stays recoverable',async key=>{
  for(const kind of ['throw','noop','after','deny-read'] as const){
   seed(locked);denied=null;writes=[];writeFault=null;const data=immutable();const proof=await prepareLockedReauthentication(locked,()=>active);
   writeFault=key;faultKind=kind;
   await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();
   expect(state()).toEqual(locked);expect(immutable()).toEqual(data);expect(writes).toEqual(key===M?[M]:[M,A]);
   denied=null;writeFault=null;expect(await initializeScope()).toEqual(locked);
   const retry=await prepareLockedReauthentication(locked,()=>active);
   expect((await reauthenticateScope(locked,session,()=>active,retry)).mode).toBe('account');expect(immutable()).toEqual(data);
  }
 });
 it.each(['throw','noop'] as const)('scope publish failure %s leaves locked and recoverable',async kind=>{
  seed(locked);const data=immutable();const proof=await prepareLockedReauthentication(locked,()=>active);
  writeFault=S;faultKind=kind;await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();
  expect(state()).toEqual(locked);expect(immutable()).toEqual(data);writeFault=null;expect(await initializeScope()).toEqual(locked);
 });
 it('exact scope commit-then-throw can be established by full synchronous readback',async()=>{
  seed(locked);const data=immutable();const proof=await prepareLockedReauthentication(locked,()=>active);
  writeFault=S;faultKind='after';const result=await reauthenticateScope(locked,session,()=>active,proof);
  expect(result.mode).toBe('account');expect(state()).toEqual(result);expect(immutable()).toEqual(data);expect(writes).toEqual([M,A,S]);
 });
 it.each(['deny-read','wrong'] as const)('uncertain or conflicting scope write %s never claims success or rolls back',async kind=>{
  seed(locked);const data=immutable();const proof=await prepareLockedReauthentication(locked,()=>active);
  writeFault=S;faultKind=kind;await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();expect(immutable()).toEqual(data);
  expect(writes).toEqual([M,A,S]);expect(fetchMock).not.toHaveBeenCalled();
 });
 it.each([null,'{broken',JSON.stringify(session)])('ordinary locked account uses strict publication without redundant mode write: %s',async prior=>{
  seed(locked);records.set(M,'account');if(prior!==null)records.set(A,prior);const data=immutable();
  const proof=await prepareLockedReauthentication(locked,()=>active);
  const result=await reauthenticateScope(locked,session,()=>active,proof);
  expect(result.mode).toBe('account');expect(writes).toEqual([A,S]);expect(immutable()).toEqual(data);
 });
 it('retry after mode commit-then-throw refuses concurrent journal mutation at credential write',async()=>{
  seed(locked);let proof=await prepareLockedReauthentication(locked,()=>active);
  writeFault=M;faultKind='after';await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();
  expect(state()).toEqual(locked);expect(records.get(M)).toBe('account');expect(records.has(A)).toBe(false);
  proof=await prepareLockedReauthentication(locked,()=>active);writes=[];writeFault=A;faultKind='mutate-journal';
  await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();
  expect(state()).toEqual(locked);expect(records.get(J)).toBe('[]');expect(writes).toEqual([A]);expect(fetchMock).not.toHaveBeenCalled();
 });
 it.each([null,'{broken',JSON.stringify(session)])('existing mode-account proof rejects altered raw journal during credential write: %s',async prior=>{
  seed(locked);records.set(M,'account');if(prior!==null)records.set(A,prior);
  const proof=await prepareLockedReauthentication(locked,()=>active);writeFault=A;faultKind='mutate-journal';
  await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();
  expect(state()).toEqual(locked);expect(records.get(J)).toBe('[]');expect(writes).toEqual([A]);
 });
 it('ordinary locked account liveness cancelled during credential write cannot promote',async()=>{
  seed(locked);records.set(M,'account');const proof=await prepareLockedReauthentication(locked,()=>active);writeFault=A;faultKind='cancel';
  await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();expect(state()).toEqual(locked);expect(writes).toEqual([A]);
 });
 it('ordinary locked account detects any post-scope changed immutable proof, no rollback or success',async()=>{
  seed(locked);records.set(M,'account');const proof=await prepareLockedReauthentication(locked,()=>active);writeFault=S;faultKind='mutate-journal';
  await expect(reauthenticateScope(locked,session,()=>active,proof)).rejects.toThrow();
  expect(writes).toEqual([A,S]);expect(records.get(J)).toBe('[]');expect(fetchMock).not.toHaveBeenCalled();
 });

});
