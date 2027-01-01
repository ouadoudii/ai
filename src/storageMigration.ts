import type { DailyCheckIn, FoodMoment } from './types';
import { linkLegacyCheckInMeals } from './utils/legacyCheckInMealLinks';

const MOMENTS_KEY = 'nimmapp_moments_v2';
const CHECKINS_KEY = 'nimmapp_checkins_v2';
const LEGACY_MOMENTS_KEY = 'food_journey_moments_v1';
const PRE_SCOPE_MOMENTS_KEY = 'nimmapp_moments_v1';
const LEGACY_CHECKINS_KEY = 'getyourcoach_checkins_v1';
const PRE_SCOPE_CHECKINS_KEY = 'nimmapp_checkins_v1';
const MIGRATION_KEY = 'cary_storage_schema_v3';

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function validMoment(value: unknown): value is FoodMoment {
  if (!isObject(value)) return false;
  return typeof value.id === 'string' && typeof value.title === 'string' && typeof value.date === 'string' && typeof value.time === 'string';
}

export function validCheckIn(value: unknown): value is DailyCheckIn {
  if (!isObject(value)) return false;
  // Legacy check-ins may lack a clock time or contain a malformed one.
  // Keep otherwise valid journal entries: downstream views treat unknown time as unknown.
  if (typeof value.id !== 'string' || typeof value.date !== 'string') return false;
  if (!['morning', 'midday', 'evening'].includes(String(value.timeOfDay))) return false;
  // A check-in can contain sleep, food or wellbeing independently. Reject empty
  // or malformed records, but never erase a legitimate sleep-only morning entry
  // just because its wellbeing section was intentionally left unanswered.
  return isObject(value.wellbeing) || isObject(value.sleep) || isObject(value.food);
}

function readValidatedArray<T>(keys: string[], validator: (value: unknown) => value is T): T[] {
  for (const key of keys) {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      return parsed.filter(validator);
    } catch {
      // Try the legacy fallback before giving up. App hydration must never trust
      // syntactically or structurally invalid persisted state.
    }
  }
  return [];
}

export function loadPersistedMoments(): FoodMoment[] {
  return readValidatedArray([MOMENTS_KEY], validMoment);
}

export function loadPersistedCheckIns(): DailyCheckIn[] {
  return readValidatedArray([CHECKINS_KEY], validCheckIn);
}

function sanitizeArrayStorage(key: string, validator: (value: unknown) => boolean) {
  const raw = localStorage.getItem(key);
  if (!raw) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    localStorage.removeItem(key);
    return;
  }
  if (!Array.isArray(parsed)) {
    localStorage.removeItem(key);
    return;
  }
  const valid = parsed.filter(validator);
  if (valid.length !== parsed.length) {
    // A failed write must never be mistaken for malformed JSON and delete history.
    if (valid.length) localStorage.setItem(key, JSON.stringify(valid));
    else localStorage.removeItem(key);
  }
}

function transferLegacyRecords<T extends { id: string }>(
  sourceKey: string, targetKey: string, validator: (value: unknown) => value is T,
) {
  const source = localStorage.getItem(sourceKey);
  if (source === null) return;
  const parsed: unknown = JSON.parse(source);
  // Retain unrecognized source data for recovery instead of silently discarding it.
  if (!Array.isArray(parsed) || !parsed.every(validator)) {
    throw new Error('Legacy history needs recovery');
  }
  const current = readValidatedArray([targetKey], validator);
  const knownIds = new Set(current.map(record => record.id));
  for (const record of parsed as T[]) {
    if (!knownIds.has(record.id)) {
      current.push(record);
      knownIds.add(record.id);
    }
  }
  const serialized = JSON.stringify(current);
  localStorage.setItem(targetKey, serialized);
  if (localStorage.getItem(targetKey) !== serialized) {
    throw new Error('Legacy history write could not be verified');
  }
  localStorage.removeItem(sourceKey);
}

function linkPersistedLegacyCheckInMeals() {
  const rawMoments = localStorage.getItem(MOMENTS_KEY);
  const rawCheckIns = localStorage.getItem(CHECKINS_KEY);
  if (!rawMoments || !rawCheckIns) return;
  const moments = JSON.parse(rawMoments) as FoodMoment[];
  const checkIns = JSON.parse(rawCheckIns) as DailyCheckIn[];
  const linked = linkLegacyCheckInMeals(moments, checkIns);
  if (linked !== moments) localStorage.setItem(MOMENTS_KEY, JSON.stringify(linked));
}

export function migrateLegacyStorage(includeUnscoped = true): boolean {
  try {
    // Persisted state is untrusted input. Validate it on every startup, not only
    // during a one-time schema migration: browser extensions, interrupted writes,
    // older builds or manual storage edits can corrupt it after migration completed.
    sanitizeArrayStorage(MOMENTS_KEY, validMoment);
    sanitizeArrayStorage(CHECKINS_KEY, validCheckIn);

    if (includeUnscoped) {
      // The former current v1 arrays were previously sanitized on every boot.
      // Import them only before a scope exists; later writes from old tabs
      // are completely outside the new journal namespace.
      // A malformed former journal remains recoverable exactly as stored:
      // transferLegacyRecords refuses it before marking a new scope active.
      transferLegacyRecords(PRE_SCOPE_MOMENTS_KEY, MOMENTS_KEY, validMoment);
      transferLegacyRecords(PRE_SCOPE_CHECKINS_KEY, CHECKINS_KEY, validCheckIn);
      transferLegacyRecords(LEGACY_MOMENTS_KEY, MOMENTS_KEY, validMoment);
      transferLegacyRecords(LEGACY_CHECKINS_KEY, CHECKINS_KEY, validCheckIn);
    }
    if (localStorage.getItem(MIGRATION_KEY) === 'done') return true;
    linkPersistedLegacyCheckInMeals();
    localStorage.setItem(MIGRATION_KEY, 'done');
    return true;
  } catch {
    // Preserve recoverable source data; never mark an incomplete migration as done.
    return false;
  }
}

/** Only unscoped, explicitly proven guest startup uses this stricter path.
 * Never activate with unrecognized legacy bytes, an incomplete copy or an
 * ambiguous ownership proof. Existing scoped migration stays unchanged. */
export type LegacyGuestMigrationReason =
  'storage-unreadable' | 'storage-changed' | 'legacy-source-invalid' |
  'legacy-target-invalid' | 'legacy-id-conflict' | 'legacy-copy-unverified' |
  'legacy-removal-unverified' | 'legacy-finalization-unverified';

export class LegacyGuestMigrationFailure extends Error {
  constructor(readonly reason: LegacyGuestMigrationReason) { super(); }
}

function legacyFailure(reason: LegacyGuestMigrationReason): never {
  throw new LegacyGuestMigrationFailure(reason);
}

function legacyRead(key: string): string | null {
  try { return localStorage.getItem(key); }
  catch { return legacyFailure('storage-unreadable'); }
}

// Compare the raw representation without insignificant JSON whitespace.
// Parsing alone loses oversized numeric lexemes and duplicate property names.
// A generated JSON.stringify payload round-trips exactly; an opaque or
// ambiguous representation must remain untouched, even if its parsed shape
// happens to satisfy the journal validator.
function compactJsonWhitespace(raw: string): string {
  let quoted = false, escaped = false, compact = '';
  for (const char of raw) {
    if (quoted) {
      compact += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') {
      quoted = true;
      compact += char;
    } else if (char !== ' ' && char !== '\t' && char !== '\n' && char !== '\r') compact += char;
  }
  return compact;
}

type LegacyRow = { id: string };
function parseLegacyRows<T extends LegacyRow>(
  raw: string | null, valid: (row: unknown) => row is T,
  reason: 'legacy-source-invalid' | 'legacy-target-invalid',
): T[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(valid) ||
        compactJsonWhitespace(raw) !== JSON.stringify(parsed)) return legacyFailure(reason);
    return parsed;
  } catch { return legacyFailure(reason); }
}

type LegacyTransfer = { source: string; target: string; serialized: string };

/** Precompute all transfers before the first write. An identical ID on a
 * verified already-copied target is idempotent; conflicting bytes are not. */
function planLegacyTransfers<T extends LegacyRow>(
  expected: Map<string, string | null>, target: string, sources: readonly string[],
  valid: (row: unknown) => row is T,
): { transfers: LegacyTransfer[]; finalRows: T[] } {
  const merged = parseLegacyRows(expected.get(target)!, valid, 'legacy-target-invalid');
  const seen = new Map<string, string>();
  for (const row of merged) {
    const bytes = JSON.stringify(row);
    if (seen.has(row.id) && seen.get(row.id) !== bytes) legacyFailure('legacy-id-conflict');
    seen.set(row.id, bytes);
  }
  const transfers: LegacyTransfer[] = [];
  let current = expected.get(target)!;
  for (const source of sources) {
    const raw = expected.get(source)!;
    if (raw === null) continue;
    const rows = parseLegacyRows(raw, valid, 'legacy-source-invalid');
    let appended = false;
    for (const row of rows) {
      const bytes = JSON.stringify(row);
      if (seen.has(row.id)) {
        if (seen.get(row.id) !== bytes) legacyFailure('legacy-id-conflict');
      } else {
        seen.set(row.id, bytes);
        merged.push(row);
        appended = true;
      }
    }
    // Preserve exact target bytes for an already-copied retry. Even an empty
    // legacy array requires an established, verified target before removal.
    current = appended || current === null ? JSON.stringify(merged) : current;
    transfers.push({ source, target, serialized: current });
  }
  return { transfers, finalRows: merged };
}

export const GUEST_MIGRATION_PROOF_KEYS = [MOMENTS_KEY, CHECKINS_KEY, PRE_SCOPE_MOMENTS_KEY, PRE_SCOPE_CHECKINS_KEY,
  LEGACY_MOMENTS_KEY, LEGACY_CHECKINS_KEY, MIGRATION_KEY] as const;

/** Separate read-only preflight from migration writes so the caller can
 * inspect the independent activation witness before consuming any source. */
export function prepareUnscopedGuestStorage(verifyGuest: () => void): { material: boolean; apply: () => () => void } {
  const keys = GUEST_MIGRATION_PROOF_KEYS;
  verifyGuest();
  const expected = new Map<string, string | null>(keys.map(key => [key, legacyRead(key)]));
  const material = [...expected.values()].some(raw => raw !== null);
  const assertUnchanged = () => {
    verifyGuest();
    for (const [key, raw] of expected) if (legacyRead(key) !== raw) legacyFailure('storage-changed');
    verifyGuest();
  };
  // No irreversible operation may precede successful parsing of every source
  // and target, including a later V1 key or a conflicted duplicate.
  const meals = planLegacyTransfers(expected, MOMENTS_KEY, [PRE_SCOPE_MOMENTS_KEY, LEGACY_MOMENTS_KEY], validMoment);
  const checks = planLegacyTransfers(expected, CHECKINS_KEY, [PRE_SCOPE_CHECKINS_KEY, LEGACY_CHECKINS_KEY], validCheckIn);
  // Keep the historical transfer order. Linking occurs only after all V1
  // sources have been verified absent, so a failed removal can retry an
  // identical copied target without an intervening tag rewrite.
  const transfers = [...meals.transfers, ...checks.transfers].sort((a,b) =>
    (keys as readonly string[]).indexOf(a.source) - (keys as readonly string[]).indexOf(b.source));
  const writeVerified = (key: string, raw: string, reason: 'legacy-copy-unverified' | 'legacy-finalization-unverified') => {
    assertUnchanged();
    try { localStorage.setItem(key, raw); }
    catch { return legacyFailure(reason); }
    if (legacyRead(key) !== raw) legacyFailure(reason);
    expected.set(key, raw);
    assertUnchanged();
  };
  return { material, apply: () => {
    assertUnchanged();
    for (const {source,target,serialized} of transfers) {
      if (expected.get(target) !== serialized) writeVerified(target, serialized, 'legacy-copy-unverified');
      assertUnchanged();
      // Some storage adapters commit the removal and then throw. Accept only
      // exact absence plus the complete expected target, source and ownership
      // proof. A failed/no-op removal leaves the source recoverable and blocks.
      try { localStorage.removeItem(source); }
      catch { /* inspect exact outcome below; never delete again here */ }
      if (legacyRead(source) !== null) legacyFailure('legacy-removal-unverified');
      expected.set(source, null);
      assertUnchanged();
    }
    if (expected.get(MIGRATION_KEY) !== 'done') {
      const linked = linkLegacyCheckInMeals(meals.finalRows, checks.finalRows);
      if (linked !== meals.finalRows) writeVerified(MOMENTS_KEY, JSON.stringify(linked), 'legacy-finalization-unverified');
      writeVerified(MIGRATION_KEY, 'done', 'legacy-finalization-unverified');
    }
    assertUnchanged();
    return assertUnchanged;
  } };
}
