# Journal scope and cross-tab safety
* Runtime writes/readbacks for moments, check-ins and cloud baseline use the new v2 keys. First initialization under the journal Web Lock migrates validated v1/historical data once only for a returning unambiguous guest, verifying the destination before removing legacy data. Existing account or identity-less device-global snapshots lack trusted provenance: exact legacy bytes (including baseline) are quarantined on-device, never shown in another scope or uploaded; account starts from verified remote. A blocked quarantine copy prevents activating the new scope without deleting source. Subsequent startups sanitize only v2; a still-open older app writing v1 cannot import into the v2 account or guest journal.
* The scope record is a random generation plus mode and account ID, never credentials. The origin-level Web Lock serializes scope transitions and all current journal mutations, cloud request/writeback and export. The mounted scope must match stored mode/account/generation, including guest→account→guest transitions. A failed clearance marks the generation blocked, rather than exposing the previous journal.
* Operations read the latest durable snapshot while locked. They touch explicit entities or phase fields; a stale record edit/delete is rejected instead of replaying old arrays. Save errors retain the draft where applicable; queued cancelled capture is rejected.
* A pre-upgrade tab itself cannot be made lock-aware retroactively: its former v1 local and network logic is still the previously deployed code until reload. It cannot consume v2 values from the new runtime or contaminate new v2 cloud sync through v1 writes. Do not claim that a previous app version is patched before reload. Already-corrupted cross-scope history cannot be automatically assigned provenance. Unknown account history is kept in local quarantine without an automatic ownership/recovery claim.
* If browser storage cannot accommodate copying existing history into v2, migration leaves the source recoverable and does not activate a new scope. Browsers without Web Locks fail closed instead of silently performing unsafe writes.
* Existing E2E and unit seeds/observations of the *current* journal use v2 keys, mechanically renamed. Dedicated legacy tests continue seeding explicit v1 and historical keys and verify migration, isolation, and prior linked histories. Source-assertion changes for async capture guard, scoped deletion and empty initial state preserve behavior (plus pending-submit protection and durable snapshot checks); regression guard/CI are unchanged.
* Failed or unavailable account token refresh is serialized within the same bounded lock. It advances the scope to a locked account generation before reauthentication; the existing owned v2 journal stays untouched and invisible, with no export or sync. The provider-returned user ID must match the locked owner to re-open it under a new generation. A different authenticated account cannot read, export, overwrite or upload it. The locked state intentionally offers same-account sign-in only; explicit logout from an active account remains separate.
* A pre-v2 cloud baseline is evidence of prior account use even if the historical mode now says guest; quarantine such unclaimed history, never import it. A prior mode without such evidence does not cryptographically prove historical provenance; only a validated returning guest without contradictory evidence is migrated. Malformed old arrays block migration while retaining raw source bytes. Unknown quarantined content has no recovery/export/import UI: a neutral notice explains it remains local, neither visible nor synced. A legitimate older offline account's unidentified unsynced rows are retained but are not promised recoverable without a safe ownership proof. This is intentionally conservative.
* Scope verification also observes changes to the old global session key and foreground/visibility events. Account data is concealed after a legacy same-mode identity change; detail clipboard sharing must re-validate the current durable row under the lock. Cloud response/baseline structures are validated before upload and baseline persistence is read back. The lock covers GET, POST, and local commit; a queued logout cannot activate another scope while the request is in flight.
* Visual check-in opens/cancels use a unique in-memory epoch, so a cancelled pending action cannot use a later dialog's baseline or close it. A regular check-in retry after a verified partial rollback inherits only its own still-open epoch and exact observed attempted phase; if any durable meal state or target phase changed meanwhile, the retry is refused rather than replaying another tab's data. This preserves existing partial-save warnings and explicit retry semantics, not an automatic reconstruction of unverified data.
* Additional E2E changes wait for the real first guest editor before dismissing/seeding, or the successful close/durable updated title after asynchronous saves. Assertions for exact historical data, persistence, no writes, and accessibility focus are preserved. Restored deletion focus and successful repeat navigation are product fixes, not weakened fixtures. A legacy row without optional tags remains valid and is linked only to proven check-in matches.
* Identity verification reads and validates the actual session storage bytes; a malformed or inaccessible session is not an unambiguous guest. Scope writes, clearing all journal keys, and quarantine removal require readback confirmation, including silent no-op storage faults. A failed operation must not activate a new identity.
* Account-only startup validates the owned v2 snapshot without sanitizing or removing rows: corrupt bytes stay in place and prevent journal/sync access. This avoids inferring cloud tombstones from sanitation. Other tabs adopt a refreshed credential only for the same verified owner; cloud sync also re-reads that credential under the journal lock, rather than depending on delivery timing of the storage event.
* Successful provider responses must have a nonempty string user ID, access token and refresh token before invalidating or clearing a guest. Auth/session writes are read back before publishing a scope. A missing current moments/check-ins key when its cloud baseline has known records is ambiguous storage loss, not an explicit deletion (which writes an array), and aborts sync before any POST/tombstone.

## Local Coach and intro profile ownership

The Coach conversation and confirmed intro profile now use distinct local V2
namespaces. A verified account uses its exact account ID; a guest uses the
active journal generation. An account reauthenticated as the same verified
owner retains its own V2 records, while a later guest session receives a
different generation. The old device-global `moment.coach.session.v1` and
`rhythm_intro_profile_v1` bytes have no trustworthy owner. They remain
untouched and inert: do not display, sync, send, migrate or assign them.

The existing journal lock and generation/identity check guard the read,
write, and outbound request start. Provider replies are checked again against
the mounted component/request epoch and current generation; stale replies
cannot become a new owner's local records. The request lock is released
before waiting for the network. A request that was already sent cannot be
recalled, and already-open pre-fix clients must reload the corrected app.
There is no new cloud schema or provider.

Synthetic browser fixtures use a test-only marker, consumed once into the
actual active V2 owner after the normal scope initializer/transition runs.
They do not assign an account or fabricate a journal generation. The dedicated
privacy tests use the plain Playwright fixture, seed old v1 bytes deliberately,
exercise real UI transitions using intercepted synthetic HTTP, and assert raw
v1 preservation and owner-specific V2 isolation. Existing assertions refer to
the same intended synthetic profile/conversation at its new owner-scoped key.

Owned V2 context is validated before use. A missing key is an empty/new
record; an existing key with invalid JSON, JSON null, an invalid required
row/profile shape, or an inaccessible read is **not** empty. The app preserves
those exact original bytes, blocks writes and the affected provider request,
and offers localized recovery by reopening/reloading, never by automatic
reset. Coach optional suggestion metadata remains opaque and is filtered
only for display; otherwise valid old rows are not sanitized on append.
Writes compare the actual durable preimage under the same ownership lock.
Profile draft generation additionally captures the preimage before the
provider call and verifies it again before displaying or confirming a draft;
a newer same-owner edit is not overwritten by an older draft.

## Material unscoped guest activation witness

A materially populated, explicitly unscoped guest (any of the two destination
keys, four legacy source keys or migration marker present, and no session or
previous cloud baseline) now uses an independent native IndexedDB v1 record
under the journal Web Lock. Read-only preflight still verifies all source and
destination representations before writing. Copy, removal and linking keep the
existing lossless rules. The receipt is written only after that migration's
complete final proof and before publishing guest access. A truly empty new guest,
ordinary existing scopes, and the separate prior-account baseline quarantine
path (without a pointer or physical marker) retain their original behavior.

The single receipt has version/state, an opaque `activation-v1:<UUIDv4>` generation, and **only
while pending** a local SHA-256 digest of ordered exact proof strings/nulls:
all sources, both destinations, migration marker, mode/session, both absent
baselines and the planned exact physical scope/pointer bytes. No journal content,
credential, digest or generation is transmitted or logged. The app verifies the
IDB transaction completion and independent readback before publishing the local
pointer (`nimmapp_guest_migration_activation_v1`). It never removes or clears
that pointer at startup. The physical journal scope is `guest-activation-v1`,
not `guest`. Reserved `activation-v1:` generations are invalid in every ordinary
scope even when the pointer was lost: this also rejects the observed faulty
publication of the same generation as an ordinary guest. A malformed record
(including an explicitly stored `undefined` value) is not an absent record. Only exact matching pending receipt, pointer, generation and proof
allow retry (no rollback or rewriting mismatched bytes). After physical
publication, exact scope readback and the full post-proof, a second atomic IDB
transaction changes the receipt to complete, discarding the digest. There are
no subsequent WebStorage publication or receipt-clear writes. The mounted
logical guest requires confirmed completion and readback. An unadmitted or
mutated physical marker cannot authorize journal read/write/export/sync.

On normal reload, a completed marker is treated as an established guest after
matching the receipt/pointer, validating current journal and identity, and
checking that both baselines remain absent; legitimate edits no longer depend
on a stale pending digest. Later explicit guest/account/choice transitions
retain the historical opaque completed witness and use the existing blocked
scope-generation transition. A pending witness or lost/mismatched pointer or
scope never authorizes a different generation. IDB denial, abort, timeout or
malformed witness fails closed where the witness is required.

This protects the observed WebStorage publication faults (including a commit
followed by exception/readback denial or collateral modification of a target or
baseline) under a **cooperative Web Lock and transactional native IDB**. It is
not a cross-store atomic transaction or a guarantee against arbitrary hostile
simultaneous erasure/replacement of all durable witnesses (including arbitrary
replacement of the reserved generation) or corruption of
both storage systems. In particular, if no pointer or physical marker survives,
a preexisting prior-account baseline remains the separate quarantine case, and
an ordinary unrelated scope is not forced to access IDB. The older parser
rejects a persisted `guest-activation-v1` marker; an already-loaded older client
cannot be patched retroactively, and an older build cannot detect a witness if
no physical marker was ever committed. Do not clear storage or imply automatic
recovery of unproven history.
