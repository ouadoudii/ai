import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {personalContextKey,PersonalContextStorageError} from '../../../src/auth/personalContext';
import {readCoachSession,restoreCoachSessionOrDefault,writeCoachSession} from '../../../src/utils/coachSession';
import {createIntroProfileDraft,loadIntroProfile,safeIntroProfileDraft,saveIntroProfile} from '../../../src/utils/introProfile';
import {askGeminiCoach} from '../../../src/apiClient';
import type {CoachChatMessage} from '../../../src/types';
import {installPersonalScopeFixture,testGuestScope as scope} from '../../support/personal-scope-fixture';

const values=new Map<string,string>();
const coachKey=personalContextKey('coach',scope),introKey=personalContextKey('intro',scope);
const valid:CoachChatMessage={id:'synthetic-message',sender:'user',text:'My synthetic message',timestamp:'12:00'};
const draft=(text:string)=>safeIntroProfileDraft({},text,'en');
const fetchMock=vi.fn();
beforeEach(()=>{values.clear();installPersonalScopeFixture(values);fetchMock.mockReset();vi.stubGlobal('fetch',fetchMock)});
afterEach(()=>vi.unstubAllGlobals());

describe('owned personal context fail-closed integrity',()=>{
  it.each(['{broken','null','{}','42','"text"',JSON.stringify([valid,{id:'malformed',sender:'user'}])])('rejects invalid coach preimage without write or egress: %s',async raw=>{
    values.set(coachKey,raw);
    await expect(readCoachSession(scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    await expect(restoreCoachSessionOrDefault([valid],scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    await expect(writeCoachSession([valid],scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    await expect(askGeminiCoach('new',[],[],undefined,'en',scope,()=>true,valid)).rejects.toBeInstanceOf(PersonalContextStorageError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(values.get(coachKey)).toBe(raw);
  });
  it('validates older rows even outside the 40-message display window',async()=>{
    const raw=JSON.stringify([{id:'invalid'},...Array.from({length:42},(_,i)=>({...valid,id:String(i)}))]);
    values.set(coachKey,raw);
    await expect(askGeminiCoach('new',[],[],undefined,'en',scope,()=>true,valid)).rejects.toBeInstanceOf(PersonalContextStorageError);
    expect(values.get(coachKey)).toBe(raw);expect(fetchMock).not.toHaveBeenCalled();
  });
  it('preserves opaque malformed optional metadata on intact core rows and keeps bounded normal history',async()=>{
    const old={...valid,suggestions:{synthetic:'legacy opaque'},unknownField:['keep']};
    values.set(coachKey,JSON.stringify([old]));
    fetchMock.mockResolvedValue({ok:true,json:async()=>({reply:'You can observe your energy.'})});
    await askGeminiCoach('new',[],[],undefined,'en',scope,()=>true,{...valid,id:'new'});
    expect(JSON.parse(values.get(coachKey)!)[0]).toEqual(old);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it.each(['{broken','null','{}','[]',JSON.stringify({...draft('secret'),confirmedAt:'bad'}),JSON.stringify({...draft('secret'),confirmedAt:12,firstPlan:{phase:'night'}})])('rejects invalid profile preimage without overwrite or provider: %s',async raw=>{
    values.set(introKey,raw);
    await expect(loadIntroProfile(scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    await expect(createIntroProfileDraft('new','en',scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    await expect(saveIntroProfile(draft('new'),scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(values.get(introKey)).toBe(raw);
  });
  it('transient read failure is not an absent profile; verified reload then explicit edit is allowed',async()=>{
    await saveIntroProfile(draft('prior profile'),scope);
    const raw=values.get(introKey);
    const get=localStorage.getItem;
    let fail=true;
    localStorage.getItem=key=>{if(key===introKey&&fail){fail=false;throw new Error('synthetic read denial')}return get(key)};
    await expect(loadIntroProfile(scope)).rejects.toBeInstanceOf(PersonalContextStorageError);
    expect(values.get(introKey)).toBe(raw);
    expect((await loadIntroProfile(scope))?.rawIntro).toBe('prior profile');
    fetchMock.mockResolvedValue({ok:true,json:async()=>({reply:'{}'})});
    let preimage:string|null|undefined;
    const updated=await createIntroProfileDraft('explicit edit','en',scope,()=>true,r=>{preimage=r});
    await saveIntroProfile(updated,scope,()=>true,preimage);
    expect((await loadIntroProfile(scope))?.rawIntro).toBe('explicit edit');
  });
  it('rejects stale preimage after another same-owner profile save',async()=>{
    await saveIntroProfile(draft('before'),scope);
    fetchMock.mockResolvedValue({ok:true,json:async()=>({reply:'{}'})});
    let preimage:string|null|undefined;
    const proposed=await createIntroProfileDraft('old proposal','en',scope,()=>true,r=>{preimage=r});
    await saveIntroProfile(draft('newer profile'),scope);
    const newer=values.get(introKey);
    await expect(saveIntroProfile(proposed,scope,()=>true,preimage)).rejects.toBeInstanceOf(PersonalContextStorageError);
    expect(values.get(introKey)).toBe(newer);
  });
  it('rejects response when valid preimage becomes corrupt during provider request',async()=>{
    await saveIntroProfile(draft('before'),scope);
    let resolve!: (value:unknown)=>void;
    let started!:()=>void;
    const initiated=new Promise<void>(r=>started=r);
    fetchMock.mockImplementation(()=>{started();return new Promise(r=>resolve=r)});
    const request=createIntroProfileDraft('old proposal','en',scope);
    const assertion=expect(request).rejects.toBeInstanceOf(PersonalContextStorageError);
    await initiated;
    values.set(introKey,'{"corrupt":true}');
    resolve({ok:true,json:async()=>({reply:'{}'})});
    await assertion;
    expect(values.get(introKey)).toBe('{"corrupt":true}');
  });
  it('fails closed if a valid coach snapshot changes immediately before write',async()=>{
    const initial=JSON.stringify([valid]),changed=JSON.stringify([{...valid,id:'newer'}]);
    values.set(coachKey,initial);
    const get=localStorage.getItem;
    let reads=0;
    localStorage.getItem=key=>{
      if(key===coachKey&&++reads===2)values.set(coachKey,changed);
      return get(key);
    };
    await expect(askGeminiCoach('new',[],[],undefined,'en',scope,()=>true,valid)).rejects.toBeInstanceOf(PersonalContextStorageError);
    expect(values.get(coachKey)).toBe(changed);expect(fetchMock).not.toHaveBeenCalled();
  });
});
