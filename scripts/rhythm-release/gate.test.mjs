import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decide, CHECKS, QA, REPO} from './gate.mjs';
const head='a'.repeat(40), main='b'.repeat(40), candidate='c'.repeat(40), old='d'.repeat(40);
const check=(name,id,head_sha)=>({name,app:{id},head_sha,status:'completed',conclusion:'success'});
function fixture(){
  const repo={full_name:REPO};
  return {intent:{repo:REPO,pr:42,head,appId:33},policy:{qaAppId:22,releaseAppId:33,ciAppId:15368},
    pr:{number:42,head:{sha:head,repo},base:{ref:'main',repo,sha:main},state:'open',draft:false,
      mergeable:true,mergeable_state:'clean',merged:false,merge_commit_sha:candidate},
    mainSha:main,mergeCandidate:{sha:candidate,parents:[{sha:main},{sha:head}]},
    checks:[check(QA,22,head),...CHECKS.map(n=>check(n,15368,candidate))],
    lastRelease:{sha:main,productionSha:main,mainCiSha:main,smokeSha:main,mainCi:'success',
      production:'READY',productionTarget:'production',smoke:'success'}};
}
test('all gates pass, shadow mode reports the exact would-merge SHA',()=>{
  assert.deepEqual(decide(fixture()),{state:'WOULD_MERGE',pr:42,expectedHead:head,baseSha:main,method:'squash'});
});
test('duplicate delivery after merge cannot cause another merge',()=>{
  const s=fixture(); Object.assign(s.pr,{state:'closed',merged:true,merge_commit_sha:old});
  assert.deepEqual(decide(s),{state:'ALREADY_MERGED',sha:old});
});
const cases=[
 ['wrong target',s=>s.pr.base.ref='other','wrong_scope_or_identity'],
 ['fork PR',s=>s.pr.head.repo={full_name:'fork/ai'},'wrong_scope_or_identity'],
 ['wrong PR',s=>s.intent.pr=43,'wrong_scope_or_identity'],
 ['unapproved sender',s=>s.intent.appId=22,'wrong_scope_or_identity'],
 ['same release and QA identity',s=>s.policy.qaAppId=33,'wrong_scope_or_identity'],
 ['new head',s=>s.pr.head.sha=old,'head_changed'],
 ['draft',s=>s.pr.draft=true,'not_ready'],
 ['conflict',s=>s.pr.mergeable=false,'not_ready'],
 ['unresolved review or GitHub block',s=>s.pr.mergeable_state='blocked','not_ready'],
 ['GitHub still computing mergeability',s=>s.pr.mergeable=null,'not_ready'],
 ['main moved',s=>s.mainSha=old,'base_or_test_merge_changed'],
 ['candidate tested against wrong main',s=>s.mergeCandidate.parents[0].sha=old,'base_or_test_merge_changed'],
 ['missing independent QA',s=>s.checks.shift(),'no_current_independent_qa'],
 ['QA approval for previous SHA',s=>s.checks[0].head_sha=old,'no_current_independent_qa'],
 ['QA spoofed by other app',s=>s.checks[0].app.id=15368,'no_current_independent_qa'],
 ['QA duplicated or ambiguous',s=>s.checks.push({...s.checks[0]}),'no_current_independent_qa'],
 ['CI failed',s=>s.checks[3].conclusion='failure','required_ci:E2E'],
 ['CI skipped',s=>s.checks[3].conclusion='skipped','required_ci:E2E'],
 ['CI belongs to old candidate',s=>s.checks[3].head_sha=old,'required_ci:E2E'],
 ['fake CI source',s=>s.checks[3].app.id=22,'required_ci:E2E'],
 ['previous main CI absent',s=>s.lastRelease.mainCi='pending','previous_release_not_verified'],
 ['preview is not production',s=>s.lastRelease.productionTarget='preview','previous_release_not_verified'],
 ['smoke for previous version',s=>s.lastRelease.smokeSha=old,'previous_release_not_verified'],
];
for(const [name,apply,reason] of cases) test(name,()=>{const s=fixture();apply(s);assert.deepEqual(decide(s),{state:'HOLD',reason});});
