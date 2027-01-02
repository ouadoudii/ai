/** Fixed origin-local escrow data: the exact ordered two destinations, four
 * legacy sources and migration marker. No identity or account data is stored. */
export type LegacyCopyPreimage = readonly [string|null,string|null,string|null,string|null,string|null,string|null,string|null];
export type LegacyCopySourceIndex = 2|3|4|5;
export type GuestLegacyEscrow = {version:1;state:'escrow';generation:string;digest:string;sourceIndex:LegacyCopySourceIndex;preimage:LegacyCopyPreimage};
export type PendingGuestLegacyEscrow = {version:1;state:'escrow-pending';generation:string;digest:string;sourceIndex:LegacyCopySourceIndex;preimage:LegacyCopyPreimage;activationDigest:string};
export type GuestLegacyEscrowReceipt = GuestLegacyEscrow|PendingGuestLegacyEscrow;
export const GUEST_LEGACY_ESCROW_MODE = 'guest-migration-escrow-v1';

export function isLegacyCopySourceIndex(value:unknown):value is LegacyCopySourceIndex {
  return value===2||value===3||value===4||value===5;
}
export function isLegacyCopyPreimage(value:unknown):value is LegacyCopyPreimage {
  return Array.isArray(value)&&value.length===7&&Object.keys(value).length===7&&
    Array.from({length:7},(_,i)=>Object.hasOwn(value,i)&&(value[i]===null||typeof value[i]==='string')).every(Boolean);
}
export function sameLegacyCopyPreimage(a:readonly (string|null)[],b:readonly (string|null)[]):boolean {
  return a.length===b.length&&a.every((value,i)=>value===b[i]);
}
/** Domain separated fixed proof. All omitted ownership fields have exact
 * required values: absent scope/pointer/session/baselines, explicit guest. */
export function legacyEscrowDigestInput(generation:string,sourceIndex:LegacyCopySourceIndex,preimage:LegacyCopyPreimage):readonly (string|null)[] {
  return ['legacy-copy-escrow-v1',generation,String(sourceIndex),null,null,'guest',null,null,null,...preimage];
}
