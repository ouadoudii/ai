import { GUEST_LEGACY_ESCROW_MODE, isLegacyCopyPreimage, isLegacyCopySourceIndex, sameLegacyCopyPreimage,
  type GuestLegacyEscrow, type GuestLegacyEscrowReceipt, type PendingGuestLegacyEscrow } from './guestLegacyCopyEscrow';

/** Independent, origin-local witness for material unscoped guest activation.
 * A quota-only protected escrow temporarily retains exact raw preimages, dropped
 * atomically on completed admission. Ordinary pending/complete formats remain unchanged. */
export const GUEST_ACTIVATION_KEY = 'nimmapp_guest_migration_activation_v1';
export const GUEST_ACTIVATION_DB = 'rhythm-guest-activation-v1';
export const GUEST_ACTIVATION_STORE = 'activation';
export const GUEST_ACTIVATION_RECORD = 'current';
export const GUEST_ACTIVATION_MODE = 'guest-activation-v1';
export const GUEST_ACTIVATION_GENERATION_PREFIX = 'activation-v1:';
const TIMEOUT = 5000;

export type PendingGuestActivation = { version: 1; state: 'pending'; generation: string; digest: string };
export type CompleteGuestActivation = { version: 1; state: 'complete'; generation: string };
export type GuestActivationReceipt = PendingGuestActivation | CompleteGuestActivation | GuestLegacyEscrowReceipt;
export class GuestActivationReceiptFailure extends Error {}

export function isReservedGuestActivationGeneration(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(GUEST_ACTIVATION_GENERATION_PREFIX);
}
const isGeneration = (value: unknown): value is string => typeof value === 'string' &&
  /^activation-v1:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
export function newGuestActivationGeneration(): string {
  const generation = GUEST_ACTIVATION_GENERATION_PREFIX + crypto.randomUUID();
  if (!isGeneration(generation)) throw failure();
  return generation;
}
const isDigest = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const failure = () => new GuestActivationReceiptFailure();
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function hasKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record, key));
}
export function sameGuestActivationReceipt(a: GuestActivationReceipt | null, b: GuestActivationReceipt | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.version !== b.version || a.generation !== b.generation || a.state !== b.state) return false;
  if (a.state === 'complete') return true;
  if (a.state === 'pending') return b.state === 'pending' && a.digest === b.digest;
  if (b.state !== 'escrow' && b.state !== 'escrow-pending') return false;
  return a.digest === b.digest && a.sourceIndex === b.sourceIndex && sameLegacyCopyPreimage(a.preimage,b.preimage) &&
    (a.state === 'escrow' || b.state === 'escrow-pending' && a.activationDigest === b.activationDigest);
}
function decodeReceipt(value: unknown): GuestActivationReceipt | null {
  if (value === undefined) return null;
  if (!isObject(value) || value.version !== 1 || !isGeneration(value.generation)) throw failure();
  if (value.state === 'pending' && hasKeys(value, ['version','state','generation','digest']) && isDigest(value.digest))
    return { version: 1, state: 'pending', generation: value.generation, digest: value.digest };
  if (value.state === 'complete' && hasKeys(value, ['version','state','generation']))
    return { version: 1, state: 'complete', generation: value.generation };
  if ((value.state === 'escrow' || value.state === 'escrow-pending') &&
      isDigest(value.digest) && isLegacyCopySourceIndex(value.sourceIndex) && isLegacyCopyPreimage(value.preimage) &&
      value.preimage[value.sourceIndex] !== null) {
    const common = {version:1 as const,generation:value.generation,digest:value.digest,sourceIndex:value.sourceIndex,preimage:value.preimage};
    if (value.state==='escrow' && hasKeys(value,['version','state','generation','digest','sourceIndex','preimage']))
      return {...common,state:'escrow'};
    if (value.state==='escrow-pending' && isDigest(value.activationDigest) && hasKeys(value,['version','state','generation','digest','sourceIndex','preimage','activationDigest']))
      return {...common,state:'escrow-pending',activationDigest:value.activationDigest};
  }
  throw failure();
}
export function guestActivationPointer(generation: string): string {
  if (!isGeneration(generation)) throw failure();
  return JSON.stringify({ version: 1, generation });
}
export function decodeGuestActivationPointer(raw: string): string {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw failure(); }
  if (!isObject(value) || !isGeneration(value.generation) || guestActivationPointer(value.generation) !== raw) throw failure();
  return value.generation;
}
export function guestActivationScope(generation: string): string {
  if (!isGeneration(generation)) throw failure();
  return JSON.stringify({ generation, mode: GUEST_ACTIVATION_MODE, accountId: null });
}
export function decodeGuestActivationScope(raw: string): string {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw failure(); }
  if (!isObject(value) || !isGeneration(value.generation) || guestActivationScope(value.generation) !== raw) throw failure();
  return value.generation;
}

export function guestLegacyEscrowScope(generation: string, digest: string): string {
  if (!isGeneration(generation) || !isDigest(digest)) throw failure();
  return JSON.stringify({ generation, mode: GUEST_LEGACY_ESCROW_MODE, accountId: null, digest });
}
export function decodeGuestLegacyEscrowScope(raw:string):{generation:string;digest:string} {
  let value:unknown;
  try { value=JSON.parse(raw); } catch { throw failure(); }
  if (!isObject(value)||!isGeneration(value.generation)||!isDigest(value.digest)||guestLegacyEscrowScope(value.generation,value.digest)!==raw) throw failure();
  return {generation:value.generation,digest:value.digest};
}

/** Fixed ordered strings/nulls only; JSON encoding preserves byte distinctions,
 * including lone UTF-16 surrogates, without serializing parsed journal records. */
export async function guestActivationDigest(proof: readonly (string | null)[]): Promise<string> {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(proof));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const digest = new Uint8Array(await Promise.race([crypto.subtle.digest('SHA-256', bytes),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(failure()), TIMEOUT); })]));
      if (digest.length !== 32) throw failure();
      return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    } finally { clearTimeout(timer); }
  } catch { throw failure(); }
}

function openReceiptDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const rejectOnce = () => { if (!settled) { settled = true; clearTimeout(timer); reject(failure()); } };
    const timer = setTimeout(rejectOnce, TIMEOUT);
    try {
      const request = indexedDB.open(GUEST_ACTIVATION_DB, 1);
      request.onerror = rejectOnce;
      request.onblocked = rejectOnce;
      request.onupgradeneeded = () => {
        try {
          if (settled || request.result.objectStoreNames.length !== 0) { request.transaction?.abort(); rejectOnce(); return; }
          request.result.createObjectStore(GUEST_ACTIVATION_STORE);
        } catch { try { request.transaction?.abort(); } catch { /* upgrade already failed */ } rejectOnce(); }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (settled || db.version !== 1 || db.objectStoreNames.length !== 1 || !db.objectStoreNames.contains(GUEST_ACTIVATION_STORE)) {
          db.close(); rejectOnce(); return;
        }
        settled = true;
        clearTimeout(timer);
        // Never block a version change/deletion while not executing a transaction.
        db.onversionchange = () => db.close();
        resolve(db);
      };
    } catch { rejectOnce(); }
  });
}

type ReceiptChange = { expected: GuestActivationReceipt | null; next: GuestActivationReceipt; verify: () => void; verifyOnSuccess?:boolean };
async function transact(change?: ReceiptChange): Promise<GuestActivationReceipt | null> {
  const db = await openReceiptDb();
  try {
    return await new Promise((resolve, reject) => {
      let tx: IDBTransaction | undefined;
      let settled = false, verified = false;
      let result: GuestActivationReceipt | null = null;
      const stop = (error: unknown) => {
        if (settled) return;
        settled = true; clearTimeout(timer);
        try { tx?.abort(); } catch { /* transaction may already have completed */ }
        reject(error);
      };
      const timer = setTimeout(() => stop(failure()), TIMEOUT);
      try {
        // Completion of the independent transaction, never just request success,
        // is the persistence boundary. Use strict durability for the witness.
        tx = db.transaction(GUEST_ACTIVATION_STORE, change ? 'readwrite' : 'readonly', change ? { durability: 'strict' } : undefined);
        tx.onabort = tx.onerror = () => stop(failure());
        tx.oncomplete = () => {
          if (settled) return;
          if (!verified) { stop(failure()); return; }
          settled = true; clearTimeout(timer); resolve(result);
        };
        const store = tx.objectStore(GUEST_ACTIVATION_STORE);
        const read = store.get(GUEST_ACTIVATION_RECORD);
        read.onerror = () => stop(failure());
        const onReceipt = (value: unknown) => {
          try { result = decodeReceipt(value); }
          catch { stop(failure()); return; }
          if (!change) { verified = true; return; }
          if (!sameGuestActivationReceipt(result, change.expected)) { stop(failure()); return; }
          // Recheck local storage/liveness within this readwrite transaction
          // immediately before scheduling the change. Never compensate on failure.
          try { change.verify(); } catch (error) { stop(error); return; }
          try {
            const write = store.put(change.next, GUEST_ACTIVATION_RECORD);
            write.onerror = () => stop(failure());
            write.onsuccess = () => {
              // Escrow transitions (especially terminal raw cleanup) recheck
              // while the native transaction is still abortable.
              if (change.verifyOnSuccess) try { change.verify(); } catch (error) { stop(error); return; }
              result = change.next; verified = true;
            };
          } catch { stop(failure()); }
        };
        read.onsuccess = () => {
          if (read.result !== undefined) { onReceipt(read.result); return; }
          // A persisted undefined value is malformed, not an absent witness.
          // Confirm actual absence in the same transaction before creating one.
          try {
            const key = store.getKey(GUEST_ACTIVATION_RECORD);
            key.onerror = () => stop(failure());
            key.onsuccess = () => { if (key.result !== undefined) stop(failure()); else onReceipt(undefined); };
          } catch { stop(failure()); }
        };
      } catch { stop(failure()); }
    });
  } finally { db.close(); }
}
export function readGuestActivationReceipt(): Promise<GuestActivationReceipt | null> { return transact(); }
async function changeReceipt(change: ReceiptChange): Promise<void> {
  await transact(change);
  // Reopen/read after confirmed transaction completion; unresolved outcomes
  // never authorize publication, nor do we rewrite an uncertain witness.
  if (!sameGuestActivationReceipt(await readGuestActivationReceipt(), change.next)) throw failure();
}
export function beginGuestActivation(pending: PendingGuestActivation, verify: () => void): Promise<void> {
  if (!isGeneration(pending.generation) || !isDigest(pending.digest)) return Promise.reject(failure());
  return changeReceipt({ expected: null, next: pending, verify });
}
export function completeGuestActivation(pending: PendingGuestActivation, verify: () => void): Promise<void> {
  return changeReceipt({ expected: pending, next: { version: 1, state: 'complete', generation: pending.generation }, verify });
}

export function beginGuestLegacyEscrow(escrow:GuestLegacyEscrow,verify:()=>void):Promise<void> {
  try { if(!sameGuestActivationReceipt(decodeReceipt(escrow),escrow)) throw failure(); }
  catch { return Promise.reject(failure()); }
  return changeReceipt({expected:null,next:escrow,verify,verifyOnSuccess:true});
}
export function prepareGuestLegacyEscrowActivation(escrow:GuestLegacyEscrow,activationDigest:string,verify:()=>void):Promise<void> {
  if (!isDigest(activationDigest)) return Promise.reject(failure());
  const next:PendingGuestLegacyEscrow={...escrow,state:'escrow-pending',activationDigest};
  return changeReceipt({expected:escrow,next,verify,verifyOnSuccess:true});
}
export function completeGuestLegacyEscrow(escrow:PendingGuestLegacyEscrow,verify:()=>void):Promise<void> {
  return changeReceipt({expected:escrow,next:{version:1,state:'complete',generation:escrow.generation},verify,verifyOnSuccess:true});
}
