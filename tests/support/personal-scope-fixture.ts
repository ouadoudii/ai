import { vi } from 'vitest';
import type { Scope } from '../../src/auth/journalScope';

export const testGuestScope:Scope={generation:'synthetic-unit-guest',mode:'guest',accountId:null};
export function installPersonalScopeFixture(values=new Map<string,string>(),scope=testGuestScope){
  values.set('nimmapp_journal_scope_v1',JSON.stringify(scope));
  values.set('cary_access_mode_v1',scope.mode);
  if(scope.mode==='account')values.set('cary_auth_session_v1',JSON.stringify({user:{id:scope.accountId},access_token:'synthetic',refresh_token:'synthetic-refresh'}));
  else values.delete('cary_auth_session_v1');
  vi.stubGlobal('localStorage',{
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>{values.set(key,String(value))},
    removeItem:(key:string)=>{values.delete(key)},
    clear:()=>values.clear(),
  });
  vi.stubGlobal('navigator',{locks:{request:async(_name:string,_options:unknown,task:()=>unknown)=>task()}});
  return values;
}
