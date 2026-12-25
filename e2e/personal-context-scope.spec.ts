import {test,expect,type Page,type BrowserContext} from '@playwright/test';

// No shared returning-user fixture: exercise the real onboarding and account
// lifecycle using synthetic identities and intercepted HTTP only.
test.use({storageState:{cookies:[],origins:[]}});
const a='synthetic-personal-a',b='synthetic-personal-b';
const legacyChat='UNOWNED_LEGACY_CHAT_SENTINEL';
const legacyProfile='UNOWNED_LEGACY_PROFILE_SENTINEL';
const staleReply='You can observe your energy after your meal.';
const scopeKey='nimmapp_journal_scope_v1';
const legacyCoachKey='moment.coach.session.v1';
const legacyIntroKey='rhythm_intro_profile_v1';
const session=(id:string)=>({user:{id,email:`${id}@example.invalid`},access_token:`synthetic-${id}`,refresh_token:`synthetic-refresh-${id}`,expires_at:4102444800});
const profile=(text:string)=>({summary:text,priorities:[],preferences:[],rawIntro:text,firstPlan:{title:text,rationale:text,focusAreas:[],firstStep:text,phase:'midday'},confirmedAt:123});
const oldCoach=JSON.stringify([{id:'old',sender:'user',text:legacyChat,timestamp:'12:00'}]);
const oldIntro=JSON.stringify(profile(legacyProfile));

async function setup(context:BrowserContext,baseURL:string,locale:'ar'|'en',posts:any[],delay?:{gate:Promise<void>,started:()=>void,match:string}){
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(baseURL+'/api/coach-chat')){
      const body=route.request().postDataJSON();posts.push(body);
      if(delay&&body.query.includes(delay.match)){delay.started();await delay.gate;}
      if(body.query.startsWith('Create a provisional onboarding profile')){
        const raw=JSON.parse(body.query.split('User introduction: ')[1]);
        return route.fulfill({status:200,json:{reply:JSON.stringify(profile(raw))}});
      }
      return route.fulfill({status:200,json:{reply:locale==='ar'?'يمكنك ملاحظة طاقتك بعد الوجبة.':staleReply}});
    }
    if(url.startsWith(baseURL+'/api/'))return route.fulfill({status:200,json:{}});
    if(url.startsWith(baseURL))return route.continue();
    if(url.includes('/auth/v1/token?grant_type=password')){
      const body=route.request().postDataJSON();
      return route.fulfill({status:200,json:session(body.email.startsWith(a)?a:b)});
    }
    if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});
    if(url.includes('/rest/v1/cary_memory'))return route.request().method()==='POST'?route.fulfill({status:201,body:''}):route.fulfill({status:200,json:[{moments:[],check_ins:[]}]});
    return route.abort();
  });
  await context.addInitScript(({account,locale,oldCoach,oldIntro})=>{
    if(localStorage.getItem('nimmapp_journal_scope_v1'))return;
    localStorage.setItem('rhythm_ui_language_v2',locale);
    localStorage.setItem('cary_access_mode_v1','account');
    localStorage.setItem('cary_onboarding_v2_complete','true');
    localStorage.setItem('rhythm_voice_entry_seen_v1','true');
    localStorage.setItem('cary_auth_session_v1',JSON.stringify({user:{id:account,email:`${account}@example.invalid`},access_token:'synthetic-a',refresh_token:'synthetic-a-refresh',expires_at:4102444800}));
    localStorage.setItem('nimmapp_journal_scope_v1',JSON.stringify({generation:'synthetic-a-generation',mode:'account',accountId:account}));
    localStorage.setItem('rhythm_intro_profile_v1',oldIntro);
    localStorage.setItem('moment.coach.session.v1',oldCoach);
    sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
  },{account:a,locale,oldCoach,oldIntro});
}
const accountButton=(page:Page)=>page.getByRole('button',{name:/Open account|فتح الحساب/});
const account=async(page:Page,id:string)=>await expect(accountButton(page)).toContainText(`${id}@example.invalid`);
// Account navigation is intentionally inert during first-run onboarding.
// Verify the real active identity independently before opening that gate.
const accountIdentity=async(page:Page,id:string)=>await expect.poll(()=>page.evaluate(()=>{
  const scope=JSON.parse(localStorage.getItem('nimmapp_journal_scope_v1')||'null');
  const auth=JSON.parse(localStorage.getItem('cary_auth_session_v1')||'null');
  return {mode:localStorage.getItem('cary_access_mode_v1'),scopeMode:scope?.mode,accountId:scope?.accountId,sessionId:auth?.user?.id};
})).toEqual({mode:'account',scopeMode:'account',accountId:id,sessionId:id});
const coach=async(page:Page)=>page.getByTestId('desktop-coach-nav').or(page.getByTestId('mobile-coach-nav')).filter({visible:true}).click();
const send=async(page:Page,text:string)=>{
  await page.getByTestId('cary-chat-composer').fill(text);
  await page.getByRole('button',{name:/Send question|إرسال السؤال/}).click();
  await expect(page.getByText(text,{exact:true})).toBeVisible();
};
const logout=async(page:Page)=>{await accountButton(page).click();await page.getByRole('button',{name:/^(Sign out|تسجيل الخروج)$/}).click();};
const guest=async(page:Page)=>page.getByRole('button',{name:/Start on this device|ابدأ على هذا الجهاز/}).click();
const login=async(page:Page,id:string)=>{
  await accountButton(page).click();
  await page.getByRole('button',{name:/^(Sign in|تسجيل الدخول)/}).click();
  await page.getByLabel(/Email address|البريد الإلكتروني/).fill(`${id}@example.invalid`);
  await page.getByLabel(/Password|كلمة المرور/).fill('synthetic-password');
  await page.getByRole('button',{name:/^(Sign in|تسجيل الدخول)$/}).click();
  await accountIdentity(page,id);
};
const buildProfile=async(page:Page,text:string)=>{
  await expect(page.getByTestId('voice-first-entry-overlay')).toBeVisible();
  await page.getByTestId('voice-first-entry-form').click();
  await page.getByTestId('onboarding-goal').fill(text);
  await page.getByTestId('onboarding-form-save').click();
  await expect(page.getByTestId('voice-first-entry-overlay')).toBeHidden();
  await expect(page.getByTestId('personal-plan-home-card')).toContainText(text);
};
const scopedRaw=async(page:Page,domain:'coach'|'intro',owner:string)=>page.evaluate(({domain,owner})=>localStorage.getItem((domain==='coach'?'moment.coach.session.v2:':'rhythm_intro_profile_v2:')+owner),{domain,owner});
const legacyRaw=async(page:Page)=>page.evaluate(()=>[localStorage.getItem('moment.coach.session.v1'),localStorage.getItem('rhythm_intro_profile_v1')]);

for(const locale of ['ar','en'] as const){
  const aProfile=locale==='ar'?'ملف الشخص الأول الخاص':'Private profile for account Alpha';
  const bProfile=locale==='ar'?'ملف الشخص الثاني الخاص':'Private profile for account Beta';
  const guestProfile=locale==='ar'?'ملف الضيف الخاص':'Private profile for guest';
  const aChat='SYNTHETIC_A_PRIVATE_CHAT',bChat='SYNTHETIC_B_PRIVATE_CHAT',guestChat='SYNTHETIC_GUEST_PRIVATE_CHAT';
  test(`personal context is isolated across A → guest → B → A, with raw legacy inert (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];await setup(context,baseURL!,locale,posts);
    await page.goto('/');await accountIdentity(page,a);
    await expect(page.getByText(legacyProfile,{exact:true})).toHaveCount(0);
    await buildProfile(page,aProfile);await account(page,a);
    await coach(page);await expect(page.getByText(legacyChat,{exact:true})).toHaveCount(0);
    await send(page,aChat);
    await expect.poll(()=>scopedRaw(page,'coach','account:'+a)).toContain(aChat);
    await page.reload();await account(page,a);
    await expect(page.getByTestId('personal-plan-home-card')).toContainText(aProfile);
    await coach(page);await expect(page.getByText(aChat,{exact:true})).toBeVisible();
    await logout(page);await guest(page);
    await expect(page.getByText(aProfile,{exact:true})).toHaveCount(0);
    await buildProfile(page,guestProfile);await coach(page);
    await expect(page.getByText(aChat,{exact:true})).toHaveCount(0);
    await send(page,guestChat);
    const guestGeneration=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).generation,scopeKey);
    await page.reload();await expect(page.getByTestId('personal-plan-home-card')).toContainText(guestProfile);
    await coach(page);await expect(page.getByText(guestChat,{exact:true})).toBeVisible();
    await login(page,b);
    await expect(page.getByText(aProfile,{exact:true})).toHaveCount(0);
    await buildProfile(page,bProfile);await account(page,b);await coach(page);
    await expect(page.getByText(aChat,{exact:true})).toHaveCount(0);
    await expect(page.getByText(guestChat,{exact:true})).toHaveCount(0);
    await send(page,bChat);
    await expect.poll(()=>posts.some(body=>body.query.includes(bChat))).toBe(true);
    const bRequest=posts.find(body=>body.query.includes(bChat));
    expect(bRequest.query).not.toContain(aChat);
    expect(bRequest.query).not.toContain(guestChat);
    expect(bRequest.query).not.toContain(legacyChat);
    await page.reload();await account(page,b);
    await expect(page.getByTestId('personal-plan-home-card')).toContainText(bProfile);
    await coach(page);await expect(page.getByText(bChat,{exact:true})).toBeVisible();
    await logout(page);await guest(page);
    const newGeneration=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).generation,scopeKey);
    expect(newGeneration).not.toBe(guestGeneration);
    await expect(page.getByTestId('voice-first-entry-overlay')).toBeVisible();
    // The guest gate is modal; complete a new synthetic profile before login.
    await buildProfile(page,locale==='ar'?'ملف الضيف الجديد':'New guest profile');
    await login(page,a);await account(page,a);
    await expect(page.getByTestId('personal-plan-home-card')).toContainText(aProfile);
    await coach(page);await expect(page.getByText(aChat,{exact:true})).toBeVisible();
    await expect(page.getByText(bChat,{exact:true})).toHaveCount(0);
    expect(await legacyRaw(page)).toEqual([oldCoach,oldIntro]);
    // Simulate a pre-fix open tab writing the obsolete global keys. The V2
    // app must neither import nor overwrite those late global changes.
    await page.evaluate(()=>{localStorage.setItem('moment.coach.session.v1','late legacy bytes');localStorage.setItem('rhythm_intro_profile_v1','late legacy profile bytes')});
    await page.reload();await account(page,a);await coach(page);
    await expect(page.getByText(aChat,{exact:true})).toBeVisible();
    expect(await legacyRaw(page)).toEqual(['late legacy bytes','late legacy profile bytes']);
  });

  test(`late Coach response from A cannot become B data or outbound context (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];let release!:()=>void;let started=false;
    const pending=new Promise<void>(resolve=>{release=resolve});
    await setup(context,baseURL!,locale,posts,{gate:pending,started:()=>{started=true},match:aChat});
    await page.goto('/');await accountIdentity(page,a);await buildProfile(page,aProfile);await account(page,a);await coach(page);
    await send(page,aChat);await expect.poll(()=>started).toBe(true);
    const second=await context.newPage();await second.goto('/');await account(second,a);
    await logout(second);await guest(second);await buildProfile(second,guestProfile);
    await login(second,b);await buildProfile(second,bProfile);await account(second,b);await coach(second);
    await expect(page.getByRole('alert')).toContainText(/account or journal storage changed|تغيّر الحساب/);
    await expect(page.getByText(aChat,{exact:true})).toHaveCount(0);
    release();
    await expect(second.getByText(aChat,{exact:true})).toHaveCount(0);
    await send(second,bChat);
    await expect.poll(()=>posts.some(body=>body.query.includes(bChat))).toBe(true);
    expect(posts.find(body=>body.query.includes(bChat)).query).not.toContain(aChat);
    expect(await scopedRaw(second,'coach','account:'+b)).not.toContain(aChat);
    const aRows=JSON.parse((await scopedRaw(second,'coach','account:'+a))||'[]');
    expect(aRows.some((row:any)=>row.sender==='coach')).toBe(false);
    expect(await legacyRaw(second)).toEqual([oldCoach,oldIntro]);
  });
  test(`late profile generation is discarded after an account switch (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];let release!:()=>void;let started=false;
    const pending=new Promise<void>(resolve=>{release=resolve});
    const late=locale==='ar'?'ملف قديم معلق':'SYNTHETIC_LATE_PROFILE';
    await setup(context,baseURL!,locale,posts,{gate:pending,started:()=>{started=true},match:late});
    await page.goto('/');await accountIdentity(page,a);
    await page.getByTestId('voice-first-entry-form').click();
    await page.getByTestId('onboarding-goal').fill(late);
    await page.getByTestId('onboarding-form-save').click();
    await expect.poll(()=>started).toBe(true);
    const second=await context.newPage();await second.goto('/');await accountIdentity(second,a);
    await buildProfile(second,aProfile);await account(second,a);
    await logout(second);await guest(second);await buildProfile(second,guestProfile);
    await login(second,b);await buildProfile(second,bProfile);await account(second,b);
    await expect(page.getByRole('alert')).toContainText(/account or journal storage changed|تغيّر الحساب/);
    release();
    await expect(second.getByTestId('personal-plan-home-card')).toContainText(bProfile);
    expect(await scopedRaw(second,'intro','account:'+a)).toContain(aProfile);
    expect(await scopedRaw(second,'intro','account:'+a)).not.toContain(late);
    expect(await scopedRaw(second,'intro','account:'+b)).not.toContain(late);
    expect(await legacyRaw(second)).toEqual([oldCoach,oldIntro]);
  });

  test(`cancelled quick-form response cannot silently save (${locale})`,async({page,context,baseURL})=>{
    const posts:any[]=[];let release!:()=>void;let started=false;
    const pending=new Promise<void>(resolve=>{release=resolve});
    const late=locale==='ar'?'ملف ملغى خاص':'SYNTHETIC_CANCELLED_PROFILE';
    await setup(context,baseURL!,locale,posts,{gate:pending,started:()=>{started=true},match:late});
    await page.goto('/');await accountIdentity(page,a);
    await page.getByTestId('voice-first-entry-form').click();
    await page.getByTestId('onboarding-goal').fill(late);
    await page.getByTestId('onboarding-form-save').click();
    await expect.poll(()=>started).toBe(true);
    await page.getByTestId('voice-first-entry-back').click();
    release();
    await expect(page.getByTestId('voice-first-entry-form')).toBeVisible();
    await buildProfile(page,aProfile);await account(page,a);
    expect(await scopedRaw(page,'intro','account:'+a)).toContain(aProfile);
    expect(await scopedRaw(page,'intro','account:'+a)).not.toContain(late);
  });

}
