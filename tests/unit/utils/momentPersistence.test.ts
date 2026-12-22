import { describe, expect, it } from 'vitest';
import { CHECK_INS_STORAGE_KEY, MOMENTS_STORAGE_KEY, getMomentPersistenceMessage, persistCheckIn, persistMoments } from '../../../src/utils/momentPersistence';

describe('moment persistence', () => {
  it('reports success only after durable storage accepts the snapshot', () => {
    const writes: string[] = [];
    const storage = { setItem: (_key: string, value: string) => writes.push(value) };
    const result = persistMoments([] as any, storage);
    expect(result).toEqual({ ok: true });
    expect(writes).toEqual(['[]']);
  });

  it('surfaces quota exhaustion instead of silently succeeding', () => {
    const storage = { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); } };
    const result = persistMoments([] as any, storage);
    expect(result.ok).toBe(false);
    if (result.ok === false) expect(result.reason).toBe('quota');
  });

  it('provides actionable localized recovery copy', () => {
    expect(getMomentPersistenceMessage('de', 'quota')).toContain('nicht dauerhaft gespeichert');
    expect(getMomentPersistenceMessage('fr', 'quota')).toContain('pas encore enregistré');
    expect(getMomentPersistenceMessage('ar', 'quota')).toContain('لم يتم حفظ');
    expect(getMomentPersistenceMessage('en', 'quota')).toContain('not saved permanently');
  });
});

describe('regular check-in persistence', () => {
  function storageWithFailure(failedKey: string, initialCheckIns: string | null) {
    const entries = new Map<string, string>([[MOMENTS_STORAGE_KEY, 'old meals']]);
    if (initialCheckIns !== null) entries.set(CHECK_INS_STORAGE_KEY, initialCheckIns);
    const storage = {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === failedKey) throw new DOMException('fixture quota', 'QuotaExceededError');
        entries.set(key, value);
      },
      removeItem: (key: string) => { entries.delete(key); },
    };
    return { entries, storage };
  }

  it('does not save a derived meal when the check-in write fails', () => {
    const { entries, storage } = storageWithFailure(CHECK_INS_STORAGE_KEY, 'old check-ins');
    expect(persistCheckIn([], [], storage)).toMatchObject({ ok: false, reason: 'quota' });
    expect([...entries.values()]).toEqual(['old meals', 'old check-ins']);
  });

  it.each(['old check-ins', null])('restores the previous check-in (%s) if the companion meal write fails', (previous) => {
    const { storage } = storageWithFailure(MOMENTS_STORAGE_KEY, previous);
    expect(persistCheckIn([], [], storage)).toMatchObject({ ok: false, reason: 'quota' });
    expect(storage.getItem(CHECK_INS_STORAGE_KEY)).toBe(previous);
    expect(storage.getItem(MOMENTS_STORAGE_KEY)).toBe('old meals');
  });

  it.each(['old check-ins', null])('reports possible partial storage when restoring the previous check-in (%s) also fails', (previous) => {
    const { entries, storage } = storageWithFailure(MOMENTS_STORAGE_KEY, previous);
    const rollbackError = new DOMException('storage is unavailable', 'SecurityError');
    const setItem = storage.setItem;
    let checkInWrites = 0;
    storage.setItem = (key, value) => {
      if (key === CHECK_INS_STORAGE_KEY && ++checkInWrites > 1) throw rollbackError;
      setItem(key, value);
    };
    storage.removeItem = () => { throw rollbackError; };

    expect(persistCheckIn([], [], storage)).toMatchObject({
      ok: false,
      reason: 'partial',
      error: expect.objectContaining({ name: 'QuotaExceededError' }),
      rollbackError,
    });
    expect(entries.get(CHECK_INS_STORAGE_KEY)).toBe('[]');
    expect(entries.get(MOMENTS_STORAGE_KEY)).toBe('old meals');
  });

  it('describes a possible partial save separately in every supported locale', () => {
    for (const language of ['ar', 'de', 'en', 'fr']) {
      const partial = getMomentPersistenceMessage(language, 'partial');
      expect(partial).toBeTruthy();
      expect(partial).not.toBe(getMomentPersistenceMessage(language, 'storage'));
      expect(partial).not.toBe(getMomentPersistenceMessage(language, 'quota'));
    }
    expect(getMomentPersistenceMessage('en', 'partial')).toContain('partially saved');
  });

  it('does not rewrite meals for a check-in with no meal changes', () => {
    const { storage } = storageWithFailure(MOMENTS_STORAGE_KEY, null);
    expect(persistCheckIn([], undefined, storage)).toEqual({ ok: true });
    expect(storage.getItem(CHECK_INS_STORAGE_KEY)).toBe('[]');
    expect(storage.getItem(MOMENTS_STORAGE_KEY)).toBe('old meals');
  });
});
