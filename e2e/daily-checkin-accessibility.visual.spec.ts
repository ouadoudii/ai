import { expect, test, type Page } from './support/scopedTest';

async function seedPersonalPlan(page:Page){
  await page.addInitScript(()=>{
    localStorage.setItem('rhythm_language_v1','de');
    localStorage.setItem('cary_access_mode_v1','guest');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    localStorage.setItem('nimmapp_moments_v2','[]');
    localStorage.setItem('nimmapp_checkins_v2','[]');
    localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify({
      summary:'Du möchtest regelmäßiger essen und deine Energie besser verstehen.',
      priorities:['regelmäßiger essen','Energie verstehen'],
      preferences:['einfache Routinen'],
      rawIntro:'Ich esse oft spät und möchte verstehen, warum meine Energie am Nachmittag absackt.',
      confirmedAt:Date.now(),
      firstPlan:{
        title:'Mittag und Energie beobachten',
        rationale:'Du möchtest verstehen, wie dein Essrhythmus mit deiner Nachmittagsenergie zusammenhängt.',
        focusAreas:['Mittagessen','Nachmittagsenergie'],
        firstStep:'Halte beim nächsten Mittag-Check-in fest, was du gegessen hast und wie deine Energie danach ist.',
        phase:'midday'
      }
    }));
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  });
}

test('daily check-in traps keyboard focus, names sliders, and restores focus after Escape',async({page})=>{
  // The shared Playwright config already pins every browser project to a
  // deterministic midday timezone. Keep the browser clock untouched here:
  // installing or fixing page.clock before navigation can interfere with app
  // bootstrap/hydration on the mobile project. Seed the returning-user state
  // before the first scope is initialized; changing an already-bound mode
  // directly would deliberately be rejected by the product.
  await seedPersonalPlan(page);
  await page.goto('/');

  const trigger=page.getByTestId('personal-plan-start');
  await expect(trigger).toBeVisible();
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await trigger.click();

  await expect(page.locator('html')).toHaveAttribute('lang','ar');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');

  const dialog=page.getByRole('dialog');
  const closeButton=page.getByRole('button',{name:'إغلاق'});
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-labelledby','daily-checkin-title');
  await expect(dialog).toHaveAttribute('aria-describedby','daily-checkin-description');
  await expect(closeButton).toBeFocused();

  await expect(dialog.getByRole('slider',{name:'قبل الأكل، كم كان جوعك؟'})).toBeVisible();
  await expect(dialog.getByRole('slider',{name:'وبعدها، كم شعرت بالشبع؟'})).toBeVisible();
  await page.getByRole('button',{name:'خطوة أخيرة'}).click();
  await expect(dialog.getByRole('slider',{name:'كيف طاقتك الآن؟'})).toBeVisible();
  await page.getByRole('button',{name:'رجوع'}).click();

  // Returning from step two removes the focused Back button from the DOM. Put
  // focus on the first boundary explicitly, then verify Shift+Tab wraps to the
  // last focusable control and Tab wraps back to the first boundary.
  await closeButton.focus();
  await expect(closeButton).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button',{name:'خطوة أخيرة'})).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(closeButton).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.screenshot({path:'test-results/daily-checkin-accessible-sliders.png',fullPage:true});
});