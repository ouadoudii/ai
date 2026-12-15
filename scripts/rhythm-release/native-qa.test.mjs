import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeQa,QA_ACTOR} from './native-qa.mjs';
const head='a'.repeat(40),old='b'.repeat(40);
const rev=(over={})=>({id:12,commit_id:head,state:'APPROVED',user:QA_ACTOR,submitted_at:'2026-12-15T09:00:00Z',...over});
const check=(reviews,over={})=>nativeQa({head,reviews,complete:true,prAuthorId:1,...over});
test('accepts native approval only from the tested independent bot',()=>assert.deepEqual(check([rev()]),{state:'PASS',review:12,head}));
for(const [name,reviews,over,why] of [
 ['same display login and wrong identity',[rev({user:{...QA_ACTOR,id:11}})],{},'no_current_native_approval'],
 ['comment does not approve',[rev({state:'COMMENTED',body:'PASS'})],{},'no_current_native_approval'],
 ['latest review is a hold',[rev(),rev({id:13,state:'COMMENTED',submitted_at:'2026-12-15T09:00:01Z'})],{},'no_current_native_approval'],
 ['latest review changed to dismissed',[rev({state:'DISMISSED'})],{},'no_current_native_approval'],
 ['changes requested',[rev({state:'CHANGES_REQUESTED'})],{},'no_current_native_approval'],
 ['stale SHA',[rev({commit_id:old})],{},'no_current_native_approval'],
 ['not all pages were read',[rev()],{complete:false},'evidence_incomplete'],
 ['reviewer must not be author',[rev()],{prAuthorId:QA_ACTOR.id},'reviewer_is_author'],
 ['duplicate review in response',[rev(),rev()],{},'ambiguous_evidence'],
 ['unexpected type for same id',[rev({user:{...QA_ACTOR,type:'User'}})],{},'invalid_reviewer_evidence'],
])test(name,()=>assert.deepEqual(check(reviews,over),{state:'HOLD',reason:why}));
