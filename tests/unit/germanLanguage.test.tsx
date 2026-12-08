import React from 'react';
import {beforeEach,describe,expect,it} from 'vitest';
import {renderToString} from 'react-dom/server';
import {LanguageProvider} from '../../src/i18n';
import {CaptureChoiceModal} from '../../src/components/CaptureChoiceModal';
import {TodayHomeView} from '../../src/components/TodayHomeView';
import {NutritionTypeAnalysisView} from '../../src/components/NutritionTypeAnalysisView';
import {localizeStoredFoodName} from '../../src/utils/arabicFoodNames';
const noop=()=>{};
beforeEach(()=>{(globalThis as any).localStorage={getItem:(k:string)=>k==='rhythm_language_v1'?'de':null,setItem:()=>{}}});
describe('Legacy German preference resolves to English UI',()=>{
 it('renders the capture experience in English without legacy language controls',()=>{const html=renderToString(<LanguageProvider><CaptureChoiceModal isOpen onClose={noop} onFood={noop} onTellCary={noop}/></LanguageProvider>);expect(html).toContain('What would you like to capture?');expect(html).toContain('Photo');expect(html).toContain('Tell me');expect(html).not.toContain('Deutsch');expect(html).not.toContain('English');expect(html).not.toContain('Français');expect(html).not.toContain('data-language-option');});
 it('uses English capture accessibility labels without a language picker',()=>{const html=renderToString(<LanguageProvider><CaptureChoiceModal isOpen onClose={noop} onFood={noop} onTellCary={noop}/></LanguageProvider>);expect(html).toContain('aria-label="Close"');expect(html).not.toContain('aria-label="اختر اللغة"');expect(html).not.toContain('aria-label="Choose language"');expect(html).not.toContain('aria-label="Schließen"');});
 it('renders the Today home experience in English instead of falling back to legacy locales',()=>{const html=renderToString(<LanguageProvider><TodayHomeView moments={[]} checkIns={[]} onOpenAddModal={noop} onOpenSnack={noop} onOpenCheckInModal={noop as any} onSelectMoment={noop as any} onNavigateToCoach={noop} onNavigateToTypeAnalysis={noop} onNavigateToTimeline={noop}/></LanguageProvider>);expect(html).toContain('Welcome back');expect(html).toContain('Capture your day');expect(html).toContain('Your recent moments');expect(html).toContain('Add a moment');expect(html).toContain('Start with one small moment');expect(html).not.toContain('Willkommen zurück');expect(html).not.toContain('Deine letzten Momente');});
 it('renders the discoveries view in English without crashing',()=>{let html='';expect(()=>{html=renderToString(<LanguageProvider><NutritionTypeAnalysisView moments={[]} checkIns={[]} onOpenCheckIn={noop} onOpenAddMoment={noop}/></LanguageProvider>)}).not.toThrow();expect(html).toContain('Discoveries');expect(html).toContain('Observations, not labels');expect(html).toContain('without assigning you a food type');expect(html).not.toContain('الثعلب · المشاعر والطعام');expect(html).not.toContain('Fox · Feelings & Food');});
 it('does not turn stored food names into Arabic in German mode',()=>{expect(localizeStoredFoodName('Pizza','dinner','de')).toBe('Pizza');expect(localizeStoredFoodName('بيتزا','dinner','de')).toBe('Pizza');});
});
