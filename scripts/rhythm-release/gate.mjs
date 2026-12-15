// The shadow pilot is deliberately pure: no credential, network, or mutation.
export const REPO = 'ouadoudii/ai';
export const CHECKS = Object.freeze(['Tests', 'Regression coverage guard', 'E2E', 'Production build']);
export const QA = 'Rhythm Independent QA';
const sha = v => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v);
const pos = v => Number.isSafeInteger(v) && v > 0;
const hold = reason => ({state:'HOLD', reason});
const pass = (checks, name, app, head) => {
  const found = Array.isArray(checks) ? checks.filter(c => c?.name === name && c?.app?.id === app && c.head_sha === head) : [];
  return found.length === 1 && found[0].status === 'completed' && found[0].conclusion === 'success';
};
export function decide(s) {
  if (!s || !s.pr || !s.intent || !s.policy) return hold('missing_evidence');
  const {pr, intent, policy, mainSha, checks, mergeCandidate, lastRelease} = s;
  if (intent.repo !== REPO || !pos(intent.pr) || !sha(intent.head) || intent.pr !== pr.number ||
      !pos(policy.releaseAppId) || !pos(policy.qaAppId) || policy.releaseAppId === policy.qaAppId ||
      !pos(policy.ciAppId) || [policy.releaseAppId,policy.qaAppId].includes(policy.ciAppId) ||
      intent.appId !== policy.releaseAppId ||
      pr.base?.repo?.full_name !== REPO || pr.head?.repo?.full_name !== REPO || pr.base?.ref !== 'main') return hold('wrong_scope_or_identity');
  if (pr.head.sha !== intent.head) return hold('head_changed');
  if (pr.merged === true && pr.state === 'closed' && sha(pr.merge_commit_sha)) {
    return {state:'ALREADY_MERGED', sha:pr.merge_commit_sha};
  }
  if (pr.state !== 'open' || pr.merged !== false || pr.draft !== false || pr.mergeable !== true || pr.mergeable_state !== 'clean') return hold('not_ready');
  if (!sha(mainSha) || pr.base.sha !== mainSha || !sha(pr.merge_commit_sha) ||
      pr.merge_commit_sha !== mergeCandidate?.sha || !Array.isArray(mergeCandidate.parents) ||
      mergeCandidate.parents.length !== 2 || mergeCandidate.parents[0]?.sha !== mainSha ||
      mergeCandidate.parents[1]?.sha !== intent.head) return hold('base_or_test_merge_changed');
  if (!pass(checks, QA, policy.qaAppId, intent.head)) return hold('no_current_independent_qa');
  for (const n of CHECKS) if (!pass(checks,n,policy.ciAppId,mergeCandidate.sha)) return hold('required_ci:' + n);
  if (lastRelease?.sha !== mainSha || lastRelease.mainCiSha !== mainSha ||
      lastRelease.productionSha !== mainSha || lastRelease.smokeSha !== mainSha ||
      lastRelease.mainCi !== 'success' || lastRelease.production !== 'READY' ||
      lastRelease.productionTarget !== 'production' || lastRelease.smoke !== 'success') return hold('previous_release_not_verified');
  return {state:'WOULD_MERGE', pr:intent.pr, expectedHead:intent.head, baseSha:mainSha, method:'squash'};
}
