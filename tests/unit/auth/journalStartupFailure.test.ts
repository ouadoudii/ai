import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeScope, JournalConflict, JournalStartupFailure, JOURNAL_SCOPE_KEY, MODE_KEY } from '../../../src/auth/journalScope';
import { startupRecoveryCopy } from '../../../src/utils/startupRecoveryUi';

const raw = '[{"id":"local","title":"Synthetic journal","date":"2026-01-09","time":""}]';
const scope = (mode: string, accountId: string | null = null) => JSON.stringify({ generation: 'synthetic', mode, accountId });

let records: Map<string, string>;
beforeEach(() => {
  records = new Map([[MODE_KEY, 'guest'], ['nimmapp_moments_v2', raw], [JOURNAL_SCOPE_KEY, scope('guest')]]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
    removeItem: (key: string) => records.delete(key),
  });
  vi.stubGlobal('navigator', { locks: { request: (_name: string, _opts: unknown, task: () => unknown) => Promise.resolve().then(task) } });
});
afterEach(() => vi.unstubAllGlobals());

describe('startup gate failure classification', () => {
  it.each([
    {},
    { locks: { request: () => Promise.reject(new Error('SECRET_NATIVE_LOCK_REJECTION')) } },
    { locks: { request: () => { throw new Error('SECRET_SYNC_LOCK_REJECTION'); } } },
    { get locks() { throw new Error('SECRET_LOCK_GETTER'); } },
  ])('only classifies lock acquisition failures before entering callback', async navigator => {
    vi.stubGlobal('navigator', navigator);
    const before = [...records];
    const error = await initializeScope().catch(error => error);
    expect(error).toBeInstanceOf(JournalConflict);
    expect(error).toBeInstanceOf(JournalStartupFailure);
    expect(error.reason).toBe('lock-unavailable');
    expect(error.message).toBe('');
    expect([...records]).toEqual(before);
  });

  it('classifies a valid persisted blocked generation but never unlocks it', async () => {
    records.set(JOURNAL_SCOPE_KEY, scope('blocked'));
    // The verified blocked record is sufficient even with malformed identity.
    records.set('cary_auth_session_v1', '{unreadable');
    const before = [...records];
    for (let reload = 0; reload < 2; reload++) {
      await expect(initializeScope()).rejects.toMatchObject({ reason: 'blocked' });
      expect([...records]).toEqual(before);
    }
  });

  it.each([
    ['malformed blocked scope', scope('blocked','unexpected-account'), 'scope-invalid'],
    ['invalid JSON', '{bad-json', 'scope-invalid'],
    ['mismatched identity', scope('account','unexpected-account'), 'identity-conflict'],
  ])('does not imply a verified blocked generation or lock failure for %s', async (_label, payload, reason) => {
    records.set(JOURNAL_SCOPE_KEY, payload);
    const before = [...records];
    const error = await initializeScope().catch(error => error);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(JournalStartupFailure);
    expect(error.reason).toBe(reason);
    expect(error.message).toBe('');
    expect([...records]).toEqual(before);
  });

  it('preserves an internal storage failure rather than attributing it to the browser lock', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('synthetic storage error'); },
    });
    const error = await initializeScope().catch(error => error);
    expect(error).toBeInstanceOf(JournalStartupFailure);
    expect(error.reason).toBe('storage-unreadable');
    expect(error.message).toBe('');
  });

  it('preserves cancellation before the acquired lock callback can mutate storage',async()=>{
    const before=[...records];
    const error = await initializeScope(()=>false).catch(error=>error);
    expect(error).toBeInstanceOf(JournalConflict);
    expect(error).not.toBeInstanceOf(JournalStartupFailure);
    expect([...records]).toEqual(before);
  });
});

describe('startup recovery copy', () => {
  for (const language of ['en','ar'] as const) {
    it(`renders distinct actionable and non-sensitive ${language} copy from verified classes only`, () => {
      const lock = startupRecoveryCopy(language,new JournalStartupFailure('lock-unavailable'));
      const blocked = startupRecoveryCopy(language,new JournalStartupFailure('blocked'));
      const generic = startupRecoveryCopy(language,new Error('SECRET_ACCOUNT_ID_AND_TOKEN'));
      expect(new Set([lock.message,blocked.message,generic.message]).size).toBe(3);
      expect(startupRecoveryCopy(language,{reason:'blocked'})).toEqual(generic);
      expect(JSON.stringify(generic)).not.toContain('SECRET_ACCOUNT_ID_AND_TOKEN');
      expect(lock.preservation).toBe(blocked.preservation);
      expect(lock.reload).toBe(generic.reload);
      expect(blocked.message).toContain(language==='ar'?'إعادة تحميل الصفحة وحدها لا تزيل هذا الحظر':'Reloading alone does not unlock a blocked journal');
      expect(generic.preservation).toContain(language==='ar'?'لا تمسح بيانات المتصفح':'Do not clear browser data');
    });
  }
});
