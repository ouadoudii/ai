import { expect, test } from './support/scopedTest';

for (const viewport of [{name:'mobile',width:390,height:844},{name:'desktop',width:1280,height:900}] as const) {
  for (const language of ['en','de','fr','ar'] as const) {
    const scenario={language,category:'العشاء',location:'المكان',rating:'التقييم',body:'إشارات الجسم',hunger:'الجوع قبل الأكل',fullness:'الشبع بعد الأكل',energy:'الطاقة بعد الأكل',note:'ملاحظة',share:'مشاركة',edit:'تعديل',close:'إغلاق',favorite:'مفضلة',remove:'حذف',confirm:/Harira maison.*لا يمكن التراجع/};
    test(`moment detail uses Arabic chrome for legacy ${scenario.language} and confirms deletion on ${viewport.name}`, async ({page},testInfo) => {
      await page.setViewportSize(viewport);
      await page.addInitScript(({language}) => {
        const now=new Date(); const date=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
        localStorage.setItem('rhythm_language_v1',language); localStorage.setItem('cary_access_mode_v1','guest'); localStorage.setItem('cary_onboarding_v2_complete','true'); localStorage.setItem('rhythm_voice_entry_seen_v1','true');
        localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify({summary:'Track.',priorities:[],preferences:[],rawIntro:'Track.',confirmedAt:Date.now(),firstPlan:{title:'Observe',rationale:'Notice.',focusAreas:[],firstStep:'Capture.',phase:'evening'}}));
        localStorage.setItem('nimmapp_checkins_v2','[]');
        localStorage.setItem('nimmapp_moments_v2',JSON.stringify([{id:'detail-locale',title:'Harira maison',label:'Dinner',category:'dinner',date,time:'19:15',location:'',imageUrl:'',rating:4,mood:'satisfied',hungerLevel:2,fullnessLevel:4,energyAfter:'energized',notes:'User note محفوظة',tags:[],createdAt:Date.now()}]));
        sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
        // Real journal lock holds async bootstrap before either responsive
        // navigation exists. This deterministically exercises the old race.
        void navigator.locks.request('rhythm-device-journal-v1', async () => {
          await new Promise<void>(release => {
            (window as Window & { releaseDetailBoot?: () => void }).releaseDetailBoot = release;
          });
        });
      },{language:scenario.language});
      await page.goto('/');
      await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.some(lock=>lock.name==='rhythm-device-journal-v1'))).toBe(true);
      const mobileNav=page.getByTestId('mobile-moments-nav');
      const desktopNav=page.getByTestId('desktop-moments-nav');
      // Both are absent while boot waits: the former isVisible() branch
      // necessarily chose the desktop fallback even on a mobile viewport.
      await expect(mobileNav).toHaveCount(0);
      await expect(desktopNav).toHaveCount(0);
      // The photo-edit and keyboard specs used the opposite branch, and
      // voice specs used the same transient visibility of capture controls.
      const desktopCapture=page.getByTestId('desktop-capture-button');
      const mobileCapture=page.getByTestId('primary-capture-button');
      await expect(desktopCapture).toHaveCount(0);
      await expect(mobileCapture).toHaveCount(0);
      expect(await page.evaluate(()=>matchMedia('(min-width: 768px)').matches)).toBe(viewport.name==='desktop');
      const target=viewport.name==='mobile'?mobileNav:page.getByRole('navigation',{name:'التنقل الرئيسي'}).getByRole('button',{name:'لحظات',exact:true});
      await page.evaluate(() => (window as Window & { releaseDetailBoot?: () => void }).releaseDetailBoot?.());
      await expect(target).toBeVisible();
      await expect(viewport.name==='mobile'?desktopNav:mobileNav).toBeHidden();
      await expect(viewport.name==='mobile'?mobileCapture:desktopCapture).toBeVisible();
      await expect(viewport.name==='mobile'?desktopCapture:mobileCapture).toBeHidden();
      await target.click();
      await page.getByText('Harira maison').first().click();
      await expect(page.locator('html')).toHaveAttribute('lang','ar');
      await expect(page.locator('html')).toHaveAttribute('dir','rtl');
      const modal=page.getByTestId('moment-detail-modal');
      await expect(modal.getByTestId('moment-detail-category')).toHaveText(scenario.category);
      await expect(modal.getByText(scenario.location,{exact:true})).toBeVisible();
      await expect(modal.getByText(scenario.rating,{exact:true})).toBeVisible();
      await expect(modal.getByText(scenario.body,{exact:true})).toBeVisible();
      await expect(modal.getByText(scenario.hunger,{exact:true})).toBeVisible();
      await expect(modal.getByText(scenario.fullness,{exact:true})).toBeVisible();
      await expect(modal.getByText(scenario.energy,{exact:true})).toBeVisible();
      await expect(modal.getByText(scenario.note,{exact:true})).toBeVisible();
      await expect(modal.getByRole('button',{name:scenario.close})).toBeVisible();
      await expect(modal.getByRole('button',{name:scenario.favorite})).toBeVisible();
      await expect(modal.getByRole('button',{name:scenario.share})).toBeVisible();
      await expect(modal.getByRole('button',{name:scenario.edit})).toBeVisible();
      await expect(modal.getByRole('button',{name:scenario.remove})).toBeVisible();
      await expect(modal.getByText('User note محفوظة')).toBeVisible();
      page.once('dialog',async dialog=>{expect(dialog.type()).toBe('confirm');expect(dialog.message()).toMatch(scenario.confirm);await dialog.dismiss();});
      await modal.getByRole('button',{name:scenario.remove}).click();
      await expect(modal).toBeVisible();
      expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_moments_v2')||'[]')[0])).toMatchObject({id:'detail-locale',title:'Harira maison',notes:'User note محفوظة'});
      await expect(page.getByText('Harira maison').first()).toBeVisible();
      await page.screenshot({path:testInfo.outputPath(`moment-detail-${scenario.language}-${viewport.name}.png`),fullPage:true});
    });
  }
}
