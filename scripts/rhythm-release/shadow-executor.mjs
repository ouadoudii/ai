import { decide, REPO } from './gate.mjs';
const keyFor=i=>[i.repo,i.pr,i.head,i.base].join(':');
const hold=reason=>({state:'HOLD',reason});
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const safeInt=i=>Number.isSafeInteger(i)&&i>0;
function validIntent(i,policy,now){
  return i?.repo===REPO&&safeInt(i.pr)&&sha(i.head)&&sha(i.base)&&
    safeInt(policy?.releaseAppId)&&i.appId===policy.releaseAppId&&
    Number.isSafeInteger(i.issuedAt)&&Number.isSafeInteger(i.expiresAt)&&
    i.issuedAt<=now&&now<i.expiresAt&&i.expiresAt-i.issuedAt<=600000;
}
// Verifies the transport contract using an in-process fake: no secrets,
// network, GitHub write adapter, or production mode is present in this pilot.
export function shadowExecutor({readEvidence, simulateMerge, policy, clock=Date.now}){
  const attempted=new Map();
  let active=false;
  return async intent=>{
    if(!validIntent(intent,policy,clock()))return hold('invalid_or_expired_intent');
    const key=keyFor(intent);
    if(attempted.has(key))return {state:'DUPLICATE',previous:attempted.get(key)};
    if(active)return hold('release_already_running');
    active=true;
    try{
      const evaluate=async()=>{
        const evidence=await readEvidence(intent.pr);
        const result=decide({...evidence,intent,policy});
        if(result.state==='WOULD_MERGE'&&result.baseSha!==intent.base)return hold('base_changed_since_intent');
        return result;
      };
      let d=await evaluate();
      if(d.state!=='WOULD_MERGE')return d;
      d=await evaluate();
      if(d.state!=='WOULD_MERGE')return d;
      if(!validIntent(intent,policy,clock()))return hold('expired_before_attempt');
      // Reserve before calling transport. A timeout never causes a blind retry.
      attempted.set(key,'UNKNOWN');
      try{
        const response=await simulateMerge({pr:d.pr,sha:d.expectedHead,base:d.baseSha,method:'squash'});
        if(response?.status===409){attempted.set(key,'CONFLICT');return hold('compare_and_set_failed');}
        if(response?.simulated===true&&response.merged===true&&sha(response.sha)){
          attempted.set(key,'SIMULATED');return {state:'SIMULATED',sha:response.sha};
        }
      }catch{/* In the real adapter, read GitHub state before deciding disposition. */}
      return hold('uncertain_result_inspect_first');
    }catch{return hold('evidence_unavailable');}
    finally{active=false;}
  };
}
