import { test as base, expect, type BrowserContext } from '@playwright/test';
export * from '@playwright/test';

// These are synthetic browser fixtures, not the old private production keys.
// Bind them once to the first real active scope created by the application's
// own initialization/transition. Do not seed or replace the journal scope,
// mode, session, or bypass authentication. A marker is consumed immediately,
// so a later account/guest receives no prior fixture unless a test explicitly
// seeds a new one. Production never sees or uses these test-only markers.
export async function installScopedFixtures(context: BrowserContext) {
  await context.addInitScript(()=>{
      const introFixture='rhythm_e2e_intro_fixture';
      const coachFixture='rhythm_e2e_coach_fixture';
      const scopeKey='nimmapp_journal_scope_v1';
      const originalSet=Storage.prototype.setItem;
      const originalRemove=Storage.prototype.removeItem;
      const currentScope=()=>{
        try{
          const scope=JSON.parse(localStorage.getItem(scopeKey)||'null');
          if(!scope?.generation)return null;
          if(scope.mode==='guest'&&scope.accountId===null&&localStorage.getItem('cary_access_mode_v1')==='guest'&&!localStorage.getItem('cary_auth_session_v1'))return 'guest:'+encodeURIComponent(scope.generation);
          const session=JSON.parse(localStorage.getItem('cary_auth_session_v1')||'null');
          if(scope.mode==='account'&&scope.accountId&&localStorage.getItem('cary_access_mode_v1')==='account'&&session?.user?.id===scope.accountId)return 'account:'+encodeURIComponent(scope.accountId);
        }catch{/* no fixture assigned to ambiguous ownership */}
        return null;
      };
      const attach=()=>{
        const owner=currentScope();
        if(!owner)return;
        const intro=localStorage.getItem(introFixture);
        if(intro!==null){
          // Several old tests only seeded '{}' to clear the onboarding gate.
          // Give those tests a valid, explicitly synthetic returning profile.
          const parsed=JSON.parse(intro);
          const profile={summary:'Synthetic returning test profile',priorities:[],preferences:[],rawIntro:'Synthetic returning test profile',confirmedAt:1,firstPlan:{title:'Your first step',rationale:'',focusAreas:[],firstStep:'Notice what stands out in your everyday rhythm.',phase:'midday'},...parsed};
          originalSet.call(localStorage,'rhythm_intro_profile_v2:'+owner,JSON.stringify(profile));
          originalRemove.call(localStorage,introFixture);
        }
        const coach=localStorage.getItem(coachFixture);
        if(coach!==null){originalSet.call(localStorage,'moment.coach.session.v2:'+owner,coach);originalRemove.call(localStorage,coachFixture);}
      };
      Storage.prototype.setItem=function(key,value){
        originalSet.call(this,key,value);
        if(this===localStorage&&(key===scopeKey||key===introFixture||key===coachFixture))attach();
      };
      Storage.prototype.removeItem=function(key){
        originalRemove.call(this,key);
        if(this===localStorage&&key===introFixture){
          const owner=currentScope();if(owner)originalRemove.call(this,'rhythm_intro_profile_v2:'+owner);
        }
      };
      attach();
  });
}

export const test = base.extend<{scopedFixture: void}>({
  scopedFixture:[async({context},use)=>{
    await installScopedFixtures(context);
    await use();
  },{auto:true}],
});
export { expect };
