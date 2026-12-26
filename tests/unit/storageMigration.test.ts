import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPersistedCheckIns, loadPersistedMoments, migrateLegacyStorage } from '../../src/storageMigration';

const MOMENTS_KEY = 'nimmapp_moments_v2';
const CHECKINS_KEY = 'nimmapp_checkins_v2';
const MIGRATION_KEY = 'cary_storage_schema_v3';

const createLocalStorage = (): Storage => {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, String(value)); },
  };
};

describe('persisted storage validation', () => {
  beforeEach(() => vi.stubGlobal('localStorage', createLocalStorage()));

  it('removes structurally invalid containers even after schema migration completed', () => {
    localStorage.setItem(MIGRATION_KEY, 'done');
    localStorage.setItem(MOMENTS_KEY, JSON.stringify({ unexpected: 'object' }));
    localStorage.setItem(CHECKINS_KEY, 'null');

    migrateLegacyStorage();

    expect(localStorage.getItem(MOMENTS_KEY)).toBeNull();
    expect(localStorage.getItem(CHECKINS_KEY)).toBeNull();
    expect(localStorage.getItem(MIGRATION_KEY)).toBe('done');
  });

  it('runtime loaders reject valid JSON with invalid container shapes', () => {
    localStorage.setItem(MOMENTS_KEY, JSON.stringify({ unexpected: 'object' }));
    localStorage.setItem(CHECKINS_KEY, 'null');

    expect(loadPersistedMoments()).toEqual([]);
    expect(loadPersistedCheckIns()).toEqual([]);
  });

  it('preserves both malformed optional tags and competing valid meals during legacy source-link migration', () => {
    const malformed = { id: 'legacy-a', title: 'Soup', date: '2026-09-19', time: '12:00', category: 'lunch', createdAt: 123, tags: [null, { source: 'opaque' }] };
    const normal = { ...malformed, id: 'legacy-b', tags: [] };
    const check = { id: 'check-unique', date: malformed.date, time: malformed.time, timeOfDay: 'midday', createdAt: 123, food: { mealTitle: 'Soup', category: 'lunch' }, wellbeing: {} };
    const raw = JSON.stringify([malformed, normal], null, 2);
    const rawChecks = JSON.stringify([check], null, 2);
    localStorage.setItem(MOMENTS_KEY, raw);
    localStorage.setItem(CHECKINS_KEY, rawChecks);
    expect(migrateLegacyStorage()).toBe(true);
    expect(localStorage.getItem(MIGRATION_KEY)).toBe('done');
    expect(localStorage.getItem(MOMENTS_KEY)).toBe(raw);
    expect(localStorage.getItem(CHECKINS_KEY)).toBe(rawChecks);
    expect(loadPersistedMoments()).toEqual([malformed, normal]);
    expect(migrateLegacyStorage()).toBe(true);
    expect(localStorage.getItem(MOMENTS_KEY)).toBe(raw);
  });

  it('legacy migration leaves duplicate valid and malformed IDs with different metadata byte-exact', () => {
    const valid = { id: 'duplicate', title: 'Soup', date: '2026-09-19', time: '12:00', category: 'lunch', createdAt: 123, tags: [] };
    const malformed = { ...valid, title: 'Other meal', date: '2026-09-18', createdAt: 456, tags: { opaque: 'source' } };
    const check = { id: 'check-unique', date: valid.date, time: valid.time, timeOfDay: 'midday', createdAt: valid.createdAt, food: { mealTitle: valid.title, category: valid.category }, wellbeing: {} };
    const raw = '[ ' + JSON.stringify(valid) + ', ' + JSON.stringify(malformed) + ' ]';
    localStorage.setItem(MOMENTS_KEY, raw);
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([check]));
    expect(migrateLegacyStorage()).toBe(true);
    expect(localStorage.getItem(MOMENTS_KEY)).toBe(raw);
    expect(loadPersistedMoments()).toEqual([valid,malformed]);
  });

  it('runtime loaders filter malformed records but preserve valid history', () => {
    const moment = { id: 'meal-1', title: 'Soup', date: '2026-09-19', time: '12:00' };
    const checkIn = { id: 'check-1', date: '2026-09-19', time: '08:00', timeOfDay: 'morning', wellbeing: { energyLevel: 4, mood: 'satisfied' } };
    localStorage.setItem(MOMENTS_KEY, JSON.stringify([moment, null, { id: 'broken' }]));
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([checkIn, {}]));

    expect(loadPersistedMoments()).toEqual([moment]);
    expect(loadPersistedCheckIns()).toEqual([checkIn]);
  });

  it('preserves imported check-ins without a valid clock time through migration and runtime hydration', () => {
    const legacy = [
      { id: 'no-time', date: '2026-09-19', timeOfDay: 'morning', createdAt: 1, sleep: { durationHours: 5 } },
      { id: 'bad-time', date: '2026-09-19', time: 12, timeOfDay: 'morning', createdAt: null, wellbeing: { energyLevel: 3 } },
    ];
    localStorage.setItem(MIGRATION_KEY, 'done');
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([...legacy, { id: 'invalid' }]));

    migrateLegacyStorage();

    expect(loadPersistedCheckIns()).toEqual(legacy);
    expect(JSON.parse(localStorage.getItem(CHECKINS_KEY) || '[]')).toEqual(legacy);
  });

  it('startup migrates a valid legacy record when the current payload is corrupt; runtime does not re-import legacy', () => {
    const legacyMoment = { id: 'legacy-meal', title: 'Couscous', date: '2026-09-19', time: '13:00' };
    localStorage.setItem(MOMENTS_KEY, '{}');
    localStorage.setItem('food_journey_moments_v1', JSON.stringify([legacyMoment]));

    expect(loadPersistedMoments()).toEqual([]);
    expect(migrateLegacyStorage(true)).toBe(true);
    expect(loadPersistedMoments()).toEqual([legacyMoment]);
    localStorage.setItem('nimmapp_moments_v1', JSON.stringify([{...legacyMoment,id:'old-tab'}]));
    expect(migrateLegacyStorage(false)).toBe(true);
    expect(loadPersistedMoments()).toEqual([legacyMoment]);
  });

  it('preserves valid entries while dropping malformed entries after migration', () => {
    localStorage.setItem(MIGRATION_KEY, 'done');
    localStorage.setItem(MOMENTS_KEY, JSON.stringify([
      { id: 'meal-1', title: 'Soup', date: '2026-09-19', time: '12:00' },
      null,
      { id: 'broken' },
    ]));
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([
      { id: 'check-1', date: '2026-09-19', time: '08:00', timeOfDay: 'morning', wellbeing: { energyLevel: 4, mood: 'satisfied' } },
      {},
    ]));

    migrateLegacyStorage();

    expect(JSON.parse(localStorage.getItem(MOMENTS_KEY) || '[]')).toEqual([
      { id: 'meal-1', title: 'Soup', date: '2026-09-19', time: '12:00' },
    ]);
    expect(JSON.parse(localStorage.getItem(CHECKINS_KEY) || '[]')).toEqual([
      { id: 'check-1', date: '2026-09-19', time: '08:00', timeOfDay: 'morning', wellbeing: { energyLevel: 4, mood: 'satisfied' } },
    ]);
  });

  it('keeps a sleep-only morning entry alongside a newer wellbeing-only midday entry', () => {
    const midday = {
      id: 'context-midday', date: '2026-10-29', time: '13:00', timeOfDay: 'midday',
      wellbeing: { energyLevel: 4 }, createdAt: 2,
    };
    const morning = {
      id: 'context-sleep', date: '2026-10-29', time: '08:00', timeOfDay: 'morning',
      sleep: { durationHours: 5, wakeFeeling: 'refreshed' }, createdAt: 1,
    };
    localStorage.setItem(MIGRATION_KEY, 'done');
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([midday, morning]));

    migrateLegacyStorage();

    expect(loadPersistedCheckIns()).toEqual([midday, morning]);
    expect(JSON.parse(localStorage.getItem(CHECKINS_KEY) || '[]')).toEqual([midday, morning]);
    // A second startup must not silently delete either valid partial entry.
    migrateLegacyStorage();
    expect(loadPersistedCheckIns()).toEqual([midday, morning]);
  });

  it('accepts food-only check-ins but rejects records without any check-in section', () => {
    const foodOnly = {
      id: 'food-only', date: '2026-10-29', time: '12:00', timeOfDay: 'midday',
      food: { mealTitle: 'حريرة', category: 'lunch' },
    };
    const empty = { id: 'empty', date: '2026-10-29', time: '12:00', timeOfDay: 'midday' };
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([foodOnly, empty]));

    expect(loadPersistedCheckIns()).toEqual([foodOnly]);
    migrateLegacyStorage();
    expect(loadPersistedCheckIns()).toEqual([foodOnly]);
  });

  it('preserves legitimate sparse voice-only check-ins', () => {
    const voiceOnly = {
      id: 'voice-midday',
      date: '2026-09-19',
      time: '13:15',
      timeOfDay: 'midday',
      food: { mealTitle: 'كسكس بالخضرة', category: 'lunch' },
      wellbeing: { voiceTranscription: 'فالغدا كليت كسكس بالخضرة وكنت جوعان' },
      createdAt: 1,
    };
    localStorage.setItem(MIGRATION_KEY, 'done');
    localStorage.setItem(CHECKINS_KEY, JSON.stringify([voiceOnly]));

    migrateLegacyStorage();

    expect(JSON.parse(localStorage.getItem(CHECKINS_KEY) || '[]')).toEqual([voiceOnly]);
  });
});

describe('legacy migration data safety', () => {
  const legacyKey = 'food_journey_moments_v1';
  const meal = { id: 'legacy', title: 'كسكس Couscous', date: '2026-10-12', time: '12:00' };
  beforeEach(() => vi.stubGlobal('localStorage', createLocalStorage()));

  it('copies legacy meals and sparse check-ins before removing their source', () => {
    const checkIn = { id: 'check', date: '2026-10-12', time: '12:00', timeOfDay: 'midday', wellbeing: {} };
    localStorage.setItem(legacyKey, JSON.stringify([meal]));
    localStorage.setItem('getyourcoach_checkins_v1', JSON.stringify([checkIn]));
    migrateLegacyStorage();
    expect(loadPersistedMoments()).toEqual([meal]);
    expect(loadPersistedCheckIns()).toEqual([checkIn]);
    migrateLegacyStorage();
    expect(loadPersistedMoments()).toEqual([meal]);
  });

  it('merges distinct legacy records without overwriting newer same-id edits', () => {
    const updated = { ...meal, title: 'Edited meal' };
    const older = { ...meal, id: 'older' };
    localStorage.setItem(MOMENTS_KEY, JSON.stringify([updated]));
    localStorage.setItem(legacyKey, JSON.stringify([meal, older]));
    migrateLegacyStorage();
    expect(loadPersistedMoments()).toEqual([updated, older]);
  });

  it('keeps source and migration pending when destination persistence fails', () => {
    const raw = JSON.stringify([meal]);
    localStorage.setItem(legacyKey, raw);
    const setItem = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === MOMENTS_KEY) throw new Error('quota exceeded');
      setItem(key, value);
    });
    migrateLegacyStorage();
    expect(localStorage.getItem(legacyKey)).toBe(raw);
    expect(localStorage.getItem(MIGRATION_KEY)).not.toBe('done');
  });

  it('does not delete current history when sanitization cannot be persisted', () => {
    const raw = JSON.stringify([meal, null]);
    localStorage.setItem(MOMENTS_KEY, raw);
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('quota exceeded'); });
    migrateLegacyStorage();
    expect(localStorage.getItem(MOMENTS_KEY)).toBe(raw);
    expect(loadPersistedMoments()).toEqual([meal]);
  });

  it('keeps malformed legacy data recoverable without marking migration done', () => {
    localStorage.setItem(legacyKey, '{broken');
    migrateLegacyStorage();
    expect(localStorage.getItem(legacyKey)).toBe('{broken');
    expect(localStorage.getItem(MIGRATION_KEY)).not.toBe('done');
  });
});
