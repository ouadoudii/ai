import { clearUnscopedJournalStorage, JOURNAL_STORAGE_KEYS } from './journalStorageIsolation';
import { refreshSession, type CarySession } from './supabaseAuth';
import { loadPersistedCheckIns, loadPersistedMoments, migrateLegacyStorage, migrateUnscopedGuestStorage, LegacyGuestMigrationFailure, type LegacyGuestMigrationReason } from '../storageMigration';
import type { CaryMemorySnapshot } from './caryCloudMemory';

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
  'scope-publication-unverified' | 'storage-changed' | LegacyGuestMigrationReason;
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
function getScope(startup = false): Scope | null {
  const raw = readStorage(JOURNAL_SCOPE_KEY, startup);
  if (raw===null) return null;
  const scope = startupBoundary(startup, 'scope-invalid', () => JSON.parse(raw) as Scope);
  if (typeof scope?.generation!=='string' || !scope.generation ||
      !['guest', 'account', 'locked-account', 'choice', 'blocked'].includes(scope.mode) ||
      (scope.mode==='account'||scope.mode==='locked-account'
        ? typeof scope.accountId!=='string'||!scope.accountId : scope.accountId!==null)) conflict(startup, 'scope-invalid');
  return scope;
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
async function withStartupLock<T>(task: () => T): Promise<T> {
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
export function initializeScope(isActive: () => boolean = () => true): Promise<Scope> {
  return withStartupLock(() => {
    // A fatal startup can occur while waiting for the lock. Never start the
    // migration after that point; the synchronous ownership check is unchanged.
    if (!isActive()) throw new JournalConflict();
    const existing = getScope(true);
    // Only a structurally validated, persisted blocked generation proves this
    // is a persistent lockout. Neither a malformed record nor ambiguous
    // identity is enough to classify it that way.
    if (existing?.mode === 'blocked') throw new JournalStartupFailure('blocked');
    if (existing?.mode === 'account' || existing?.mode === 'locked-account') {
      const {credential} = inspectOwnedAccountStorage(existing, true);
      if (!isActive()) throw new JournalConflict();
      if (existing.mode === 'account' && !credential) return startupBoundary(true, 'scope-publication-unverified', () => putScope('locked-account', existing.accountId));
      return existing;
    }
    const id = identity(true);
    if (existing) {
      if (existing.mode !== id.mode || existing.accountId !== id.accountId)
        throw new JournalStartupFailure('identity-conflict');
      // Guest-only validation retains the prior local recovery semantics.
      migrateLegacyStorage(false);
      return existing;
    }
    if (id.mode === 'blocked') throw new JournalStartupFailure('identity-conflict');
    let verifyMigration: (() => void) | undefined;
    if (id.mode === 'guest') {
      // Only a returning unambiguous guest can carry device-local history.
      // A prior sync baseline is evidence the device-global history may
      // belong to an account even if an old app subsequently wrote guest mode.
      if (readStorage('nimmapp_cloud_sync_baseline_v1', true) !== null ||
          readStorage(BASELINE_KEY, true) !== null) startupBoundary(true, 'quarantine-unverified', () => quarantineUnclaimedJournal(true));
      else {
        const verifyGuest = () => {
          if (!isActive()) throw new JournalConflict();
          if (readStorage(JOURNAL_SCOPE_KEY, true) !== null ||
              readStorage(MODE_KEY, true) !== 'guest' ||
              readStorage(SESSION_KEY, true) !== null ||
              readStorage('nimmapp_cloud_sync_baseline_v1', true) !== null ||
              readStorage(BASELINE_KEY, true) !== null ||
              readStorage(JOURNAL_SCOPE_KEY, true) !== null) throw new JournalStartupFailure('storage-changed');
          if (!isActive()) throw new JournalConflict();
        };
        try { verifyMigration = migrateUnscopedGuestStorage(verifyGuest); }
        catch (error) {
          if (error instanceof LegacyGuestMigrationFailure) throw new JournalStartupFailure(error.reason);
          if (error instanceof JournalConflict) throw error;
          throw new JournalStartupFailure('legacy-migration-unverified');
        }
      }
    } else {
      startupBoundary(true, 'quarantine-unverified', () => quarantineUnclaimedJournal(true));
    }
    const currentIdentity = identity(true);
    if (currentIdentity.mode !== id.mode || currentIdentity.accountId !== id.accountId) throw new JournalStartupFailure('storage-changed');
    try { verifyMigration?.(); }
    catch (error) {
      if (error instanceof LegacyGuestMigrationFailure) throw new JournalStartupFailure(error.reason);
      throw error;
    }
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
