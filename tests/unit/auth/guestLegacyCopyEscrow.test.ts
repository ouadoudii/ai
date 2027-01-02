import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {initializeScope,scopedJournal} from '../../../src/auth/journalScope';
import {beginGuestLegacyEscrow,completeGuestLegacyEscrow,guestActivationDigest,guestActivationPointer,guestLegacyEscrowScope,prepareGuestLegacyEscrowActivation,readGuestActivationReceipt,GuestActivationReceiptFailure} from '../../../src/auth/guestActivationReceipt';
import {legacyEscrowDigestInput,type GuestLegacyEscrow,type LegacyCopyPreimage,type PendingGuestLegacyEscrow} from '../../../src/auth/guestLegacyCopyEscrow';
import {prepareEscrowGuestStorage,readGuestMigrationPreimage} from '../../../src/storageMigration';
import {startupRecoveryCopy} from '../../../src/utils/startupRecoveryUi';
import {installGuestActivationReceiptFixture} from './guestActivationReceiptFixture';
const M='cary_access_mode_v1', A='cary_auth_session_v1', S='nimmapp_journal_scope_v1', P='nimmapp_guest_migration_activation_v1';
const J='nimmapp_moments_v2', C='nimmapp_checkins_v2', V1='nimmapp_moments_v1', CV1='nimmapp_checkins_v1', B='nimmapp_cloud_sync_baseline_v2', MARK='cary_storage_schema_v3';
const generation='activation-v1:e0f0b070-4bd0-4fa2-a73e-96f2ad58bc60';
const row={id:'synthetic-escrow-photo',title:'Synthetic photo',date:'2026-01-09',time:'08:15',createdAt:1,category:'breakfast',imageUrl:'data:image/jpeg;base64,synthetic',tags:[],opaque:{exact:'  Arabic العربية "'}};
const prior={...row,id:'synthetic-prior',imageUrl:''};
const source=JSON.stringify([row],null,2), target=JSON.stringify([prior]), merged=JSON.stringify([prior,row]);
const check=JSON.stringify([{id:'synthetic-escrow-check',date:row.date,time:'09:00',timeOfDay:'morning',sleep:{durationHours:7},wellbeing:{}}]);
const initial:LegacyCopyPreimage=[target,null,source,check,null,null,null];
const nativeQuota=()=>new DOMException('SECRET_SYNTHETIC_QUOTA','QuotaExceededError');
let db:ReturnType<typeof installGuestActivationReceiptFixture>,records:Map<string,string>,operations:string[][];
let setFault:(key:string,value:string)=>boolean,removeFault:(key:string)=>boolean;
beforeEach(()=>{
  db=installGuestActivationReceiptFixture();records=new Map([[M,'guest'],[V1,source],[J,target],[CV1,check]]);operations=[];
  // Synthetic only: first target copy exceeds capacity while its source
  // remains. Once reclaimed, target writes can fit unless another fault.
  setFault=key=>{if(key===J&&records.has(V1))throw nativeQuota();return false;};removeFault=()=>false;
  vi.stubGlobal('localStorage',{getItem:(key:string)=>records.get(key)??null,setItem:(key:string,value:string)=>{operations.push(['set',key]);if(!setFault(key,value))records.set(key,value)},removeItem:(key:string)=>{operations.push(['remove',key]);if(!removeFault(key))records.delete(key)}});
  vi.stubGlobal('navigator',{locks:{request:(_name:string,_options:unknown,task:()=>unknown)=>Promise.resolve().then(task)}});
});
afterEach(()=>vi.unstubAllGlobals());
const saved=()=>db.record as GuestLegacyEscrow|PendingGuestLegacyEscrow;
const expectedRaw=()=>JSON.stringify([J,C,V1,CV1,S,P,M,A,B,MARK].map(key=>records.get(key)??null));
const holds=async(reason?:string)=>{const err=await initializeScope().catch(error=>error);expect(err).toBeInstanceOf(Error);if(reason)expect(err).toMatchObject({reason,message:''});for(const language of ['ar','en'] as const)expect(JSON.stringify(startupRecoveryCopy(language,err))).not.toContain('SECRET_SYNTHETIC');};
const escrowFor=async(preimage=initial):Promise<GuestLegacyEscrow>=>({version:1,state:'escrow',generation,sourceIndex:2,preimage,digest:await guestActivationDigest(legacyEscrowDigestInput(generation,2,preimage))});
describe('one-source native-quota escrow',()=>{
  it('only reclaims after independently verified escrow and blocking scope, then completes without raw/digest',async()=>{
    removeFault=key=>{if(key===V1){expect(saved()).toMatchObject({state:'escrow',preimage:initial,sourceIndex:2});expect(records.get(P)).toBe(guestActivationPointer(saved().generation));expect(records.get(S)).toBe(guestLegacyEscrowScope(saved().generation,saved().digest));expect(records.get(V1)).toBe(source);}return false;};
    const scope=await initializeScope();expect(scope.mode).toBe('guest');expect(records.get(J)).toBe(merged);expect(records.get(C)).toBe(check);expect(records.has(V1)).toBe(false);expect(records.has(CV1)).toBe(false);expect(records.get(MARK)).toBe('done');
    expect(db.record).toEqual({version:1,state:'complete',generation:scope.generation});
    expect(operations).toEqual([['set',J],['set',P],['set',S],['remove',V1],['set',J],['set',C],['remove',CV1],['set',MARK],['set',S]]);
    const callback=vi.fn();await scopedJournal(scope,callback);expect(callback).toHaveBeenCalledOnce();operations=[];expect(await initializeScope()).toEqual(scope);expect(operations).toEqual([]);
  });
  it('does not enter escrow for a genuine quota exception committed then thrown',async()=>{
    setFault=(key,value)=>{if(key===J){records.set(key,value);throw nativeQuota();}return false;};
    await holds('legacy-copy-unverified');expect(records.get(V1)).toBe(source);expect(records.get(J)).toBe(merged);expect(db.record).toBeUndefined();expect(records.has(P)).toBe(false);expect(records.has(S)).toBe(false);expect(operations).toEqual([['set',J]]);
    setFault=()=>false;operations=[];expect((await initializeScope()).mode).toBe('guest');expect(operations).not.toContainEqual(['set',J]);
  });
  it.each(['abort','noop','readback'] as const)('no source removal on escrow %s; exact retry',async kind=>{
    if(kind==='abort')db.abortWrite='escrow';if(kind==='noop')db.noopWrite='escrow';if(kind==='readback')db.denyReadback='escrow';
    await holds('activation-receipt-unverified');expect(records.get(V1)).toBe(source);expect(records.get(J)).toBe(target);expect(records.has(P)).toBe(false);expect(records.has(S)).toBe(false);expect(operations).toEqual([['set',J]]);
    db.abortWrite=db.noopWrite=db.denyReadback=null;operations=[];expect((await initializeScope()).mode).toBe('guest');expect(records.get(J)).toBe(merged);
  });
  it.each([P,S])('pointer/marker no room %s keeps original bytes and resumes only exact original',async failed=>{
    setFault=key=>{if(key===failed||key===J&&records.has(V1))throw nativeQuota();return false;};
    await holds('legacy-copy-recovery-unverified');expect(records.get(V1)).toBe(source);expect(records.get(J)).toBe(target);expect(saved()).toMatchObject({state:'escrow',preimage:initial});expect(operations).not.toContainEqual(['remove',V1]);
    setFault=()=>false;operations=[];expect((await initializeScope()).mode).toBe('guest');expect(records.get(J)).toBe(merged);
  });
  it.each([J,C])('second quota on %s holds raw escrow and exact restart, no further reclaim',async failed=>{
    setFault=key=>{if(key===failed||key===J&&records.has(V1))throw nativeQuota();return false;};
    await holds('legacy-copy-recovery-unverified');expect(records.has(V1)).toBe(false);expect(records.get(CV1)).toBe(check);expect(saved()).toMatchObject({state:'escrow',preimage:initial});expect(operations.filter(([kind])=>kind==='remove')).toEqual([['remove',V1]]);
    const protectedGeneration=saved().generation;setFault=()=>false;operations=[];expect((await initializeScope()).generation).toBe(protectedGeneration);expect(records.get(J)).toBe(merged);expect(records.get(C)).toBe(check);expect(operations).not.toContainEqual(['remove',V1]);
  });
  it('escrow committed target throw blocks first and exact prefix resumes',async()=>{
    setFault=(key,value)=>{if(key===J){if(records.has(V1))throw nativeQuota();records.set(J,value);throw new Error('SECRET_SYNTHETIC_COPY');}return false;};
    await holds('legacy-copy-recovery-unverified');expect(records.get(J)).toBe(merged);expect(saved()).toMatchObject({state:'escrow',preimage:initial});
    setFault=()=>false;operations=[];expect((await initializeScope()).mode).toBe('guest');expect(operations).not.toContainEqual(['set',J]);
  });
  it.each([S,P,'both','baseline','session','target'])('orphan or changed protected phase %s never rewrites data',async fault=>{
    setFault=key=>{if(key===J)throw nativeQuota();return false;};
    await holds('legacy-copy-recovery-unverified');const receipt=structuredClone(db.record);expect(records.has(V1)).toBe(false);
    if(fault===S||fault===P)records.delete(fault);else if(fault==='both'||fault==='baseline'){records.delete(S);records.delete(P);if(fault==='baseline')records.set(B,'synthetic prior baseline');}
    else if(fault==='session')records.set(A,'synthetic foreign session');else records.set(J,'[]');
    setFault=()=>false;operations=[];const before=expectedRaw();await holds();expect(expectedRaw()).toBe(before);expect(operations).toEqual([]);expect(db.record).toEqual(receipt);expect(records.has('nimmapp_unclaimed_journal_quarantine_v1')).toBe(false);
  });
  it('apparently empty orphan escrow never activates, including with injected prior baseline',async()=>{
    const receipt=await escrowFor();db.record=receipt;records=new Map([[M,'guest']]);operations=[];await holds();expect(operations).toEqual([]);expect(db.record).toEqual(receipt);
    records.set(B,'synthetic baseline');operations=[];await holds();expect(operations).toEqual([]);expect(db.record).toEqual(receipt);expect(records.has('nimmapp_unclaimed_journal_quarantine_v1')).toBe(false);
  });
  it('does not clear raw escrow when final CAS verify fails on request success',async()=>{
    const escrow=await escrowFor();await beginGuestLegacyEscrow(escrow,()=>{});await prepareGuestLegacyEscrowActivation(escrow,'b'.repeat(64),()=>{});
    const pending:PendingGuestLegacyEscrow={...escrow,state:'escrow-pending',activationDigest:'b'.repeat(64)};
    let calls=0;await expect(completeGuestLegacyEscrow(pending,()=>{if(++calls===2)throw new Error('SECRET_SYNTHETIC_CHANGED');})).rejects.toThrow('SECRET_SYNTHETIC_CHANGED');
    expect(db.record).toEqual(pending);expect(calls).toBe(2);
    await completeGuestLegacyEscrow(pending,()=>{});expect(db.record).toEqual({version:1,state:'complete',generation});
  });
  it.each(['escrow-abort','escrow-pending-abort','complete-abort','complete-readback'] as const)('preserves correct durable phase for %s and exact retry',async fault=>{
    if(fault==='escrow-abort')db.abortWrite='escrow';else if(fault==='escrow-pending-abort')db.abortWrite='escrow-pending';else if(fault==='complete-abort')db.abortWrite='complete';else db.denyReadback='complete';
    await holds('activation-receipt-unverified');
    if(fault==='escrow-abort'){expect(records.get(V1)).toBe(source);expect(db.record).toBeUndefined();}
    else if(fault==='complete-readback'){expect(db.record).toMatchObject({state:'complete'});expect(records.get(J)).toBe(merged);}
    else{expect(saved().preimage).toEqual(initial);expect(saved().state).toBe(fault==='complete-abort'?'escrow-pending':'escrow');expect(records.get(J)).toBe(merged);}
    db.abortWrite=db.denyReadback=null;expect((await initializeScope()).mode).toBe('guest');expect(records.get(J)).toBe(merged);
  });
  it('strict decoder rejects malformed escrow fields and CAS changed raw preimage',async()=>{
    const escrow=await escrowFor();
    for(const bad of [{...escrow,extra:1},{...escrow,sourceIndex:0},{...escrow,preimage:[...initial,'extra']},{...escrow,preimage:[target,null,null,check,null,null,null]},{...escrow,state:'escrow-pending',activationDigest:'bad'}]){
      db.record=bad;await expect(readGuestActivationReceipt()).rejects.toBeInstanceOf(GuestActivationReceiptFailure);expect(db.record).toEqual(bad);
    }
    db.record={...escrow,preimage:[target,null,source+' ',check,null,null,null]};const before=structuredClone(db.record);
    await expect(prepareGuestLegacyEscrowActivation(escrow,'b'.repeat(64),()=>{})).rejects.toBeInstanceOf(GuestActivationReceiptFailure);expect(db.record).toEqual(before);
  });
  it('deterministic plan rejects source other than first remaining failed transfer and arbitrary phase',()=>{
    expect(readGuestMigrationPreimage()).toEqual(initial);expect(()=>prepareEscrowGuestStorage(initial,3)).toThrow();
    const plan=prepareEscrowGuestStorage(initial,2);expect(plan.position(initial)).toBe(0);expect(()=>plan.position([target,null,null,null,null,null,null])).toThrow();
  });
});
