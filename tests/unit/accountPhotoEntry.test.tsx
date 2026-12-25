import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../../src/i18n';
import { TodayHomeView } from '../../src/components/TodayHomeView';
import { VisualMealDialog } from '../../src/components/VisualMealDialog';
import { getLocalDateKey } from '../../src/utils/dateKey';
import type { Scope } from '../../src/auth/journalScope';
import type { FoodMoment } from '../../src/types';

const noop = () => undefined;
const meal = (id: string, date: string): FoodMoment => ({ id, date, title: 'Meal', label: '', category: 'lunch', time: '', location: '', imageUrl: '', tags: [], createdAt: 1 });
const scope = (mode: Scope['mode']): Scope => ({ mode, generation: 'synthetic', accountId: mode === 'account' || mode === 'locked-account' ? 'test' : null });
const locale = (language: 'ar' | 'en') => vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rhythm_ui_language_v2' ? language : null });
const render = (mode: Scope['mode'] | undefined, moments: FoodMoment[], withActions = true) => renderToStaticMarkup(
  <LanguageProvider><TodayHomeView scope={mode ? scope(mode) : undefined} moments={moments} recordedMoments={moments} checkIns={[]}
    onReviewToday={noop} onOpenAccountPhoto={withActions ? noop : undefined} onOpenAccountJournal={withActions ? noop : undefined}
    onOpenAddModal={noop} onOpenVoiceJournal={noop} onOpenSnack={noop} onOpenCheckInModal={noop} onSelectMoment={noop}
    onNavigateToCoach={noop} onNavigateToTypeAnalysis={noop} onNavigateToTimeline={noop}/></LanguageProvider>,
);
afterEach(() => vi.unstubAllGlobals());

describe('account photo entry is an additive Today shortcut', () => {
  it.each([['en', 'Log a meal with a photo', 'Today’s meals', 'Journal'], ['ar', 'سجّل وجبة بالصورة', 'وجبات اليوم', 'اليوميات']] as const)('uses distinct actions alongside voice with evidence-based day label (%s)', (language, photoLabel, todayLabel, emptyLabel) => {
    locale(language);
    const html = render('account', [meal('real', getLocalDateKey())]);
    const actions = html.match(/data-testid="account-today-photo-actions"[\s\S]*?<\/div>/)?.[0];
    expect(actions).toContain(photoLabel);
    expect(actions).toContain(todayLabel);
    expect(actions).toContain('data-testid="today-account-photo"');
    expect(actions).toContain('data-testid="today-account-journal"');
    expect(html.indexOf('data-testid="voice-home-mic"')).toBeLessThan(html.indexOf('data-testid="account-today-photo-actions"'));
    for (const rows of [[], [meal('yesterday', '2020-01-01')], [meal('moment-1', getLocalDateKey())]]) {
      const fallback = render('account', rows).match(/data-testid="account-today-photo-actions"[\s\S]*?<\/div>/)?.[0];
      expect(fallback).toContain(emptyLabel);
      expect(fallback).not.toContain(todayLabel);
    }
  });
  it('does not render new controls for guest, locked/blocked/choice or missing verified callbacks', () => {
    locale('en');
    for (const mode of [undefined, 'guest', 'locked-account', 'choice', 'blocked'] as const) {
      expect(render(mode, [])).not.toContain('account-today-photo-actions');
    }
    expect(render('account', [], false)).not.toContain('account-today-photo-actions');
  });
  it.each([['en', 'Your photo is saved in your journal and may sync to your account. It is not automatically analyzed.', 'Your photo stays on this device and is not analyzed.'], ['ar', 'تُحفظ صورتك في يومياتك وقد تتم مزامنتها مع حسابك. ولا تُحلَّل تلقائياً.', 'تبقى الصورة على هذا الجهاز ولا يتم تحليلها.']] as const)('discloses ordinary account synchronization before selecting a photo; guest copy stays unchanged (%s)', (language, ownerCopy, guestCopy) => {
    locale(language);
    const dialog = (accountJournal: boolean) => renderToStaticMarkup(<LanguageProvider><VisualMealDialog initialMoment={null} accountJournal={accountJournal} onSave={()=>true} onClose={noop}/></LanguageProvider>);
    const account = dialog(true), guest = dialog(false);
    expect(account).toContain(ownerCopy);
    expect(account).not.toContain(guestCopy);
    expect(account.indexOf(ownerCopy)).toBeLessThan(account.indexOf('data-testid="visual-meal-file"'));
    expect(account).toMatch(/aria-describedby="[^"]+"/);
    expect(guest).toContain(guestCopy);
    expect(guest).not.toContain(ownerCopy);
  });
});
