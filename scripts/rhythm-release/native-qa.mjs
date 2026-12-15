// Shadow evaluation only. Reviews must come from GitHub's complete
// paginated REST response for the exact PR, never from agent input.
export const QA_ACTOR=Object.freeze({id:366889538,login:'rhythm-qa-reviewer[bot]',type:'Bot'});
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
export function nativeQa({head, reviews, complete, prAuthorId}) {
  if(!sha(head)||!Array.isArray(reviews)||complete!==true||!Number.isSafeInteger(prAuthorId)||prAuthorId<=0)
    return {state:'HOLD',reason:'evidence_incomplete'};
  if(prAuthorId===QA_ACTOR.id)return {state:'HOLD',reason:'reviewer_is_author'};
  const own=reviews.filter(r=>r.user?.id===QA_ACTOR.id);
  if(own.some(r=>r.user.login!==QA_ACTOR.login||r.user.type!==QA_ACTOR.type||
      !Number.isSafeInteger(r.id)||r.id<=0||!Number.isFinite(Date.parse(r.submitted_at))||
      !sha(r.commit_id)))return {state:'HOLD',reason:'invalid_reviewer_evidence'};
  const candidates=own.filter(r=>['APPROVED','CHANGES_REQUESTED','DISMISSED','COMMENTED'].includes(r.state))
    .sort((a,b)=>Date.parse(b.submitted_at)-Date.parse(a.submitted_at)||b.id-a.id);
  if(new Set(candidates.map(r=>r.id)).size!==candidates.length)return {state:'HOLD',reason:'ambiguous_evidence'};
  const latest=candidates[0];
  if(!latest||latest.commit_id!==head||latest.state!=='APPROVED')
    return {state:'HOLD',reason:'no_current_native_approval'};
  return {state:'PASS',review:latest.id,head};
}
