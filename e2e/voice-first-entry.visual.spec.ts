import { expect, test } from './support/scopedTest';

type LegacyLanguage='en'|'ar'|'de'|'fr';

const legacyLanguages:LegacyLanguage[]=['de','en','fr','ar'];
const arabic={prompt:'ما الذي أتى بك إلينا؟ احكِ لي قليلاً عنك.',start:'ابدأ بالكلام',type:'أفضل الكتابة',form:'نموذج سريع'};

async function seedNewUser(page:any,language:LegacyLanguage){
  await page.addInitScript(({language})=>{
    localStorage.setItem('rhythm_language_v1',language);
    localStorage.setItem('cary_access_mode_v1','guest');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('nimmapp_moments_v2','[]');
    localStorage.setItem('nimmapp_checkins_v2','[]');
    if(sessionStorage.getItem('required_intro_test_seeded')!=='true'){
      localStorage.removeItem('rhythm_e2e_intro_fixture');
      sessionStorage.setItem('required_intro_test_seeded','true');
    }
    localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{language});
}

for(const legacyLanguage of legacyLanguages){
  test(`legacy ${legacyLanguage} requires the Arabic onboarding path`,async({page})=>{
    await seedNewUser(page,legacyLanguage);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang','ar');
    await expect(page.locator('html')).toHaveAttribute('dir','rtl');
    const overlay=page.getByTestId('voice-first-entry-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByRole('heading',{name:arabic.prompt,exact:true})).toBeVisible();
    const mic=overlay.getByRole('button',{name:arabic.start,exact:true});
    const type=overlay.getByRole('button',{name:arabic.type,exact:true});
    const form=overlay.getByRole('button',{name:arabic.form,exact:true});
    await expect(mic).toBeFocused();
    await page.keyboard.press('Tab');await expect(type).toBeFocused();
    await page.keyboard.press('Tab');await expect(form).toBeFocused();
    await page.keyboard.press('Tab');await expect(mic).toBeFocused();
    await expect(overlay.getByText(/later|später|لاحق|plus tard/i)).toHaveCount(0);
    await expect(page.locator('#root')).toHaveAttribute('inert','');
  });
}

test('closing profile voice capture returns to the required gate',async({page})=>{
  await seedNewUser(page,'de');
  await page.goto('/');
  await page.getByTestId('voice-first-entry-mic').click();
  await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
  await expect(page.locator('[data-profile-onboarding="true"]')).toBeVisible();
  await page.getByRole('button',{name:'رجوع'}).click();
  await expect(page.getByTestId('voice-first-entry-overlay')).toBeVisible();
  await expect(page.locator('#root')).toHaveAttribute('inert','');
});

test('closing free writing returns to the required gate',async({page})=>{
  await seedNewUser(page,'de');
  await page.goto('/');
  await page.getByTestId('voice-first-entry-type').click();
  await expect(page.getByTestId('profile-intro-modal')).toBeVisible();
  await page.getByRole('button',{name:'رجوع'}).click();
  await expect(page.getByTestId('voice-first-entry-overlay')).toBeVisible();
  await expect(page.locator('#root')).toHaveAttribute('inert','');
});

test('typing path creates a semantic personal plan and unlocks only after confirmation',async({page})=>{
  await seedNewUser(page,'de');
  await page.route('**/api/coach-chat',async route=>{
    const body=JSON.parse(route.request().postData()||'{}');
    expect(body.query).toContain('Choose the plan semantically from the whole message');
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({reply:JSON.stringify({
      summary:'تريد أن تفهم يومك بوعي أكبر.',priorities:['الأكل بانتظام','فهم الطاقة'],preferences:['روتين بسيط'],
      firstPlan:{title:'مراقبة الغداء والطاقة',rationale:'نبدأ من العلاقة التي لاحظتها بنفسك.',focusAreas:['الغداء','طاقة بعد الظهر'],firstStep:'سجّل ما أكلته وطاقة جسمك في تسجيل الظهر القادم.',phase:'midday'}
    })})});
  });
  await page.goto('/');
  await page.getByTestId('voice-first-entry-type').click();
  await page.getByTestId('profile-intro-textarea').fill('آكل غالباً في أوقات غير منتظمة وأريد أن أفهم لماذا تنخفض طاقتي بعد الظهر. الروتين البسيط يناسبني.');
  await page.getByTestId('profile-intro-build').click();
  await expect(page.getByRole('heading',{name:'هكذا فهمتك'})).toBeVisible();
  await expect(page.getByTestId('personal-first-plan')).toContainText('مراقبة الغداء والطاقة');
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation)))).toBeNull();
  await page.getByTestId('profile-confirm').click();
  await expect.poll(()=>page.evaluate(()=>Boolean(localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation))))).toBe(true);
  await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'سجّل لحظة',exact:true}).filter({visible:true}).first()).toBeVisible();
});

test('quick form persists context and unlocks the app',async({page})=>{
  await seedNewUser(page,'de');
  await page.route('**/api/coach-chat',async route=>{
    const body=JSON.parse(route.request().postData()||'{}');
    expect(body.query).toContain('الجوع الآن: 4/5');
    expect(body.query).toContain('الطاقة الآن: 2/5');
    expect(body.query).toContain('الوزن (اختياري): 82 كغ');
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({reply:JSON.stringify({summary:'تريد مزيداً من الاستقرار في يومك.',priorities:['فهم الجوع'],preferences:['خطوات بسيطة'],firstPlan:{title:'مراقبة الجوع',rationale:'نبدأ من يومك المعتاد.',focusAreas:['الجوع','الطاقة'],firstStep:'راقب الجوع والطاقة في تسجيلك القادم.',phase:'midday'}})})});
  });
  await page.goto('/');
  await page.getByTestId('voice-first-entry-form').click();
  await page.getByTestId('onboarding-goal').fill('أريد أن أفهم جوعي بشكل أفضل.');
  const weight = page.getByTestId('onboarding-weight');
  await weight.focus();
  await weight.pressSequentially('8');
  await expect(weight).toHaveValue('8');
  // A stale zero caret on the first controlled-input render reverses 82 to 28.
  // Assert the real cursor position on both desktop and Android before typing 2.
  await expect.poll(() => weight.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(1);
  await weight.pressSequentially('2');
  await expect(weight).toHaveValue('82');
  await expect.poll(() => weight.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(2);
  // Editing at the start must remain possible: the guard is only for an empty field.
  await weight.press('Home');
  await weight.pressSequentially('7');
  await expect(weight).toHaveValue('782');
  await weight.press('Backspace');
  await expect(weight).toHaveValue('82');
  await page.getByTestId('onboarding-hunger').fill('4');
  await page.getByTestId('onboarding-energy').fill('2');
  await page.getByTestId('onboarding-rhythm').selectOption('irregular');
  await page.getByTestId('onboarding-form-save').click();
  await expect.poll(()=>page.evaluate(()=>Boolean(localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation))))).toBe(true);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation))||'{}'));
  expect(saved.rawIntro).toContain('82 كغ');
  expect(saved.rawIntro).toContain('الجوع الآن: 4/5');
  expect(saved.rawIntro).toContain('الطاقة الآن: 2/5');
  await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'سجّل لحظة',exact:true}).filter({visible:true}).first()).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
});

test('quick form same-tick double activation submits profile generation once',async({page},testInfo)=>{
  await seedNewUser(page,'en');
  let calls=0;
  await page.route('**/api/coach-chat',async route=>{
    calls+=1;
    await new Promise(resolve=>setTimeout(resolve,250));
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({reply:JSON.stringify({summary:'تريد طاقة أكثر استقراراً.',priorities:['الطاقة'],preferences:['خطوات بسيطة'],firstPlan:{title:'تتبّع الطاقة',rationale:'ابدأ بما تلاحظه.',focusAreas:['الطاقة'],firstStep:'لاحظ طاقتك في تسجيلك القادم.',phase:'midday'}})})});
  });
  await page.goto('/');
  await page.getByTestId('voice-first-entry-form').click();
  await page.getByTestId('onboarding-goal').fill('أريد طاقة أكثر استقراراً.');
  await page.getByTestId('onboarding-form-save').evaluate((button:HTMLButtonElement)=>{button.click();button.click();});
  await expect.poll(()=>calls).toBe(1);
  await expect.poll(()=>page.evaluate(()=>Boolean(localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation))))).toBe(true);
  await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath('onboarding-double-submit-guard.png'),fullPage:true});
});

for (const [script, enteredWeight] of [
  ['Arabic-Indic', '٨٢٫٥'],
  ['Persian', '۸۲٫۵'],
] as const) {
  test(`quick form accepts ${script} numerals and stores normalized weight`, async ({ page }) => {
    await seedNewUser(page, 'en');
    await page.route('**/api/coach-chat', async route => {
      const body = JSON.parse(route.request().postData() || '{}');
      expect(body.query).toContain('الوزن (اختياري): 82.5 كغ');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reply: JSON.stringify({
            summary: 'أريد متابعة صحتي.',
            priorities: ['متابعة الوزن'],
            preferences: ['خطوات بسيطة'],
            firstPlan: {
              title: 'متابعة يومية',
              rationale: 'نبدأ بالملاحظة.',
              focusAreas: ['الوزن'],
              firstStep: 'سجّل ما تلاحظه اليوم.',
              phase: 'midday',
            },
          }),
        }),
      });
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByTestId('voice-first-entry-form').click();
    await page.getByTestId('onboarding-goal').fill('أريد متابعة صحتي.');
    const weight = page.getByTestId('onboarding-weight');
    // The surrounding form is RTL; numeric typing must keep a logical LTR caret
    // so Arabic-Indic and Persian digits are not inserted in reverse order.
    await expect(weight).toHaveAttribute('dir', 'ltr');
    await weight.focus();
    // Wait for React's controlled input to commit each character before the next key.
    // A burst can lose a character when validation re-renders between key events.
    let typedWeight = '';
    for (const character of enteredWeight) {
      await weight.pressSequentially(character);
      typedWeight += character;
      await expect(weight).toHaveValue(typedWeight);
      await expect
        .poll(() =>
          weight.evaluate((input: HTMLInputElement) => input.selectionStart),
        )
        .toBe(typedWeight.length);
    }
    await expect(weight).toHaveValue(enteredWeight);
    await expect(weight).not.toHaveAttribute('aria-invalid', 'true');
    await page.getByTestId('onboarding-form-save').click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation)))).not.toBeNull();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation)) || '{}'));
    expect(saved.rawIntro).toContain('82.5 كغ');
    await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
  });
}

for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test(`deferred form autofocus respects an already focused weight field on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await seedNewUser(page, 'ar');
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByTestId('voice-first-entry-form').click();
    const weight = page.getByTestId('onboarding-weight');
    await weight.focus();
    await expect(weight).toBeFocused();
    // Allow the dialog's deferred initial-focus frame to settle after the
    // user has already chosen the optional weight field.
    await page.evaluate(() => new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));
    await expect(weight).toBeFocused();
    await weight.pressSequentially('٨');
    await expect(weight).toHaveValue('٨');
    await weight.pressSequentially('٢');
    await expect(weight).toHaveValue('٨٢');
    await weight.pressSequentially('٫٥');
    await expect(weight).toHaveValue('٨٢٫٥');
    await expect.poll(() => weight.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(4);
    await expect(weight).not.toHaveAttribute('aria-invalid', 'true');
    expect(await page.evaluate(() => localStorage.getItem('rhythm_intro_profile_v2:guest:'+encodeURIComponent(JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'{}').generation)))).toBeNull();
  });
}
