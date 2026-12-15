import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CHECKS,QA,REPO} from './gate.mjs';
import {shadowExecutor} from './shadow-executor.mjs';
const head='a'.repeat(40),base='b'.repeat(40),candidate='c'.repeat(40),merged='d'.repeat(40),now=100000;
const policy={qaAppId:22,releaseAppId:33,ciAppId:15368};
const make=(over={})=>({repo:REPO,pr:42,head,base,appId:33,issuedAt:now-1,expiresAt:now+200,...over});
const fixture=()=>{
 const repo={full_name:REPO}, ck=(name,id,h)=>({name,app:{id},head_sha:h,status:'completed',conclusion:'success'});
 return {pr:{number:42,head:{sha:head,repo},base:{ref:'main',repo,sha:base},state:'open',draft:false,mergeable:true,
   mergeable_state:'clean',merged:false,merge_commit_sha:candidate},
   mainSha:base,mergeCandidate:{sha:candidate,parents:[{sha:base},{sha:head}]},
   checks:[ck(QA,22,head),...CHECKS.map(n=>ck(n,15368,candidate))],
   lastRelease:{sha:base,mainCiSha:base,productionSha:base,smokeSha:base,mainCi:'success',production:'READY',
     productionTarget:'production',smoke:'success'}};
};
function instance(evaluate=fixture,send=async()=>({simulated:true,merged:true,sha:merged}),clock=()=>now){
 let writes=[], reads=[];
 const run=shadowExecutor({policy,clock,readEvidence:async pr=>{reads.push(pr);return evaluate(reads.length);},
   simulateMerge:async x=>{writes.push(x);return send(x);}});
 return {run,writes,reads};
}
test('exactly one simulated squash for replayed request',async()=>{
 const {run,writes,reads}=instance();assert.deepEqual(await run(make()),{state:'SIMULATED',sha:merged});
 assert.deepEqual(await run(make()),{state:'DUPLICATE',previous:'SIMULATED'});
 assert.deepEqual(writes,[{pr:42,sha:head,base,method:'squash'}]);assert.deepEqual(reads,[42,42]);
});
test('parallel deliveries cannot call transport twice',async()=>{
 const {run,writes}=instance();const replies=await Promise.all([run(make()),run(make())]);
 assert.deepEqual(replies.map(x=>x.state).sort(),['HOLD','SIMULATED']);assert.equal(writes.length,1);
});
test('stale head introduced between reads is rejected',async()=>{
 const {run,writes}=instance(n=>{const f=fixture();if(n===2)f.pr.head.sha=merged;return f;});
 assert.deepEqual(await run(make()),{state:'HOLD',reason:'head_changed'});assert.equal(writes.length,0);
});
test('stale base captured in release intent is rejected',async()=>{
 const {run,writes}=instance();assert.deepEqual(await run(make({base:merged})),{state:'HOLD',reason:'base_changed_since_intent'});
 assert.equal(writes.length,0);
});
test('missing independent QA never reaches transport',async()=>{
 const {run,writes}=instance(()=>{const f=fixture();f.checks.shift();return f;});
 assert.deepEqual(await run(make()),{state:'HOLD',reason:'no_current_independent_qa'});assert.equal(writes.length,0);
});
test('expiry during evidence reads is enforced at the last moment',async()=>{
 let t=now;const {run,writes}=instance(n=>{if(n===2)t=now+201;return fixture();},undefined,()=>t);
 assert.deepEqual(await run(make()),{state:'HOLD',reason:'expired_before_attempt'});assert.equal(writes.length,0);
});
test('unauthenticated and old requests do not read or write',async()=>{
 const {run,reads,writes}=instance();for(const request of [make({appId:22}),make({expiresAt:now}),make({expiresAt:now+600001})])
 assert.deepEqual(await run(request),{state:'HOLD',reason:'invalid_or_expired_intent'});
 assert.equal(reads.length,0);assert.equal(writes.length,0);
});
test('409 race does not retry stale request',async()=>{
 const {run,writes}=instance(fixture,async()=>({status:409}));
 assert.deepEqual(await run(make()),{state:'HOLD',reason:'compare_and_set_failed'});
 assert.deepEqual(await run(make()),{state:'DUPLICATE',previous:'CONFLICT'});assert.equal(writes.length,1);
});
test('timeout is unknown, never retried automatically',async()=>{
 const {run,writes}=instance(fixture,async()=>{throw Error('timeout');});
 assert.deepEqual(await run(make()),{state:'HOLD',reason:'uncertain_result_inspect_first'});
 assert.deepEqual(await run(make()),{state:'DUPLICATE',previous:'UNKNOWN'});assert.equal(writes.length,1);
});
test('already merged PR is safe across restarts',async()=>{
 const {run,writes}=instance(()=>{const f=fixture();Object.assign(f.pr,{state:'closed',merged:true,merge_commit_sha:merged});return f;});
 assert.deepEqual(await run(make()),{state:'ALREADY_MERGED',sha:merged});assert.equal(writes.length,0);
});
