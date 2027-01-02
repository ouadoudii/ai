import {test,expect,type Page,type BrowserContext} from '@playwright/test';

// Direct fixture: no returning-user test marker and no real providers/auth.
test.use({storageState:{cookies:[],origins:[]}});
const owner='synthetic-integrity-owner';
const coachKey='moment.coach.session.v2:account:'+owner;
const introKey='rhythm_intro_profile_v2:account:'+owner;
const validChat={id:'prior',sender:'user',text:'SYNTHETIC_OWNED_PRIOR_CHAT',timestamp:'10:00'};
const validIntro=(locale:'ar'|'en')=>{
  const label=locale==='ar'?'ملفي الشخصي المحفوظ':'My saved personal profile';
  return {summary:label,priorities:[],preferences:[],rawIntro:label,firstPlan:{title:label,rationale:label,focusAreas:[],firstStep:label,phase:'midday'},confirmedAt:123};
};
async function setup(context:BrowserContext,baseURL:string,locale:'ar'|'en',posts:any[]){
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL+'/api/coach-chat')){
      posts.push(route.request().postDataJSON());
      return route.fulfill({status:200,json:{reply:locale==='ar'?'يمكنك ملاحظة طاقتك بعد الوجبة.':'You can observe your energy after your meal.'}});
    }
    if(url.startsWith(baseURL+'/api/'))return route.fulfill({status:200,json:{}});
    if(url.startsWith(baseURL))return route.continue();
    if(url.includes('/rest/v1/cary_memory'))return route.request().method()==='POST'?route.fulfill({status:201,body:''}):route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    return route.abort();
  });
  await context.addInitScript(({owner,locale,profile})=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2',locale);
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:owner,email:owner+'@example.invalid'},access_token:'synthetic',refresh_token:'synthetic-refresh',expires_at:4102444800}));
    localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'synthetic-integrity-generation',mode:'account',accountId:owner}));
    localStorage.setItem('rhythm_intro_profile_v2:account:'+owner,JSON.stringify(profile));
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{owner,locale,profile:validIntro(locale)});
}
const account=async(page:Page)=>await expect(page.getByRole('button',{name:/Open account|فتح الحساب/})).toContainText(owner+'@example.invalid');
const coach=async(page:Page)=>page.getByTestId('desktop-coach-nav').or(page.getByTestId('mobile-coach-nav')).filter({visible:true}).click();
const today=async(page:Page)=>page.getByRole('button',{name:/^(Today|اليوم)$/}).filter({visible:true}).first().click();
const getRaw=(page:Page,key:string)=>page.evaluate(k=>localStorage.getItem(k),key);
const setRaw=(page:Page,key:string,raw:string)=>page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});
const coachAlert=(page:Page)=>page.getByRole('alert').filter({hasText:/Could not safely open or save|تعذر فتح المحادثة/});
const sendButton=(page:Page)=>page.getByRole('button',{name:/Send question|إرسال السؤال/});

for(const locale of ['ar','en'] as const){
  for(const [label,raw] of [
    ['nonarray',JSON.stringify({recoverable:'SYNTHETIC_OWNED_INVALID_SHAPE'})],
    ['partial array',JSON.stringify([validChat,{id:'bad',sender:'user',text:'SYNTHETIC_INVALID_ROW',timestamp:27}])],
    ['JSON null','null'],
  ] as const){
    test(`malformed owned coach ${label} is preserved, no outgoing query (${locale})`,async({page,context,baseURL})=>{
      const posts:any[]=[];await setup(context,baseURL!,locale,posts);await page.goto('/');await account(page);
      await setRaw(page,coachKey,raw);await coach(page);
      await expect(coachAlert(page)).toBeVisible();
      await expect(page.getByTestId('cary-chat-composer')).toBeDisabled();
      await expect(sendButton(page)).toBeDisabled();
      await expect(page.getByText('SYNTHETIC_INVALID_ROW',{exact:true})).toHaveCount(0);
      // Attempt both DOM mechanisms even while disabled; no backend request.
      await sendButton(page).evaluate((el:HTMLButtonElement)=>el.click());
      await page.getByTestId('cary-chat-composer').evaluate((el:HTMLInputElement)=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
      expect(await getRaw(page,coachKey)).toBe(raw);expect(posts).toHaveLength(0);
      await page.reload();await account(page);await coach(page);
      await expect(coachAlert(page)).toBeVisible();
      expect(await getRaw(page,coachKey)).toBe(raw);expect(posts).toHaveLength(0);
    });
  }
  test(`transient owned coach read failure is not empty history; verified reopen restores (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];await setup(context,baseURL!,locale,posts);await page.goto('/');await account(page);
    const raw=JSON.stringify([validChat]);await setRaw(page,coachKey,raw);
    await page.evaluate(key=>{const get=Storage.prototype.getItem;let once=true;Storage.prototype.getItem=function(k){if(k===key&&once){once=false;throw new Error('synthetic read failure')}return get.call(this,k)}},coachKey);
    await coach(page);await expect(coachAlert(page)).toBeVisible();await expect(sendButton(page)).toBeDisabled();
    expect(await getRaw(page,coachKey)).toBe(raw);expect(posts).toHaveLength(0);
    await today(page);await coach(page);
    await expect(page.getByText(validChat.text,{exact:true})).toBeVisible();
    await expect(sendButton(page)).toBeEnabled();
    await page.getByTestId('cary-chat-composer').fill('SYNTHETIC_NEW_VALID_QUERY');await sendButton(page).click();
    await expect.poll(()=>posts.length).toBe(1);
    expect(posts[0].query).toContain(validChat.text);
    expect(await getRaw(page,coachKey)).toContain(validChat.text);
  });
  test(`malformed owned profile is blocked rather than overwritten by onboarding (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];await setup(context,baseURL!,locale,posts);await page.goto('/');await account(page);
    const raw=JSON.stringify({rawIntro:'SYNTHETIC_RECOVERABLE_PROFILE',confirmedAt:'bad',other:'SYNTHETIC_EXTRA'});await setRaw(page,introKey,raw);
    await page.reload();await account(page);
    await expect(page.getByTestId('personal-profile-storage-error')).toBeVisible();
    await expect(page.getByTestId('personal-profile-storage-error').getByRole('button',{name:/Reload page|إعادة التحميل/})).toBeEnabled();
    await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
    await expect(page.getByTestId('personal-plan-home-card')).toHaveCount(0);
    expect(await getRaw(page,introKey)).toBe(raw);expect(posts).toHaveLength(0);
    await page.getByTestId('personal-profile-storage-error').getByRole('button').click();
    await expect(page.getByTestId('personal-profile-storage-error')).toBeVisible();
    expect(await getRaw(page,introKey)).toBe(raw);expect(posts).toHaveLength(0);
  });
  for(const width of [320,390]){
    test(`account mobile malformed profile recovery has unobstructed Reload at ${width}px (${locale})`,async({page,context,baseURL})=>{
      const posts:any[]=[];await setup(context,baseURL!,locale,posts);await page.setViewportSize({width,height:800});await page.goto('/');await account(page);
      const raw=JSON.stringify({rawIntro:'SYNTHETIC_RECOVERABLE_PROFILE',confirmedAt:'bad',other:'SYNTHETIC_EXTRA'});await setRaw(page,introKey,raw);await page.reload();await account(page);
      const alert=page.getByTestId('personal-profile-storage-error'),reload=alert.getByRole('button',{name:/Reload page|إعادة التحميل/});
      const assertRecovery=async()=>{
        await expect(alert).toHaveCount(1);await expect(alert).toBeVisible();await expect(reload).toBeEnabled();await expect(page.getByTestId('account-mobile-utilities')).toBeVisible();
        const geometry=await reload.evaluate(el=>{
          const box=(node:Element)=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
          const badge=document.querySelector('[aria-label="Open account"],[aria-label="فتح الحساب"]')!,header=document.querySelector('[data-testid="account-mobile-utilities"]')!,alert=el.closest('[role="alert"]')!;
          const r=box(el),b=box(badge),a=box(alert),h=box(header);const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
          const overlaps=(x:typeof r,y:typeof r)=>x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;
          return {reload:r,badge:b,alert:a,header:h,alertBadgeOverlap:overlaps(a,b),reloadBadgeOverlap:overlaps(r,b),reloadHit:el.contains(hit)};
        });
        expect(geometry.alertBadgeOverlap,JSON.stringify(geometry)).toBe(false);expect(geometry.reloadBadgeOverlap,JSON.stringify(geometry)).toBe(false);expect(geometry.reloadHit,JSON.stringify(geometry)).toBe(true);expect(geometry.alert.top).toBeGreaterThanOrEqual(geometry.header.bottom-1);
        expect(geometry.reload.width).toBeGreaterThanOrEqual(44);expect(geometry.reload.height).toBeGreaterThanOrEqual(44);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);await expect(page.getByTestId('personal-plan-home-card')).toHaveCount(0);expect(await getRaw(page,introKey)).toBe(raw);expect(posts).toHaveLength(0);
      };
      await assertRecovery();
      await Promise.all([page.waitForEvent('framenavigated',frame=>frame===page.mainFrame()),reload.click()]);await account(page);await assertRecovery();
      await reload.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');await expect(reload).toBeFocused();await expect(reload).toHaveCSS('outline-style','solid');
      await Promise.all([page.waitForEvent('framenavigated',frame=>frame===page.mainFrame()),page.keyboard.press('Enter')]);await account(page);await assertRecovery();
    });
  }
  test(`account mobile profile recovery without readable journal reserves badge row (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];await setup(context,baseURL!,locale,posts);await page.setViewportSize({width:320,height:800});await page.goto('/');await account(page);await expect(page.getByTestId('account-mobile-utilities')).toBeVisible();
    const raw=await getRaw(page,introKey),malformed='{synthetic-journal-corruption';
    await page.evaluate(malformed=>{localStorage.setItem('nimmapp_moments_v2',malformed);window.dispatchEvent(new Event('rhythm-journal-updated'));},malformed);
    const alert=page.getByTestId('personal-profile-storage-error'),reload=alert.getByRole('button',{name:/Reload page|إعادة التحميل/});
    await expect(alert).toHaveCount(1);await expect(reload).toBeVisible();await expect(reload).toBeEnabled();await expect(page.getByTestId('account-mobile-utilities')).toHaveCount(0);await expect(page.getByTestId('account-mobile-navigation')).toHaveCount(0);
    const geometry=await reload.evaluate(el=>{const box=el.getBoundingClientRect(),badge=document.querySelector('[aria-label="Open account"],[aria-label="فتح الحساب"]')!.getBoundingClientRect(),alert=el.closest('[role="alert"]')!;const range=document.createRange();range.selectNode(alert.firstChild!);const text=range.getBoundingClientRect();return {textTop:text.top,reloadTop:box.top,badgeBottom:badge.bottom,height:box.height,width:box.width,hit:el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))};});
    expect(geometry.textTop,JSON.stringify(geometry)).toBeGreaterThanOrEqual(geometry.badgeBottom);expect(geometry.reloadTop).toBeGreaterThanOrEqual(geometry.badgeBottom);expect(geometry.height).toBeGreaterThanOrEqual(44);expect(geometry.width).toBeGreaterThanOrEqual(44);expect(geometry.hit).toBe(true);
    await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);await expect(page.getByTestId('personal-plan-home-card')).toHaveCount(0);expect(await getRaw(page,introKey)).toBe(raw);expect(await getRaw(page,'nimmapp_moments_v2')).toBe(malformed);expect(posts).toHaveLength(0);
  });
  test(`transient owned profile read failure never opens overwrite onboarding (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];await setup(context,baseURL!,locale,posts);await page.goto('/');await account(page);
    const raw=await getRaw(page,introKey);expect(raw).toContain(validIntro(locale).rawIntro);
    await page.addInitScript(key=>{
      const get=Storage.prototype.getItem;
      if(sessionStorage.getItem('synthetic-profile-read-denial'))return;
      Storage.prototype.getItem=function(k){
        if(k===key&&!sessionStorage.getItem('synthetic-profile-read-denial')){
          sessionStorage.setItem('synthetic-profile-read-denial','true');
          throw new Error('synthetic read failure');
        }
        return get.call(this,k);
      };
    },introKey);
    await page.reload();await account(page);
    await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('synthetic-profile-read-denial'))).toBe('true');
    await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
    // Either a verified subsequent same-owner sync restored the real profile
    // or the safe recovery notice remains; neither state permits replacement.
    await expect(page.getByTestId('personal-plan-home-card').or(page.getByTestId('personal-profile-storage-error'))).toBeVisible();
    expect(await getRaw(page,introKey)).toBe(raw);expect(posts).toHaveLength(0);
    await page.reload();await account(page);
    await expect(page.getByTestId('personal-plan-home-card')).toContainText(validIntro(locale).rawIntro);
    await expect(page.getByTestId('voice-first-entry-overlay')).toHaveCount(0);
    expect(await getRaw(page,introKey)).toBe(raw);expect(posts).toHaveLength(0);
  });
}
