import { assertScope, JournalConflict, SESSION_KEY, scopedJournal, validAccountCredential, type Scope } from './journalScope';

export type PersonalContextDomain = 'coach' | 'intro';
export const LEGACY_COACH_SESSION_KEY = 'moment.coach.session.v1';
export const LEGACY_INTRO_PROFILE_KEY = 'rhythm_intro_profile_v1';

// These namespaces deliberately never read, copy, or delete unowned v1 bytes.
// Account records survive verified same-owner reauthentication; guest records
// belong only to the generation which first created them.
export function personalContextKey(domain: PersonalContextDomain, scope: Scope): string {
  const prefix = domain === 'coach' ? 'moment.coach.session.v2:' : 'rhythm_intro_profile_v2:';
  if (!scope.generation) throw new JournalConflict();
  if (scope.mode === 'account' && scope.accountId) return prefix + 'account:' + encodeURIComponent(scope.accountId);
  if (scope.mode === 'guest' && scope.accountId === null) return prefix + 'guest:' + encodeURIComponent(scope.generation);
  throw new JournalConflict();
}

export function personalScopeCurrent(scope: Scope | undefined): scope is Scope {
  try {
    if (!scope) return false;
    personalContextKey('coach', scope);
    assertScope(scope);
    if(scope.mode==='account'&&!validAccountCredential(JSON.parse(localStorage.getItem(SESSION_KEY)??'null')))return false;
    return true;
  } catch { return false; }
}

export function requirePersonalScope(scope: Scope | undefined, guard: () => boolean = () => true): asserts scope is Scope {
  if (!guard() || !personalScopeCurrent(scope)) throw new JournalConflict();
}

// Only call these synchronous operations inside scopedJournal. They also
// verify scope themselves to reject stale generations, including old event
// handlers which could otherwise run before the browser storage event.
export function readPersonalContextLocked(domain: PersonalContextDomain, scope: Scope): unknown {
  requirePersonalScope(scope);
  const bytes = localStorage.getItem(personalContextKey(domain, scope));
  return bytes === null ? null : JSON.parse(bytes);
}

export function writePersonalContextLocked(domain: PersonalContextDomain, scope: Scope, value: unknown): void {
  requirePersonalScope(scope);
  const key = personalContextKey(domain, scope);
  const raw = JSON.stringify(value);
  localStorage.setItem(key, raw);
  if (localStorage.getItem(key) !== raw) throw new JournalConflict();
  requirePersonalScope(scope);
}

export function withPersonalContext<T>(scope: Scope | undefined, guard: () => boolean, task: (current: Scope) => T): Promise<T> {
  return scopedJournal(scope, () => {
    requirePersonalScope(scope, guard);
    return task(scope);
  });
}
