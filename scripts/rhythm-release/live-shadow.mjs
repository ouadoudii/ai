// Read-only hosted integration smoke: real records, no state changes.
import assert from 'node:assert/strict';
import { REPO, QA, CHECKS } from './gate.mjs';
import { nativeQa, QA_ACTOR } from './native-qa.mjs';
const LINK = 'https://api.github.com/repos/' + REPO;
const revision = '5f6443f9f713a67bab0f15e1dd3459f249d9c7d8';
const pilotHead = '3cfecbfa';
async function get(path) {
  const token = process.env.GH_TOKEN;
  if (!token) throw Error('Missing ephemeral read-only runner credential');
  const r = await fetch(LINK+path, {method:'GET', redirect:'error', signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
  if (!r.ok) throw Error('GitHub read failed with '+r.status+' for '+path);
  return r.json();
}
const [live, pivot, pr, jobs, smoke, rules] = await Promise.all([
  get('/pulls/558'),get('/pulls/558/reviews?per_page=100'),get('/pulls/560'),
  get('/actions/runs/49495742328/jobs'),get('/actions/runs/49495981940'),
  get('/rulesets/28163903'),
]);
assert.equal(live.base?.repo?.full_name,REPO);
assert.equal(live.base?.ref,'qa/agent-team-pilot-base');
assert.equal(live.draft,true);
assert.equal(live.state,'open');
assert.ok(live.head?.sha?.startsWith(pilotHead));
assert.ok(pivot.some(r=>r.id===6261334907 && r.state==='COMMENTED' &&
  r.user?.login==='rhythm-qa-reviewer[bot]' && r.commit_id===live.head.sha));
assert.ok(pivot.length < 100); // fail closed on possibly incomplete first page
assert.equal(nativeQa({head:live.head.sha,reviews:pivot,complete:true,prAuthorId:live.user.id}).state,'HOLD');
const historical = await get('/issues/comments/7701045195');
assert.deepEqual(
  {id:historical.user.id,login:historical.user.login,type:historical.user.type},QA_ACTOR);
// GitHub exposes this historical field to the account connector, but
// omits it for the runner token. Live approval is based on the stable
// GitHub-authenticated review author ID, not the text of any comment.
if (historical.performed_via_github_app != null) {
  assert.equal(historical.performed_via_github_app.id,6130786);
}
console.log('Verified stable GitHub bot identity. Native #558 HOLD was not accepted as approval.');
const liveChecks = await get('/commits/'+live.head.sha+'/check-runs?filter=latest&per_page=100');
assert.ok(Array.isArray(liveChecks.check_runs));
assert.ok(!liveChecks.check_runs.some(c=>c.name===QA && c.conclusion==='success'));
assert.equal(pr.merged,true);
assert.equal(pr.merge_commit_sha,revision);
assert.ok(CHECKS.every(n=>jobs.jobs?.some(j=>j.name===n && j.head_sha===revision &&
  j.status==='completed' && j.conclusion==='success')));
assert.equal(smoke.head_sha,revision);
assert.equal(smoke.status,'completed');
assert.equal(smoke.conclusion,'success');
assert.equal(rules.enforcement,'active');
const required = rules.rules.find(rule=>rule.type==='required_status_checks')?.parameters?.required_status_checks;
assert.ok(CHECKS.every(n=>required?.some(c=>c.context===n && c.integration_id===15368)));
console.log('Real GitHub evidence verified: #558 remains Draft and has HOLD, not independent PASS.');
console.log('Historical #560: four main CI checks and production smoke match the merge SHA.');
console.log('MainRules still requires the original four checks. No writes attempted.');
