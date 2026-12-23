import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileBottomNav } from '../../../src/components/MobileBottomNav';
import type { ActiveTab } from '../../../src/types';
import { trackUx } from '../../../src/utils/uxAnalytics';

vi.mock('../../../src/i18n', () => ({
  useLanguage: () => ({
    language: 'ar',
    t: (key: string) => ({
      mainNav: 'التنقّل الرئيسي',
      today: 'اليوم',
      add: 'أضف',
      navCoach: 'المرشد',
    }[key] ?? key),
  }),
}));
vi.mock('../../../src/utils/uxAnalytics', () => ({ trackUx: vi.fn() }));

type ElementProps = {
  children?: React.ReactNode;
  onClick?: () => void;
  'data-testid'?: string;
};
function hostButtons(node: React.ReactNode): React.ReactElement<ElementProps>[] {
  return React.Children.toArray(node).flatMap(child => {
    if (!React.isValidElement<ElementProps>(child)) return [];
    return child.type === 'button' ? [child] : hostButtons(child.props.children);
  });
}

const renderInRtl = (activeTab: ActiveTab, selectionOnly: boolean) =>
  renderToStaticMarkup(
    <div dir="rtl">
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={vi.fn()}
        onCapture={vi.fn()}
        favoriteCount={0}
        selectionOnly={selectionOnly}
      />
    </div>,
  );

describe('mobile dock route and visual selection contract', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    { selectionOnly: false, activeTab: 'coach', testId: 'mobile-bottom-coach-nav', label: 'المرشد', count: 6 },
    { selectionOnly: true, activeTab: 'timeline', testId: 'mobile-moments-nav', label: 'اليوميات', count: 5 },
    { selectionOnly: true, activeTab: 'type_analysis', testId: 'mobile-discoveries-nav', label: 'اكتشافاتك', count: 5 },
  ] as const)('renders a sole current destination and a decorative CSS-driven marker: $activeTab', ({
    selectionOnly, activeTab, testId, label, count,
  }) => {
    const html = renderInRtl(activeTab, selectionOnly);
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(count);
    expect(buttons.find(button => button.includes('data-testid="personal-data-export"')))
      .toContain('aria-label="تصدير بياناتي"');
    const active = buttons.filter(button => button.includes('aria-current="page"'));
    expect(active).toHaveLength(1);
    expect(active[0]).toContain(`data-testid="${testId}"`);
    expect(active[0]).toContain(`<span>${label}</span>`);
    expect(active[0]).toMatch(/<span[^>]*group-aria-\[current=page\]:bg-\[[^"]+[^>]*aria-hidden="true">\s*<svg/);
    expect(active[0]).toContain('group-aria-[current=page]:[stroke-width:2.75]');
    expect(buttons.find(button => button.includes('data-testid="primary-capture-button"')))
      .not.toContain('group-aria-[current=page]');
    if (selectionOnly) expect(html).not.toContain('data-testid="mobile-bottom-coach-nav"');
  });

  it('routes guest discoveries, journal and Today through the guest callback without analytics', async () => {
    const setActiveTab = vi.fn();
    const onGuestNavigate = vi.fn();
    const buttons = hostButtons(await MobileBottomNav({
      activeTab: 'today', setActiveTab, onGuestNavigate, onCapture: vi.fn(), favoriteCount: 0, selectionOnly: true,
    }));
    for (const id of ['mobile-discoveries-nav', 'mobile-moments-nav', 'mobile-today-nav']) {
      const handler = buttons.find(button => button.props['data-testid'] === id)?.props.onClick;
      expect(handler).toBeTypeOf('function');
      handler?.();
    }
    expect(onGuestNavigate.mock.calls).toEqual([['type_analysis'], ['timeline'], ['today']]);
    expect(setActiveTab).not.toHaveBeenCalled();
    expect(trackUx).not.toHaveBeenCalled();
  });

  it.each([false, true])('keeps navigation and capture callbacks in selectionOnly=%s', async selectionOnly => {
    const setActiveTab = vi.fn();
    const onCapture = vi.fn();
    // Language and telemetry are mocked above; inspect the component's emitted
    // host handlers without a DOM or a product-only test hook.
    const buttons = hostButtons(await MobileBottomNav({
      activeTab: 'today', setActiveTab, onCapture, favoriteCount: 0, selectionOnly,
    }));
    const action = (testId: string) => buttons.find(button => button.props['data-testid'] === testId)?.props.onClick;
    expect(action('mobile-moments-nav')).toBeTypeOf('function');
    expect(action('primary-capture-button')).toBeTypeOf('function');
    action('mobile-moments-nav')?.();
    action('primary-capture-button')?.();
    expect(setActiveTab).toHaveBeenCalledExactlyOnceWith('timeline');
    expect(onCapture).toHaveBeenCalledTimes(1);
    if (selectionOnly) {
      expect(action('mobile-bottom-coach-nav')).toBeUndefined();
      expect(trackUx).not.toHaveBeenCalled();
    } else {
      expect(action('mobile-bottom-coach-nav')).toBeTypeOf('function');
      expect(trackUx).toHaveBeenNthCalledWith(1, {
        eventName: 'nav_tapped', surface: 'bottom_nav', language: 'ar', metadata: { route: 'moments' },
      });
      expect(trackUx).toHaveBeenNthCalledWith(2, {
        eventName: 'add_tapped', surface: 'bottom_nav', language: 'ar', metadata: { source: 'bottom_nav' },
      });
      expect(trackUx).toHaveBeenCalledTimes(2);
    }
  });
});
