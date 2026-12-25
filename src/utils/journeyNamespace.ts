/** Scoped journals are isolated by the verified owner. Account quick records
 * also need immutable revision IDs: cloud tombstones permanently win by ID. */
export type JourneyNamespace = 'guest' | 'account';
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
export function isAccountRevisionId(id: string, prefix: string): boolean {
  return id.startsWith(`${prefix}:`) && new RegExp(`^${uuid}$`).test(id.slice(prefix.length + 1));
}
export function accountRevisionId(prefix: string): string {
  // No fallback which could reuse a tombstoned identity after reload.
  const id = `${prefix}:${globalThis.crypto.randomUUID()}`;
  if (!isAccountRevisionId(id, prefix)) throw Error('Invalid account revision identity');
  return id;
}
