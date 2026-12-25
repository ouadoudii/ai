import { expect, test } from './support/scopedTest';

const profile={summary:'I want to understand my rhythm.',priorities:[],preferences:[],rawIntro:'I want to understand my rhythm.',confirmedAt:Date.now(),firstPlan:{title:'Observe your rhythm',rationale:'Notice what repeats.',focusAreas:[],firstStep:'Capture your next midday check-in.',phase:'midday'}};
const acknowledgementStorageKey='moment.guardian.acknowledged-occurrences.v1';

const prepare=async(page:any)=>{await page.addInitScript((profile)=>{
  localStorage.setItem('rhythm_language_v1','de');
  localStorage.setItem('cary_access_mode_v1','guest');
  localStorage.setItem('cary_onboarding_v2_complete','true');
  localStorage.setItem('rhythm_voice_entry_seen_v1','true');
  localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify(profile));
  localStorage.setItem('nimmapp_moments_v2','[]');
  localStorage.setItem('nimmapp_checkins_v2','[]');
  sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
},profile);};

for(const viewport of [{name:'desktop',width:1280,height:900},{name:'mobile',width:390,height:844}]){
  test(`Guardian demo dismissals stay session-only and other scenarios remain actionable on ${viewport.name}`,async({page},testInfo)=>{
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await prepare(page);
    await page.goto('/');
    await page.getByTestId(viewport.name==='desktop'?'desktop-coach-nav':'mobile-coach-nav').click();
    const guardian=page.getByTestId('guardian');
    await expect(page.locator('html')).toHaveAttribute('dir','rtl');
    await expect(guardian).not.toContainText('اختبار تنبيه');

    await guardian.getByRole('button',{name:'تجربة لطيفة'}).click();
    await guardian.getByRole('button',{name:/الأكل تحت الضغط/}).click();
    const resolve=guardian.getByRole('button',{name:/إخفاء الفكرة/});
    await expect(resolve.first()).toBeVisible();
    for(let remaining=await resolve.count();remaining>0;remaining--){
      await resolve.first().click();
      await expect(resolve).toHaveCount(remaining-1);
    }
    // Synthetic dismissals must never be written to the user's private acknowledgement store.
    const personalStoreAfterDemo = await page.evaluate((key) => localStorage.getItem(key), acknowledgementStorageKey);
    expect(personalStoreAfterDemo).toBeNull();
    await expect(guardian.getByText('هنا متى احتجت')).toBeVisible({timeout:10_000});

    await page.reload();
    await page.getByTestId(viewport.name==='desktop'?'desktop-coach-nav':'mobile-coach-nav').click();
    await expect(page.locator('html')).toHaveAttribute('dir','rtl');
    await guardian.getByRole('button',{name:'تجربة لطيفة'}).click();
    await guardian.getByRole('button',{name:/الأكل تحت الضغط/}).click();
    // The demo is intentionally session-only: the same example is available after reload.
    await expect(guardian.getByRole('button',{name:/إخفاء الفكرة/}).first()).toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), acknowledgementStorageKey)).toBe(personalStoreAfterDemo);

    // Switching to a different synthetic occurrence must not inherit dismissed demo state.
    await guardian.getByRole('button',{name:/إعادة ضبط/}).click();
    await guardian.getByRole('button',{name:/نوم أقل من المعتاد/}).click();
    await expect(guardian.getByRole('button',{name:/إخفاء الفكرة: قد تحتاج إلى بعض الراحة اليوم/}).first()).toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), acknowledgementStorageKey)).toBe(personalStoreAfterDemo);
    await page.screenshot({path:testInfo.outputPath(`guardian-acknowledgement-${viewport.name}.png`),fullPage:true});
  });
}
