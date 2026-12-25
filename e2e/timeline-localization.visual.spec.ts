import { expect, test } from './support/scopedTest';

const cases=[
  {language:'en'},
  {language:'fr'},
  {language:'ar'},
] as const;

// Legacy locale values must not change the visible Arabic-only interface.

for(const scenario of cases){
  test(`My moments chronology stays Arabic with persisted ${scenario.language} locale`,async({page},testInfo)=>{
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(({language})=>{
      const now=new Date();
      const date=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
      localStorage.setItem('rhythm_language_v1',language);
      localStorage.setItem('cary_access_mode_v1','guest');
      localStorage.setItem('cary_onboarding_v2_complete','true');
      localStorage.setItem('rhythm_voice_entry_seen_v1','true');
      localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify({summary:'Track my rhythm.',priorities:[],preferences:[],rawIntro:'Track my rhythm.',confirmedAt:Date.now(),firstPlan:{title:'Observe',rationale:'Notice patterns.',focusAreas:[],firstStep:'Capture the next check-in.',phase:'midday'}}));
      localStorage.setItem('nimmapp_checkins_v2','[]');
      localStorage.setItem('nimmapp_moments_v2',JSON.stringify([{id:'timeline-localization',title:'Pizza',label:'Mittagessen',category:'lunch',date,time:'12:30',location:'Nicht angegeben',imageUrl:'',rating:5,mood:'satisfied',tags:['Erfasst','midday','source-checkin:user-checkin-timeline'],coachFeedback:{title:'Erfasst',message:'Eigene Notiz',type:'praise',badge:'Check-in'},createdAt:Date.now()}]));
      sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
    },{language:scenario.language});
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang','ar');
    await expect(page.locator('html')).toHaveAttribute('dir','rtl');
    await page.getByTestId('mobile-moments-nav').click();
    await expect(page.getByRole('heading',{name:'اليوميات والتسلسل الزمني'})).toBeVisible();
    await expect(page.getByText('الأرشيف الزمني')).toBeVisible();
    await expect(page.getByRole('button',{name:'إضافة تدوينة'})).toBeVisible();
    const timeline=page.getByTestId('moments-timeline');
    await expect(timeline).toContainText('اليوم');
    await expect(timeline).toContainText('غداء');
    await expect(timeline).toContainText('غير محدد');
    await expect(timeline).not.toContainText('Chronologisches Archiv');
    await expect(page.getByTestId('timeline-image-fallback-timeline-localization')).toBeVisible();
    await expect(timeline.locator('img[alt="Pizza"]')).toHaveCount(0);
    await page.screenshot({path:testInfo.outputPath(`timeline-${scenario.language}.png`),fullPage:true});
  });
}