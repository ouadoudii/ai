import { clearUnscopedJournalStorage, JOURNAL_STORAGE_KEYS } from './journalStorageIsolation';
import { refreshSession, type CarySession } from './supabaseAuth';
import { loadPersistedCheckIns, loadPersistedMoments, migrateLegacyStorage, prepareUnscopedGuestStorage, prepareEscrowGuestStorage, GUEST_MIGRATION_PROOF_KEYS, LegacyGuestMigrationFailure, LegacyGuestCopyQuota, type LegacyGuestMigrationReason } from '../storageMigration';
import type { CaryMemorySnapshot } from './caryCloudMemory';
import { GUEST_ACTIVATION_KEY, GUEST_ACTIVATION_MODE, beginGuestActivation, completeGuestActivation,
  decodeGuestActivationPointer, decodeGuestActivationScope, guestActivationDigest, guestActivationPointer,
  isReservedGuestActivationGeneration, newGuestActivationGeneration,
  guestActivationScope, readGuestActivationReceipt, GuestActivationReceiptFailure,
  beginGuestLegacyEscrow, prepareGuestLegacyEscrowActivation, completeGuestLegacyEscrow,
  guestLegacyEscrowScope, decodeGuestLegacyEscrowScope, sameGuestActivationReceipt,
  type GuestActivationReceipt, type PendingGuestActivation } from './guestActivationReceipt';
import { GUEST_LEGACY_ESCROW_MODE, legacyEscrowDigestInput, sameLegacyCopyPreimage,
  type GuestLegacyEscrow, type GuestLegacyEscrowReceipt, type PendingGuestLegacyEscrow, type LegacyCopyPreimage } from './guestLegacyCopyEscrow';

export const JOURNAL_SCOPE_KEY = 'nimmapp_journal_scope_v1';
export const MODE_KEY = 'cary_access_mode_v1';
export const SESSION_KEY = 'cary_auth_session_v1';
const BASELINE_KEY = 'nimmapp_cloud_sync_baseline_v2';
export const JOURNAL_QUARANTINE_KEY = 'nimmapp_unclaimed_journal_quarantine_v1';
const LOCK = 'rhythm-device-journal-v1';
export type Scope = { generation: string; mode: 'guest' | 'account' | 'locked-account' | 'choice' | 'blocked'; accountId: string | null };
export class JournalConflict extends Error {}

// A startup recovery screen can describe only these verified failure classes.
// Do not forward storage errors, journal metadata, identities or credentials.
export type JournalStartupFailureReason = 'lock-unavailable' | 'blocked' |
  'scope-invalid' | 'storage-unreadable' | 'identity-conflict' |
  'credential-unverified' | 'owner-mismatch' | 'journal-invalid' |
  'legacy-migration-unverified' | 'quarantine-unverified' |
  'scope-publication-unverified' | 'storage-changed' | 'activation-receipt-unverified' | 'activation-proof-unverified' | LegacyGuestMigrationReason;
export class JournalStartupFailure extends JournalConflict {
  constructor(readonly reason: JournalStartupFailureReason) { super(); }
}

export function withJournalLock<T>(task: () => T | Promise<T>): Promise<T> {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return Promise.reject(new JournalConflict());
  return navigator.locks.request(LOCK, { mode: 'exclusive' }, task);
}
// Existing storage operations retain their original errors outside startup.
function startupBoundary<T>(startup: boolean, reason: JournalStartupFailureReason, operation: () => T): T {
  try { return operation(); }
  catch (error) {
    if (startup && !(error instanceof JournalStartupFailure)) throw new JournalStartupFailure(reason);
    throw error;
  }
}
function conflict(startup: boolean, reason: JournalStartupFailureReason): never {
  throw startup ? new JournalStartupFailure(reason) : new JournalConflict();
}
function readStorage(key: string, startup: boolean): string | null {
  return startupBoundary(startup, 'storage-unreadable', () => localStorage.getItem(key));
}
// A physical activation marker is never a logical guest until this document
// has observed the independent complete witness and verified the exact marker.
let admittedGuest: { raw: string; pointer: string; generation: string } | null = null;
function parseScope(raw: string | null, startup = false): Scope | null {
  if (raw===null) return null;
  const scope = startupBoundary(startup, 'scope-invalid', () => JSON.parse(raw) as Scope);
  if (typeof scope?.generation!=='string' || !scope.generation ||
      !['guest', 'account', 'locked-account', 'choice', 'blocked'].includes(scope.mode) ||
      (scope.mode==='account'||scope.mode==='locked-account'
        ? typeof scope.accountId!=='string'||!scope.accountId : scope.accountId!==null)) conflict(startup, 'scope-invalid');
  // A reserved activation generation is never an ordinary scope, even after
  // a faulty publication substituted its mode and lost the local pointer.
  if (isReservedGuestActivationGeneration(scope.generation)) conflict(startup, 'activation-proof-unverified');
  return scope;
}
function isPhysicalGuest(raw: string | null, startup = false): raw is string {
  if (raw === null) return false;
  const value = startupBoundary(startup, 'scope-invalid', () => JSON.parse(raw) as { mode?: unknown } | null);
  return value?.mode === GUEST_ACTIVATION_MODE;
}
function isPhysicalEscrow(raw:string|null):raw is string {
  if(raw===null)return false;
  const value=startupBoundary(true,'scope-invalid',()=>JSON.parse(raw) as {mode?:unknown}|null);
  return value?.mode===GUEST_LEGACY_ESCROW_MODE;
}
function getScope(startup = false): Scope | null {
  const raw = readStorage(JOURNAL_SCOPE_KEY, startup);
  if (!isPhysicalGuest(raw, startup)) {
    const ordinary = parseScope(raw, startup);
    // Reject a downgrade of an admitted physical marker to an ordinary scope
    // carrying its generation, even if the pointer was modified at runtime.
    if (admittedGuest && ordinary?.generation === admittedGuest.generation) conflict(startup, 'activation-proof-unverified');
    admittedGuest = null;
    if (ordinary?.mode === 'guest') {
      const pointer = readStorage(GUEST_ACTIVATION_KEY, startup);
      if (pointer !== null) {
        let pointerGeneration: string;
        try { pointerGeneration = decodeGuestActivationPointer(pointer); } catch { return conflict(startup, 'activation-proof-unverified'); }
        if (ordinary.generation === pointerGeneration) conflict(startup, 'activation-proof-unverified');
      }
    }
    return ordinary;
  }
  const pointer = readStorage(GUEST_ACTIVATION_KEY, startup);
  if (!admittedGuest || admittedGuest.raw !== raw || admittedGuest.pointer !== pointer ||
      readStorage(BASELINE_KEY, startup) !== null || readStorage('nimmapp_cloud_sync_baseline_v1', startup) !== null) {
    admittedGuest = null;
    return conflict(startup, 'activation-proof-unverified');
  }
  return { generation: admittedGuest.generation, mode: 'guest', accountId: null };
}
function identity(startup = false): Pick<Scope, 'mode' | 'accountId'> {
  const mode = readStorage(MODE_KEY, startup);
  const rawSession=readStorage(SESSION_KEY, startup);
  // Unlike the historical convenience loader, provenance checks must not
  // silently equate an unreadable/malformed session with no session.
  const session = rawSession===null ? null : startupBoundary(startup, 'credential-unverified', () => JSON.parse(rawSession) as CarySession);
  if(rawSession!==null&&(!session||typeof session.user?.id!=='string'||!session.user.id)){
    if (startup) conflict(true, 'credential-unverified');
    return {mode:'blocked',accountId:null};
  }
  if (mode === 'account' && session?.user?.id) return { mode, accountId: session.user.id };
  if (mode === 'guest' && !session) return { mode, accountId: null };
  if (!mode && !session) return { mode: 'choice', accountId: null };
  return { mode: 'blocked', accountId: null };
}
function putScope(mode: Scope['mode'], accountId: string | null): Scope {
  admittedGuest = null;
  const scope = { generation: crypto.randomUUID(), mode, accountId };
  const raw=JSON.stringify(scope);
  localStorage.setItem(JOURNAL_SCOPE_KEY,raw);
  if(localStorage.getItem(JOURNAL_SCOPE_KEY)!==raw)throw new JournalConflict();
  return scope;
}
export function validAccountCredential(value: CarySession | null | undefined): value is CarySession {
  return Boolean(value && typeof value.user?.id==='string' && value.user.id &&
    typeof value.access_token==='string' && value.access_token &&
    typeof value.refresh_token==='string' && value.refresh_token);
}
export function assertScope(expected: Scope, allowChoice = false) {
  const actual = getScope();
  const id = identity();
  if (!actual || actual.generation !== expected.generation || actual.mode !== expected.mode ||
      actual.accountId !== expected.accountId || actual.mode !== id.mode || actual.accountId !== id.accountId ||
      actual.mode === 'blocked' || (!allowChoice && actual.mode === 'choice')) throw new JournalConflict();
}
export function scopedJournal<T>(expected: Scope | undefined, task: () => T | Promise<T>): Promise<T> {
  return withJournalLock(async () => {
    if (!expected) throw new JournalConflict();
    assertScope(expected);
    return task();
  });
}
export function readJournal(startup = false): CaryMemorySnapshot {
  // Refuse to overwrite any structurally malformed persisted array if startup
  // migration cannot repair it. A blocked read also propagates.
  const validated = startupBoundary(startup, 'storage-unreadable', () => ({ moments: loadPersistedMoments(), checkIns: loadPersistedCheckIns() }));
  for (const [current, rows] of [
    ['nimmapp_moments_v2', validated.moments],
    ['nimmapp_checkins_v2', validated.checkIns],
  ] as const) {
    const raw = readStorage(current, startup);
    if (raw !== null) {
      const parsed = startupBoundary(startup, 'journal-invalid', () => JSON.parse(raw));
      if (!Array.isArray(parsed) || parsed.length !== rows.length) conflict(startup, 'journal-invalid');
    }
  }
  return validated;
}
// A known account can be locked without interpreting a lost credential as a
// new identity. Keep this proof only in memory; no journal bytes reach auth.
type AccountStorageProof = readonly (string | null)[];
const ACCOUNT_PROOF_KEYS = [JOURNAL_SCOPE_KEY, MODE_KEY, SESSION_KEY,
  'nimmapp_moments_v2', 'nimmapp_checkins_v2', BASELINE_KEY] as const;
function sameProof(a: AccountStorageProof, b: AccountStorageProof): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}
function inspectOwnedAccountStorage(expected: Scope, startup = false): { credential: CarySession | null; proof: AccountStorageProof } {
  const proof = ACCOUNT_PROOF_KEYS.map(key => readStorage(key, startup));
  const actual = getScope(startup);
  // Older shells could remove the mode after a failed refresh or logout
  // even when removal of the previous session failed. A retained credential
  // is evidence only, never a usable session without an explicit mode.
  if (!actual || !expected.accountId ||
      (expected.mode !== 'account' && expected.mode !== 'locked-account') ||
      actual.generation !== expected.generation || actual.mode !== expected.mode ||
      actual.accountId !== expected.accountId) conflict(startup, 'storage-changed');
  if (proof[1] !== 'account' && proof[1] !== null) conflict(startup, 'identity-conflict');
  // Read denial happened outside this catch. Only readable malformed/missing
  // credentials can be recovered, and only by the already established owner.
  let parsed: CarySession | null = null;
  try { parsed = proof[2] === null ? null : JSON.parse(proof[2]); } catch { /* locked reauth */ }
  const owner = parsed?.user?.id;
  if (typeof owner === 'string' && owner && owner !== expected.accountId) conflict(startup, 'owner-mismatch');
  // When the mode is absent, any retained raw session must be structurally
  // valid and match the proven owner exactly. Never recover malformed or
  // ambiguous retained identity evidence, even if it is readable.
  if (proof[1] === null && proof[2] !== null &&
      (!validAccountCredential(parsed) || parsed.user.id !== expected.accountId)) conflict(startup, 'credential-unverified');
  readJournal(startup);
  if (!sameProof(proof, ACCOUNT_PROOF_KEYS.map(key => readStorage(key, startup)))) conflict(startup, 'storage-changed');
  return {credential:proof[1] === 'account' && validAccountCredential(parsed) ? parsed : null, proof};
}
function clearJournal() {
  clearUnscopedJournalStorage();
  localStorage.removeItem(BASELINE_KEY);
  localStorage.removeItem('nimmapp_cloud_sync_baseline_v1');
  if([...JOURNAL_STORAGE_KEYS,BASELINE_KEY,'nimmapp_cloud_sync_baseline_v1'].some(key=>localStorage.getItem(key)!==null))throw new JournalConflict();
}
/** Legacy device-global account records lack trusted identity provenance.
 * Preserve exact raw bytes locally, without loading or sending them. A failed
 * copy leaves the source untouched and prevents activating the new scope. */
function quarantineUnclaimedJournal(startup = false) {
  const keys = [...JOURNAL_STORAGE_KEYS, BASELINE_KEY, 'nimmapp_cloud_sync_baseline_v1'];
  const original = keys.flatMap(key => {
    const raw = readStorage(key, startup);
    return raw === null ? [] : [{ key, raw }];
  });
  if (!original.length) return;
  const previous = JSON.parse(readStorage(JOURNAL_QUARANTINE_KEY, startup) ?? '[]');
  if (!Array.isArray(previous) || !previous.every(item => item && typeof item.key === 'string' && typeof item.raw === 'string')) throw new JournalConflict();
  const next = [...previous];
  for (const item of original) if (!next.some(old => old.key === item.key && old.raw === item.raw)) next.push(item);
  const bytes = JSON.stringify(next);
  localStorage.setItem(JOURNAL_QUARANTINE_KEY, bytes);
  if (localStorage.getItem(JOURNAL_QUARANTINE_KEY) !== bytes) throw new JournalConflict();
  // Only new v2 keys need to be removed to enforce an empty authenticated
  // starting snapshot. Never consume late v1 writes as part of this copy.
  for (const key of ['nimmapp_moments_v2','nimmapp_checkins_v2',BASELINE_KEY]) {
    localStorage.removeItem(key);
    if(localStorage.getItem(key)!==null)throw new JournalConflict();
  }
}
// Treat acquisition failures separately from failures inside the protected
// callback. In particular, a storage/identity failure must not be reported as
// missing browser support simply because the lock promise rejected.
async function withStartupLock<T>(task: () => T | Promise<T>): Promise<T> {
  let entered = false;
  try {
    return await withJournalLock(() => {
      entered = true;
      return task();
    });
  } catch (error) {
    if (!entered) throw new JournalStartupFailure('lock-unavailable');
    throw error;
  }
}
// The digest binds the final exact physical scope and pointer bytes (planned
// while absent) plus a fixed ordered snapshot of identity, absent baselines,
// all four source keys, both destinations and the migration marker. Actual
// scope/pointer preimages are verified separately at every publication stage.
const ACTIVATION_DATA_KEYS = [MODE_KEY, SESSION_KEY, 'nimmapp_cloud_sync_baseline_v1', BASELINE_KEY,
  ...GUEST_MIGRATION_PROOF_KEYS] as const;
function activeStartup(isActive: () => boolean) { if (!isActive()) throw new JournalConflict(); }
function activationMismatch(): never { throw new JournalStartupFailure('activation-proof-unverified'); }
function readActivationData(isActive: () => boolean): (string | null)[] {
  activeStartup(isActive);
  const data = ACTIVATION_DATA_KEYS.map(key => readStorage(key, true));
  if (data[0] !== 'guest' || data[1] !== null || data[2] !== null || data[3] !== null) activationMismatch();
  activeStartup(isActive);
  return data;
}
function verifyActivationProof(rawScope: string | null, rawPointer: string | null, data: readonly (string | null)[], isActive: () => boolean) {
  activeStartup(isActive);
  if (readStorage(JOURNAL_SCOPE_KEY, true) !== rawScope || readStorage(GUEST_ACTIVATION_KEY, true) !== rawPointer ||
      !sameProof(data, readActivationData(isActive)) ||
      readStorage(JOURNAL_SCOPE_KEY, true) !== rawScope || readStorage(GUEST_ACTIVATION_KEY, true) !== rawPointer) activationMismatch();
  activeStartup(isActive);
}
async function activationReceiptOperation<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof JournalConflict) throw error;
    throw new JournalStartupFailure('activation-receipt-unverified');
  }
}
function activationRecordValue<T>(operation: () => T): T {
  try { return operation(); }
  catch (error) {
    if (error instanceof GuestActivationReceiptFailure) activationMismatch();
    throw error;
  }
}
function assertCompletedJournal(raw: string, pointer: string, isActive: () => boolean) {
  // Established, admitted guests may edit the journal, so the discarded
  // pending digest must not be used on reload. Preserve their current data,
  // validate it without a rewrite, and prove that account baselines are absent.
  const data = readActivationData(isActive);
  if (data[ACTIVATION_DATA_KEYS.indexOf('cary_storage_schema_v3')] !== 'done') activationMismatch();
  verifyActivationProof(raw, pointer, data, isActive);
  readJournal(true);
  verifyActivationProof(raw, pointer, data, isActive);
}
function admitGuest(generation: string, raw: string, pointer: string): Scope {
  admittedGuest = { generation, raw, pointer };
  return { generation, mode: 'guest', accountId: null };
}
async function finalizeGuestActivation(pending: PendingGuestActivation, rawScope: string | null,
  rawPointer: string | null, data: readonly (string | null)[], isActive: () => boolean): Promise<Scope> {
  const physical = guestActivationScope(pending.generation), pointer = guestActivationPointer(pending.generation);
  if (rawScope !== null && rawScope !== physical || rawPointer !== null && rawPointer !== pointer ||
      rawScope !== null && rawPointer === null) activationMismatch();
  verifyActivationProof(rawScope, rawPointer, data, isActive);
  const digest = await activationReceiptOperation(() => guestActivationDigest([physical, pointer, ...data]));
  verifyActivationProof(rawScope, rawPointer, data, isActive);
  if (digest !== pending.digest) activationMismatch();
  // Only an exact absent preimage may be written. A throw/no-op/readback
  // failure leaves the pending IDB record in place; no retries or rollback.
  if (rawPointer === null) {
    startupBoundary(true, 'activation-proof-unverified', () => {
      localStorage.setItem(GUEST_ACTIVATION_KEY, pointer);
      if (localStorage.getItem(GUEST_ACTIVATION_KEY) !== pointer) activationMismatch();
    });
    rawPointer = pointer;
    verifyActivationProof(rawScope, rawPointer, data, isActive);
  }
  if (rawScope === null) {
    startupBoundary(true, 'scope-publication-unverified', () => {
      localStorage.setItem(JOURNAL_SCOPE_KEY, physical);
      if (localStorage.getItem(JOURNAL_SCOPE_KEY) !== physical) throw new JournalConflict();
    });
    rawScope = physical;
  }
  // All WebStorage publication is finished. Collateral mutations during
  // either write are checked before atomically dropping the pending digest.
  const verifyFinal = () => verifyActivationProof(physical, pointer, data, isActive);
  verifyFinal();
  await activationReceiptOperation(() => completeGuestActivation(pending, verifyFinal));
  verifyFinal();
  readJournal(true);
  verifyFinal();
  return admitGuest(pending.generation, physical, pointer);
}
async function resumeGuestActivation(receipt: GuestActivationReceipt, rawScope: string | null,
  rawPointer: string | null, isActive: () => boolean): Promise<Scope> {
  if (receipt.state !== 'pending') activationMismatch();
  const data = readActivationData(isActive);
  return finalizeGuestActivation(receipt, rawScope, rawPointer, data, isActive);
}
/** Data proof prefix is the existing fixed guest identity/baseline tuple. */
const escrowData=(preimage:LegacyCopyPreimage):readonly (string|null)[]=>['guest',null,null,null,...preimage];
function verifyEscrowSnapshot(rawScope:string|null,rawPointer:string|null,data:readonly (string|null)[],isActive:()=>boolean) {
  verifyActivationProof(rawScope,rawPointer,data,isActive);
  // Recheck identity after reading potentially very large journal strings.
  // A read-side collateral baseline/session change must not authorize reclaim
  // or terminal raw cleanup. Scope/pointer are checked on both sides too.
  if(readStorage(MODE_KEY,true)!=='guest'||readStorage(SESSION_KEY,true)!==null||
      readStorage('nimmapp_cloud_sync_baseline_v1',true)!==null||readStorage(BASELINE_KEY,true)!==null||
      readStorage(JOURNAL_SCOPE_KEY,true)!==rawScope||readStorage(GUEST_ACTIVATION_KEY,true)!==rawPointer)activationMismatch();
  activeStartup(isActive);
}
function verifyEscrowData(rawScope:string|null,rawPointer:string|null,preimage:LegacyCopyPreimage,isActive:()=>boolean) {
  verifyEscrowSnapshot(rawScope,rawPointer,escrowData(preimage),isActive);
}
function escrowFailure():never {throw new JournalStartupFailure('legacy-copy-recovery-unverified');}
async function verifyEscrowReceipt(receipt:GuestLegacyEscrowReceipt,verify:()=>void) {
  verify();
  const actual=await activationReceiptOperation(readGuestActivationReceipt);
  verify();
  if(!sameGuestActivationReceipt(actual,receipt))activationMismatch();
}
async function beginQuotaEscrow(quota:LegacyGuestCopyQuota,isActive:()=>boolean):Promise<Scope> {
  const {preimage,sourceIndex}=quota;
  const verify=()=>verifyEscrowData(null,null,preimage,isActive);
  verify();
  // Reconstruct/validate every planned phase before persisting any raw data.
  const plan=migrationStartup(()=>prepareEscrowGuestStorage(preimage,sourceIndex));
  const generation=startupBoundary(true,'activation-receipt-unverified',newGuestActivationGeneration);
  const digest=await activationReceiptOperation(()=>guestActivationDigest(legacyEscrowDigestInput(generation,sourceIndex,preimage)));
  verify();
  const escrow:GuestLegacyEscrow={version:1,state:'escrow',generation,digest,sourceIndex,preimage};
  await activationReceiptOperation(()=>beginGuestLegacyEscrow(escrow,verify));
  verify();
  return resumeQuotaEscrow(escrow,null,null,isActive,plan);
}
async function finalizeQuotaEscrow(receipt:PendingGuestLegacyEscrow,rawScope:string,rawPointer:string,
  final:LegacyCopyPreimage,isActive:()=>boolean):Promise<Scope> {
  const pointer=guestActivationPointer(receipt.generation),marker=guestLegacyEscrowScope(receipt.generation,receipt.digest),physical=guestActivationScope(receipt.generation);
  if(rawPointer!==pointer||(rawScope!==marker&&rawScope!==physical))activationMismatch();
  const data=escrowData(final);
  const heldScope=rawScope;
  const verify=()=>verifyEscrowSnapshot(heldScope,pointer,data,isActive);
  verify();
  const digest=await activationReceiptOperation(()=>guestActivationDigest([physical,pointer,...data]));
  verify();
  if(digest!==receipt.activationDigest)activationMismatch();
  await verifyEscrowReceipt(receipt,verify);
  if(rawScope===marker){
    // No interim ordinary or unscoped publication. A write that commits and
    // throws/readback denial holds for this startup, raw escrow remains.
    startupBoundary(true,'scope-publication-unverified',()=>{
      localStorage.setItem(JOURNAL_SCOPE_KEY,physical);
      if(localStorage.getItem(JOURNAL_SCOPE_KEY)!==physical)throw new JournalConflict();
    });
  }
  const verifyFinal=()=>verifyEscrowSnapshot(physical,pointer,data,isActive);
  verifyFinal();
  // Native strict CAS verifies proof before put AND at request success while
  // abortable, then reopens to confirm raw escrow was atomically dropped.
  await activationReceiptOperation(()=>completeGuestLegacyEscrow(receipt,verifyFinal));
  verifyFinal();readJournal(true);verifyFinal();
  return admitGuest(receipt.generation,physical,pointer);
}
async function resumeQuotaEscrow(receipt:GuestLegacyEscrowReceipt,rawScope:string|null,rawPointer:string|null,isActive:()=>boolean,initialPlan?:ReturnType<typeof prepareEscrowGuestStorage>):Promise<Scope> {
  const pointer=activationRecordValue(()=>guestActivationPointer(receipt.generation));
  const marker=activationRecordValue(()=>guestLegacyEscrowScope(receipt.generation,receipt.digest));
  const physical=activationRecordValue(()=>guestActivationScope(receipt.generation));
  if(rawPointer!==null&&rawPointer!==pointer||rawScope!==null&&rawScope!==marker&&rawScope!==physical||rawScope!==null&&rawPointer===null)activationMismatch();
  const plan=initialPlan??migrationStartup(()=>prepareEscrowGuestStorage(receipt.preimage,receipt.sourceIndex));
  const data=readActivationData(isActive);
  verifyEscrowSnapshot(rawScope,rawPointer,data,isActive);
  const position=migrationStartup(()=>plan.position(data.slice(4)));
  // No destructive phase may resume without BOTH durable WebStorage
  // witnesses. Orphan escrow can resume only the intact original preimage.
  if(rawScope===null&&position!==0)activationMismatch();
  if(receipt.state==='escrow-pending'){
    if(rawScope===null||rawPointer===null||!sameLegacyCopyPreimage(plan.final,data.slice(4)))activationMismatch();
  }else if(rawScope===physical)activationMismatch();
  const initialScope=rawScope,initialPointer=rawPointer;
  const verifyInitial=()=>verifyEscrowSnapshot(initialScope,initialPointer,data,isActive);
  const digest=await activationReceiptOperation(()=>guestActivationDigest(legacyEscrowDigestInput(receipt.generation,receipt.sourceIndex,receipt.preimage)));
  verifyInitial();
  if(digest!==receipt.digest)activationMismatch();
  await verifyEscrowReceipt(receipt,verifyInitial);
  if(receipt.state==='escrow-pending')
    return finalizeQuotaEscrow(receipt,rawScope!,rawPointer!,plan.final,isActive);
  // Marker and pointer must be durably readable before removing even the
  // backed source. If storage has no room for either, stop without removal.
  if(rawPointer===null){
    startupBoundary(true,'legacy-copy-recovery-unverified',()=>{
      localStorage.setItem(GUEST_ACTIVATION_KEY,pointer);
      if(localStorage.getItem(GUEST_ACTIVATION_KEY)!==pointer)escrowFailure();
    });
    rawPointer=pointer;
    verifyEscrowSnapshot(rawScope,rawPointer,data,isActive);
  }
  if(rawScope===null){
    startupBoundary(true,'legacy-copy-recovery-unverified',()=>{
      localStorage.setItem(JOURNAL_SCOPE_KEY,marker);
      if(localStorage.getItem(JOURNAL_SCOPE_KEY)!==marker)escrowFailure();
    });
    rawScope=marker;
    verifyEscrowSnapshot(rawScope,pointer,data,isActive);
  }
  // Reopen/read after both publications, before any source reclaim.
  const verifyStart=()=>verifyEscrowSnapshot(marker,pointer,data,isActive);
  await verifyEscrowReceipt(receipt,verifyStart);
  migrationStartup(()=>plan.apply(position,expected=>verifyEscrowData(marker,pointer,expected,isActive)));
  const verifyFinal=()=>verifyEscrowData(marker,pointer,plan.final,isActive);
  verifyFinal();
  const activationDigest=await activationReceiptOperation(()=>guestActivationDigest([physical,pointer,...escrowData(plan.final)]));
  verifyFinal();
  await activationReceiptOperation(()=>prepareGuestLegacyEscrowActivation(receipt,activationDigest,verifyFinal));
  verifyFinal();
  const pending:PendingGuestLegacyEscrow={...receipt,state:'escrow-pending',activationDigest};
  return finalizeQuotaEscrow(pending,marker,pointer,plan.final,isActive);
}
function migrationStartup<T>(operation: () => T): T {
  try { return operation(); }
  catch (error) {
    if (error instanceof LegacyGuestMigrationFailure) throw new JournalStartupFailure(error.reason);
    if (error instanceof JournalConflict) throw error;
    throw new JournalStartupFailure('legacy-migration-unverified');
  }
}
export function initializeScope(isActive: () => boolean = () => true): Promise<Scope> {
  return withStartupLock(async () => {
    activeStartup(isActive);
    admittedGuest = null;
    const raw = readStorage(JOURNAL_SCOPE_KEY, true);
    const physical = isPhysicalGuest(raw, true);
    const escrowPhysical=isPhysicalEscrow(raw);
    const existing = physical||escrowPhysical ? null : parseScope(raw, true);
    if (existing?.mode === 'blocked') throw new JournalStartupFailure('blocked');
    const pointer = readStorage(GUEST_ACTIVATION_KEY, true);
    if (physical || escrowPhysical || pointer !== null) {
      // A persisted physical marker without its pointer is never admitted;
      // stale/pending/foreign witnesses must not unlock an unrelated scope.
      if (pointer === null) activationMismatch();
      const generation = activationRecordValue(() => decodeGuestActivationPointer(pointer));
      if (physical && activationRecordValue(() => decodeGuestActivationScope(raw)) !== generation) activationMismatch();
      if(escrowPhysical && activationRecordValue(()=>decodeGuestLegacyEscrowScope(raw)).generation!==generation)activationMismatch();
      const receipt = await activationReceiptOperation(readGuestActivationReceipt);
      activeStartup(isActive);
      if (!receipt || receipt.generation !== generation || readStorage(JOURNAL_SCOPE_KEY, true) !== raw ||
          readStorage(GUEST_ACTIVATION_KEY, true) !== pointer) activationMismatch();
      if(receipt.state==='escrow'||receipt.state==='escrow-pending'){
        if(existing)activationMismatch();
        return resumeQuotaEscrow(receipt,raw,pointer,isActive);
      }
      if(escrowPhysical)activationMismatch();
      if (receipt.state === 'pending') {
        if (existing) activationMismatch();
        return resumeGuestActivation(receipt, raw, pointer, isActive);
      }
      if (physical) {
        assertCompletedJournal(raw, pointer, isActive);
        return admitGuest(generation, raw, pointer);
      }
      // A legitimate later guest/account/choice transition installed a new
      // ordinary generation under the existing lock. Keep the opaque completed
      // witness but never mistake a missing or unmarked old scope for success.
      if (!existing || existing.generation === generation) activationMismatch();
    }
    if (existing?.mode === 'account' || existing?.mode === 'locked-account') {
      const {credential} = inspectOwnedAccountStorage(existing, true);
      activeStartup(isActive);
      if (existing.mode === 'account' && !credential) return startupBoundary(true, 'scope-publication-unverified', () => putScope('locked-account', existing.accountId));
      return existing;
    }
    const id = identity(true);
    if (existing) {
      if (existing.mode !== id.mode || existing.accountId !== id.accountId)
        throw new JournalStartupFailure('identity-conflict');
      migrateLegacyStorage(false);
      return existing;
    }
    if (id.mode === 'blocked') throw new JournalStartupFailure('identity-conflict');
    let verifyMigration: (() => void) | undefined;
    if (id.mode === 'guest') {
      // Even apparently empty unscoped explicit guests (including prior
      // baseline quarantine) must prove no orphan escrow exists before any
      // mutation. Previously established ordinary scopes remain independent.
      const priorBaselineKeys=['nimmapp_cloud_sync_baseline_v1',BASELINE_KEY];
      const priorBaselines=priorBaselineKeys.map(key=>readStorage(key,true));
      const initialMigrationData=GUEST_MIGRATION_PROOF_KEYS.map(key=>readStorage(key,true));
      const sameUnscopedIdentity=()=>readStorage(JOURNAL_SCOPE_KEY,true)===null&&readStorage(GUEST_ACTIVATION_KEY,true)===null&&
        readStorage(MODE_KEY,true)==='guest'&&readStorage(SESSION_KEY,true)===null&&sameProof(priorBaselines,priorBaselineKeys.map(key=>readStorage(key,true)));
      const verifyUnscopedIdentity=()=>{
        activeStartup(isActive);
        if(!sameUnscopedIdentity()||!sameProof(initialMigrationData,GUEST_MIGRATION_PROOF_KEYS.map(key=>readStorage(key,true)))||!sameUnscopedIdentity())
          throw new JournalStartupFailure('storage-changed');
        activeStartup(isActive);
      };
      verifyUnscopedIdentity();
      const receipt=await activationReceiptOperation(readGuestActivationReceipt);
      verifyUnscopedIdentity();
      if(receipt){
        if(receipt.state==='escrow'||receipt.state==='escrow-pending')return resumeQuotaEscrow(receipt,null,null,isActive);
        return resumeGuestActivation(receipt,null,null,isActive);
      }
      if (priorBaselines.some(value=>value!==null)) startupBoundary(true, 'quarantine-unverified', () => quarantineUnclaimedJournal(true));
      else {
        const verifyGuest = () => {
          activeStartup(isActive);
          if (readStorage(JOURNAL_SCOPE_KEY, true) !== null || readStorage(GUEST_ACTIVATION_KEY, true) !== null ||
              readStorage(MODE_KEY, true) !== 'guest' || readStorage(SESSION_KEY, true) !== null ||
              readStorage('nimmapp_cloud_sync_baseline_v1', true) !== null || readStorage(BASELINE_KEY, true) !== null ||
              readStorage(JOURNAL_SCOPE_KEY, true) !== null || readStorage(GUEST_ACTIVATION_KEY, true) !== null)
            throw new JournalStartupFailure('storage-changed');
          activeStartup(isActive);
        };
        const migration = migrationStartup(() => prepareUnscopedGuestStorage(verifyGuest));
        if (migration.material) {
          const prepared=migrationStartup(()=>{
            try{return {verify:migration.apply()};}
            catch(error){if(error instanceof LegacyGuestCopyQuota)return {quota:error};throw error;}
          });
          if(prepared.quota)return beginQuotaEscrow(prepared.quota,isActive);
          verifyMigration=prepared.verify;
          migrationStartup(verifyMigration);
          const data = readActivationData(isActive);
          const generation = startupBoundary(true, 'activation-receipt-unverified', newGuestActivationGeneration);
          const plannedScope = activationRecordValue(() => guestActivationScope(generation)), plannedPointer = activationRecordValue(() => guestActivationPointer(generation));
          const verify = () => { migrationStartup(verifyMigration!); verifyActivationProof(null, null, data, isActive); };
          verify();
          const digest = await activationReceiptOperation(() => guestActivationDigest([plannedScope, plannedPointer, ...data]));
          verify();
          const pending: PendingGuestActivation = { version: 1, state: 'pending', generation, digest };
          await activationReceiptOperation(() => beginGuestActivation(pending, verify));
          verify();
          return finalizeGuestActivation(pending, null, null, data, isActive);
        }
        // Truly empty new guest: keep the original lightweight path.
        verifyMigration = migrationStartup(migration.apply);
      }
    } else {
      startupBoundary(true, 'quarantine-unverified', () => quarantineUnclaimedJournal(true));
    }
    const currentIdentity = identity(true);
    if (currentIdentity.mode !== id.mode || currentIdentity.accountId !== id.accountId) throw new JournalStartupFailure('storage-changed');
    if (verifyMigration) migrationStartup(verifyMigration);
    return startupBoundary(true, 'scope-publication-unverified', () => putScope(id.mode, id.accountId));
  });
}
export function transitionScope(expected: Scope | undefined, mode: 'guest' | 'account' | 'choice', session: CarySession | null, guard: () => boolean = () => true): Promise<Scope> {
  return withJournalLock(() => {
    if (!expected || !guard()) throw new JournalConflict();
    assertScope(expected, true);
    if (mode === 'account' ? !validAccountCredential(session) : session!==null) throw new JournalConflict();
    if (mode === 'guest' && expected.mode === 'guest') return expected;
    // Invalidate all mounted instances before clearing or publishing identity.
    // If any storage write fails, the blocked generation remains: neither
    // old tabs nor a fresh account can consume ambiguous records.
    putScope('blocked', null);
    clearJournal();
    const sessionRaw=session?JSON.stringify(session):null;
    if (sessionRaw!==null) localStorage.setItem(SESSION_KEY,sessionRaw);
    else localStorage.removeItem(SESSION_KEY);
    if (mode === 'choice') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
    if(localStorage.getItem(SESSION_KEY)!==sessionRaw||localStorage.getItem(MODE_KEY)!==(mode==='choice'?null:mode))throw new JournalConflict();
    const current=identity();
    if(current.mode!==mode||current.accountId!==(session?.user?.id??null))throw new JournalConflict();
    return putScope(mode, session?.user?.id ?? null);
  });
}
export type ScopeRestoration = { scope: Scope; session: CarySession | null };
export function restoreScopeSession(expected: Scope): Promise<ScopeRestoration> {
  return withJournalLock(async () => {
    const current = getScope();
    // StrictMode or two startup tabs may both observe the same failed refresh.
    // Once locked, both see the reauthentication path without reusing a token.
    if (current?.mode === 'locked-account' && current.accountId === expected.accountId &&
        expected.mode === 'account') {
      inspectOwnedAccountStorage(current);
      return {scope:current,session:null};
    }
    if (expected.mode !== 'account' || !expected.accountId) throw new JournalConflict();
    const {credential, proof} = inspectOwnedAccountStorage(expected);
    const before = proof[2];
    let session: CarySession | null = null;
    if (credential) {
      try {
        // Refresh tokens rotate: another new-version tab must re-read after
        // the preceding refresh completes, under the same journal lock.
        const expiresSoon = typeof credential.expires_at !== 'number' ||
          !Number.isFinite(credential.expires_at) || credential.expires_at * 1000 < Date.now() + 60_000;
        session = expiresSoon ? await refreshSession(credential, AbortSignal.timeout(10_000)) : credential;
      } catch { /* Preserve local cache and allow verified same-owner reauth. */ }
    }
    if (!sameProof(proof, inspectOwnedAccountStorage(expected).proof)) throw new JournalConflict();
    if (!validAccountCredential(session) || session.user.id !== expected.accountId) {
      // Scope changes BEFORE any reauthentication UI is visible. The cache
      // remains intact and cannot be read, exported or synced while locked.
      return {scope:putScope('locked-account',expected.accountId),session:null};
    }
    const next = JSON.stringify(session);
    if (next !== before) localStorage.setItem(SESSION_KEY, next);
    if (localStorage.getItem(SESSION_KEY) !== next) throw new JournalConflict();
    return {scope:expected,session};
  });
}
export function prepareLockedReauthentication(expected: Scope, guard: () => boolean): Promise<AccountStorageProof> {
  return withJournalLock(() => {
    if (!guard() || expected.mode !== 'locked-account') throw new JournalConflict();
    const {proof} = inspectOwnedAccountStorage(expected);
    if (!guard()) throw new JournalConflict();
    return proof;
  });
}
export function reauthenticateScope(expected: Scope, session: CarySession, guard: () => boolean, proof: AccountStorageProof): Promise<Scope> {
  return withJournalLock(() => {
    const current=getScope();
    if (!guard() || expected.mode!=='locked-account' || current?.mode!=='locked-account' ||
        expected.generation!==current.generation || !expected.accountId ||
        current.accountId!==expected.accountId || !validAccountCredential(session) || session.user.id!==expected.accountId) throw new JournalConflict();
    if (!sameProof(proof, inspectOwnedAccountStorage(expected).proof) || !guard()) throw new JournalConflict();
    const next=JSON.stringify(session);
    if (proof[1] === null) {
      // Only after verified same-owner auth. Restore mode first so a failed
      // write cannot strand a new credential with no access mode.
      localStorage.setItem(MODE_KEY,'account');
      const modeProof = [proof[0], 'account', proof[2], ...proof.slice(3)];
      if (!sameProof(modeProof, inspectOwnedAccountStorage(expected).proof) || !guard()) throw new JournalConflict();
    }
    // A retry after a partial write follows the same strict publication as
    // an ordinary locked account. An already verified account mode needs
    // no redundant write. Every intermediate remains locked and is checked
    // against the preimage; never roll back potentially concurrent bytes.
    localStorage.setItem(SESSION_KEY,next);
    const authenticatedProof = [proof[0], 'account', next, ...proof.slice(3)];
    if (!sameProof(authenticatedProof, inspectOwnedAccountStorage(expected).proof) || !guard()) throw new JournalConflict();
    // The final write can commit and then throw. Only exact synchronous
    // readback of the new generation and the entire expected proof can
    // establish success; uncertainty never activates the UI or rolls back.
    const activated: Scope = {generation:crypto.randomUUID(), mode:'account', accountId:expected.accountId};
    const activeRaw = JSON.stringify(activated);
    try { localStorage.setItem(JOURNAL_SCOPE_KEY, activeRaw); } catch { /* verify exact outcome below */ }
    const activeProof = [activeRaw, 'account', next, ...proof.slice(3)];
    if (!guard() || !sameProof(activeProof, inspectOwnedAccountStorage(activated).proof) || !guard()) throw new JournalConflict();
    return activated;
  });
}
