import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonalPlanHomeCard } from '../../src/components/PersonalPlanHomeCard';
import type { IntroProfile } from '../../src/utils/introProfile';
import { testGuestScope,installPersonalScopeFixture } from '../support/personal-scope-fixture';

const store = new Map<string,string>();

const profile:IntroProfile={summary:'Test',priorities:[],preferences:[],rawIntro:'Test',confirmedAt:1,firstPlan:{title:'Your first step',rationale:'Test',focusAreas:[],firstStep:'Notice',phase:'midday'}};
const lunch=(id:string,time:string)=>({id,title:'Lunch',category:'lunch',time,date:'2026-09-29',createdAt:1}) as any;

describe('PersonalPlanHomeCard live state',()=>{
  beforeEach(()=>{
    store.clear();
    store.set('nimmapp_moments_v2',JSON.stringify([]));
    store.set('nimmapp_checkins_v2',JSON.stringify([]));
    installPersonalScopeFixture(store);
  });

  it('derives priorities from current props instead of the stale persisted snapshot',()=>{
    const stale=renderToStaticMarkup(<PersonalPlanHomeCard profile={profile} scope={testGuestScope} onStart={vi.fn()} moments={[]} checkIns={[]} completedPhases={new Set()} hour={13}/>);
    expect(stale).not.toContain('data-testid="today-priorities"');

    const liveMoments=[lunch('live-1','14:20'),lunch('live-2','14:35'),lunch('live-3','14:10')];
    const fresh=renderToStaticMarkup(<PersonalPlanHomeCard profile={profile} scope={testGuestScope} onStart={vi.fn()} moments={liveMoments} checkIns={[]} completedPhases={new Set()} hour={13}/>);
    expect(fresh).toContain('data-testid="today-priorities"');
    expect(JSON.parse(store.get('nimmapp_moments_v2')||'[]')).toEqual([]);
  });
});
