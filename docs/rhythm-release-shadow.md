# Rhythm release automation: isolated shadow pilot

The single-branch job runs policy tests with read-only permissions. It cannot
publish a check, write a PR, merge, run an agent, deploy, or promote anything.
No credentials, application installation, artifact, external server, or new
plan is used. This is not a production workflow. Do not merge this pilot branch.

## Roles and interface

- PO owns issue priority and acceptance criteria (bugfixes first).
- Development owns one Draft PR and its evidence. Recovery works on that
  same PR only after an explicit handoff; do not overlap writers.
- Independent QA owns desktop/mobile user-flow evidence and a future
  GitHub App Check Run bound to the exact PR head.
- Release Agent owns Ready and release intent (repository, PR, exact head).
  Only a dedicated sender identity may enter the future release workflow.
  GitHub never starts the agents. The PR is the common journal.
- GitHub owns enforcement and serialization; Vercel deploys from main;
  the existing production-smoke workflow remains the evidence source.

The shadow gate fails closed on missing or ambiguous evidence. It separates
QA on the PR head, CI on GitHub's test merge against current main, and last
release verification on current main. CI contexts have an expected source;
a matching name is insufficient. The structure accepted by the pure function
is test input, **not** an authenticated wire protocol.

## Ship gates not enabled by this change

1. Prove a permitted Release Agent action that records intent from its existing
   chat, first on an isolated target. Never suppress native confirmation
   controls. GitHub Actions push runs can exercise this branch without putting
   the pilot on main; production dispatch requires a separately reviewed,
   default-branch workflow. Run a real no-write test before authorizing any
   narrower target-specific write. App ID and triggering actor must come from
   authenticated event/provider state, not request data.
2. Let the separate QA App emit a Check Run on the current head with Checks
   write only as needed; verify App ID, conclusion, SHA and publisher. Run
   alongside the existing QA procedure before adding a required check bound
   to that app in MainRules. Preserve every current rule and CI gate.
3. Put future merge code in a trusted default-branch workflow; never execute
   PR code in the job with write credentials, especially for this public repo.
   Use a dedicated, repo-scoped installation token rather than a personal
   token; no bypass. Protect the trusted workflow. Serialize one release at a
   time; fetch current facts at the last moment and send the expected head
   in the squash request. Re-read after any ambiguous result. No blind retry.
4. Verify the deployment actor with the existing Vercel plan. Production
   acceptance needs successful main CI, the real canonical deployment at
   the merge SHA, and green production smoke at that same SHA. If any fails,
   freeze the next release and hand evidence to Recovery; no automatic
   rollback or second deployment. Don't enable recurring loops or new spend.
5. Exercise missing QA, a changed head, red CI, and duplicate intent on live
   isolated state, then take exactly one independently reviewed low-risk PR
   through the complete chain without a manual click. Until this proof, keep
   existing loop settings and permissions unchanged.

See the GitHub [workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows),
[merge API](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request)
and [required check rules](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets).

## One less permission to request: native QA approval

Current GitHub evidence attributes the independent QA identity to GitHub App
6130786, bot user 366889538. The historical evidence lists Pull requests write,
not Checks write. An alternative to adding a new permission is to validate a
formal GitHub APPROVED review from that exact bot and current head, after
reading all review pages. A PASS comment, HOLD, dismissal, stale commit,
different bot and incomplete collection are all HOLD. This is independent
of Vercel authentication. The shadow pilot does not alter MainRules or post
an approval. Evidence that the bot posted a native COMMENTED review on #558
does not prove it may submit APPROVED. This must be proven after real QA
on an isolated, suitable PR, not by approving the existing HOLD.
A later trusted release executor could enforce this check itself; do not
replace the present CI checks or regard arbitrary human approvals as this
bot's verdict. Keep the existing Check Run comparator separate until the
production policy is independently proven.

## Release executor simulation

The isolated unit suite also drives a fake merge transport with an expiring
request, exact intended head and base, and two fresh evidence reads. It
simulates concurrency, duplicate delivery, a changed head, a 409 conflict,
and transport timeout. It never has a write credential. Its in-memory lock
and receipt map are not persistent; an actual executor additionally needs
durable reservation across runners, tightly authenticated sender, GitHub's
strict up-to-date branch protection, and reconciliation of ambiguous calls
before allowing the next release. A simulated write is never live evidence.
