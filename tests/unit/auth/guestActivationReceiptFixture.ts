import { webcrypto } from 'node:crypto';
import { vi } from 'vitest';
import { GUEST_ACTIVATION_DB, GUEST_ACTIVATION_RECORD, GUEST_ACTIVATION_STORE } from '../../../src/auth/guestActivationReceipt';

// A deliberately small transaction fake, not a production fallback. The real
// browser suite exercises native IDB. Writes become durable only on completion.
export function installGuestActivationReceiptFixture() {
  const state: {
    record: unknown; storedUndefined: boolean; denied: boolean; blocked: boolean; abortWrite: string | null;
    noopWrite: string | null; denyReadback: string | null; readDenied: boolean;
  } = { record: undefined, storedUndefined: false, denied: false, blocked: false, abortWrite: null, noopWrite: null, denyReadback: null, readDenied: false };
  type EventHandler = (() => void) | null;
  type Request = { result?: unknown; onsuccess: EventHandler; onerror: EventHandler };
  let created = false;
  const clone = (value: unknown) => structuredClone(value);
  function transaction(mode: IDBTransactionMode) {
    let pending = 0, finished = false, staged: unknown, hasStaged = false;
    const tx = {
      oncomplete: null as EventHandler, onabort: null as EventHandler, onerror: null as EventHandler,
      abort() { if (finished) throw new DOMException('transaction closed', 'InvalidStateError'); finished = true; queueMicrotask(() => tx.onabort?.()); },
      objectStore(name: string) {
        if (name !== GUEST_ACTIVATION_STORE) throw new Error('unexpected store');
        return {
          get(key: string) {
            if (key !== GUEST_ACTIVATION_RECORD) throw new Error('unexpected key');
            return request(() => {
              if (state.readDenied && mode === 'readonly') { state.readDenied = false; throw new Error('synthetic read denial'); }
              return clone(hasStaged ? staged : state.record);
            });
          },
          getKey(key: string) {
            if (key !== GUEST_ACTIVATION_RECORD) throw new Error('unexpected key');
            return request(() => hasStaged || state.record !== undefined || state.storedUndefined ? key : undefined);
          },
          put(value: { state: string }, key: string) {
            if (mode !== 'readwrite' || key !== GUEST_ACTIVATION_RECORD) throw new Error('invalid write');
            return request(() => {
              if (state.noopWrite !== value.state) { staged = clone(value); hasStaged = true; }
              return key;
            });
          },
        };
      },
    };
    function request(operation: () => unknown): Request {
      if (finished) throw new Error('closed transaction');
      pending++;
      const req: Request = { onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (finished) return;
        try { req.result = operation(); } catch { req.onerror?.(); if (!finished) tx.abort(); return; }
        pending--;
        req.onsuccess?.();
        queueMicrotask(() => {
          if (finished || pending) return;
          if (hasStaged && (staged as { state: string }).state === state.abortWrite) { tx.abort(); return; }
          finished = true;
          if (hasStaged) {
            state.record = staged;state.storedUndefined = false;
            if ((staged as { state: string }).state === state.denyReadback) state.readDenied = true;
          }
          tx.oncomplete?.();
        });
      });
      return req;
    }
    return tx;
  }
  function open(name: string, version: number) {
    if (name !== GUEST_ACTIVATION_DB || version !== 1 || state.denied) throw new Error('synthetic IDB denial');
    const db = {
      version: 1,
      objectStoreNames: { get length() { return created ? 1 : 0; }, contains(key: string) { return created && key === GUEST_ACTIVATION_STORE; } },
      createObjectStore(name: string) { if (name !== GUEST_ACTIVATION_STORE || created) throw new Error('invalid upgrade'); created = true; },
      transaction: (_name: string, mode: IDBTransactionMode) => transaction(mode),
      close() {}, onversionchange: null as EventHandler,
    };
    const req = { result: db, transaction: { abort() {} }, onupgradeneeded: null as EventHandler,
      onsuccess: null as EventHandler, onerror: null as EventHandler, onblocked: null as EventHandler };
    queueMicrotask(() => {
      if (state.blocked) { req.onblocked?.(); return; }
      if (!created) req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  }
  vi.stubGlobal('indexedDB', { open });
  vi.stubGlobal('crypto', webcrypto);
  return state;
}
