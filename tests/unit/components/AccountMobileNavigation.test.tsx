import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileBottomNav } from '../../../src/components/MobileBottomNav';
import type { ActiveTab } from '../../../src/types';
import { trackUx } from '../../../src/utils/uxAnalytics';

const locale = vi.hoisted(() => ({ value: 'en' as 'en' | 'ar' }));
vi.mock('../../../src/i18n', () => ({ useLanguage: () => ({ language: locale.value, t: (key:string) => key === 'today' ? (locale.value === 'ar' ? 'اليوم' : 'Today') : key }) }));
vi.mock('../../../src/utils/uxAnalytics', () => ({ trackUx: vi.fn() }));
const ids = ['mobile-today-nav','mobile-moments-nav','mobile-discoveries-nav','mobile-history-nav','mobile-profile-nav'];
const tabs:ActiveTab[] = ['today','timeline','type_analysis','calendar','profile'];
type ElementProps = {children?:React.ReactNode;onClick?:()=>void;'data-testid'?:string};
function buttons(node:React.ReactNode):React.ReactElement<ElementProps>[] { return React.Children.toArray(node).flatMap(child=>React.isValidElement<ElementProps>(child)?child.type==='button'?[child]:buttons(child.props.children):[]); }
const props = () => ({activeTab:'today' as ActiveTab,setActiveTab:vi.fn(),onCapture:vi.fn(),favoriteCount:0,accountAccess:()=>true,onAccountNavigate:vi.fn()});
describe('verified account mobile destinations',()=>{
  beforeEach(()=>vi.clearAllMocks());
  for(const lang of ['en','ar'] as const){
    it(`has precisely the five ordered, localized destinations and current states in ${lang}`,()=>{
      locale.value=lang;
      for(const tab of [...tabs,'coach'] as ActiveTab[]){
        const html=renderToStaticMarkup(<MobileBottomNav {...props()} activeTab={tab}/>);
        const entries=html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)??[];
        expect(entries.map(x=>x.match(/data-testid="([^"]+)"/)?.[1])).toEqual(ids);
        expect(entries.filter(x=>x.includes('aria-current="page"'))).toHaveLength(tab==='coach'?0:1);
        expect(entries[2]).toContain(`<span class="max-w-full whitespace-nowrap">${lang==='ar'?'اكتشافاتك':'Insights'}</span>`);
        expect(entries[3]).toContain(`aria-label="${lang==='ar'?'السجل والتقويم':'Calendar and history'}"`);
        expect(entries[4]).toContain(`aria-label="${lang==='ar'?'ملفي الشخصي':'My profile'}"`);
        expect(entries.every(x=>x.includes('aria-hidden="true"')&&x.includes('min-h-[58px]')&&x.includes('focus-visible:outline'))).toBe(true);
        expect(html).not.toContain('personal-data-export');expect(html).not.toContain('primary-capture-button');expect(html).not.toContain('mobile-bottom-coach-nav');
      }
    });
  }
  it('rechecks access before every click, with existing navigation telemetry only',async()=>{
    const p=props();let allowed=true;const entries=buttons(await MobileBottomNav({...p,accountAccess:()=>allowed}));
    expect(entries.map(x=>x.props['data-testid'])).toEqual(ids);
    entries.forEach(x=>x.props.onClick?.());expect(p.onAccountNavigate.mock.calls).toEqual(tabs.map(x=>[x]));expect(p.setActiveTab).not.toHaveBeenCalled();expect(trackUx).toHaveBeenCalledTimes(3);
    allowed=false;entries.forEach(x=>x.props.onClick?.());expect(p.onAccountNavigate).toHaveBeenCalledTimes(5);expect(p.setActiveTab).not.toHaveBeenCalled();expect(trackUx).toHaveBeenCalledTimes(3);expect(p.onCapture).not.toHaveBeenCalled();
    expect(await MobileBottomNav({...p,accountAccess:()=>false})).toBeNull();
    expect(await MobileBottomNav({...p,onAccountNavigate:undefined})).toBeNull();
    expect(await MobileBottomNav({...p,accountAccess:undefined})).toBeNull();
  });
});
