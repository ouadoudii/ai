import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginGuestActivation, completeGuestActivation, decodeGuestActivationPointer, decodeGuestActivationScope,
  guestActivationDigest, guestActivationPointer, guestActivationScope, GuestActivationReceiptFailure,
  readGuestActivationReceipt, type PendingGuestActivation } from '../../../src/auth/guestActivationReceipt';
import { installGuestActivationReceiptFixture } from './guestActivationReceiptFixture';

const generation = 'activation-v1:e0f0b070-4bd0-4fa2-a73e-96f2ad58bc60';
let db: ReturnType<typeof installGuestActivationReceiptFixture>;
const pending = (digest = 'a'.repeat(64)): PendingGuestActivation => ({version:1,state:'pending',generation,digest});
beforeEach(() => { db = installGuestActivationReceiptFixture(); });
afterEach(() => vi.unstubAllGlobals());

describe('guest activation witness', () => {
  it('creates a pending witness then atomically completes it without retaining the digest', async () => {
    expect(await readGuestActivationReceipt()).toBeNull();
    const verify = vi.fn();
    await beginGuestActivation(pending(), verify);
    expect(await readGuestActivationReceipt()).toEqual(pending());
    expect(verify).toHaveBeenCalledOnce();
    await completeGuestActivation(pending(), verify);
    expect(await readGuestActivationReceipt()).toEqual({version:1,state:'complete',generation});
    expect(verify).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(db.record)).not.toContain('digest');
  });
  it('distinguishes malformed explicitly stored undefined from true absence in one transaction',async()=>{
    expect(await readGuestActivationReceipt()).toBeNull();db.storedUndefined=true;
    await expect(readGuestActivationReceipt()).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    await expect(beginGuestActivation(pending(),()=>{})).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.storedUndefined).toBe(true);expect(db.record).toBeUndefined();
  });
  it('rejects stale/foreign or malformed records without replacing them', async () => {
    db.record = {...pending(), extra: 'SECRET'};
    const before = db.record;
    await expect(readGuestActivationReceipt()).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    await expect(beginGuestActivation(pending(), () => {})).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.record).toEqual(before);
    db.record = pending('b'.repeat(64));
    await expect(completeGuestActivation(pending(), () => {})).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.record).toEqual(pending('b'.repeat(64)));
  });
  it.each(['pending','complete'])('blocks %s write transaction abort or silent no-op, preserving the old witness', async state => {
    if (state === 'complete') await beginGuestActivation(pending(), () => {});
    const before = db.record;
    const change = () => state === 'pending' ? beginGuestActivation(pending(), () => {}) : completeGuestActivation(pending(), () => {});
    db.abortWrite = state;
    await expect(change()).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.record).toEqual(before);
    db.abortWrite = null; db.noopWrite = state;
    await expect(change()).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.record).toEqual(before);
  });
  it('does not claim completion if confirmed write readback fails, even when durable', async () => {
    await beginGuestActivation(pending(), () => {});
    db.denyReadback = 'complete';
    await expect(completeGuestActivation(pending(), () => {})).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.record).toEqual({version:1,state:'complete',generation});
  });
  it('does not write if liveness/proof fails in the readwrite transaction', async () => {
    const error = new Error('synthetic cancellation');
    await expect(beginGuestActivation(pending(), () => { throw error; })).rejects.toBe(error);
    expect(db.record).toBeUndefined();
    await beginGuestActivation(pending(), () => {});
    await expect(completeGuestActivation(pending(), () => { throw error; })).rejects.toBe(error);
    expect(db.record).toEqual(pending());
  });
  it.each(['denied','blocked'] as const)('fails closed on %s open', async failure => {
    db[failure] = true;
    await expect(readGuestActivationReceipt()).rejects.toBeInstanceOf(GuestActivationReceiptFailure);
    expect(db.record).toBeUndefined();
  });
  it('requires exact pointer and physical scope bytes; old ordinary guest parser cannot accept the marker', () => {
    const pointer = guestActivationPointer(generation), scope = guestActivationScope(generation);
    expect(decodeGuestActivationPointer(pointer)).toBe(generation);
    expect(decodeGuestActivationScope(scope)).toBe(generation);
    expect(['guest','account','locked-account','choice','blocked']).not.toContain(JSON.parse(scope).mode);
    for (const raw of [pointer+' ',scope,JSON.stringify({version:1,generation:generation.slice(14)}),JSON.stringify({version:1,generation,raw:'SECRET'})])
      expect(() => decodeGuestActivationPointer(raw)).toThrow(GuestActivationReceiptFailure);
    for (const raw of [scope+' ',pointer,JSON.stringify({generation,mode:'guest',accountId:null})])
      expect(() => decodeGuestActivationScope(raw)).toThrow(GuestActivationReceiptFailure);
  });
  it('binds ordered raw strings and nulls without collisions from parsed representations', async () => {
    const base = [null, '', '[]', '[  ]', '[{"n":9007199254740993}]', '\ud800'];
    const hash = await guestActivationDigest(base);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(await guestActivationDigest([...base])).toBe(hash);
    for (const variant of [[...base].reverse(), ['', '', ...base.slice(2)], [...base.slice(0,4),'[{"n":9007199254740992}]','\ud800'], [...base.slice(0,-1),'\ufffd']])
      expect(await guestActivationDigest(variant)).not.toBe(hash);
  });
});
