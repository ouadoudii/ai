import { expect, test } from './support/scopedTest';

const profile={summary:'I want to understand my rhythm.',priorities:[],preferences:[],rawIntro:'I want to understand my rhythm.',confirmedAt:Date.now(),firstPlan:{title:'Observe your rhythm',rationale:'Notice what repeats.',focusAreas:[],firstStep:'Capture your next midday check-in.',phase:'midday'}};

const prepare=async(page:any,language:'de'|'ar')=>{await page.addInitScript(({language,profile})=>{
  const dateKey=(daysAgo:number)=>{const d=new Date();d.setDate(d.getDate()-daysAgo);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  localStorage.setItem('rhythm_language_v1',language);
  localStorage.setItem('cary_access_mode_v1','guest');
  localStorage.setItem('cary_onboarding_v2_complete','true');
  localStorage.setItem('rhythm_voice_entry_seen_v1','true');
  localStorage.setItem('rhythm_e2e_intro_fixture',JSON.stringify(profile));
  localStorage.setItem('nimmapp_moments_v2',JSON.stringify([
    {id:'user-lunch-1',title:'Lunch',category:'lunch',date:dateKey(2),time:'14:20',createdAt:Date.now()-172800000},
    {id:'user-lunch-2',title:'Lunch',category:'lunch',date:dateKey(1),time:'14:35',createdAt:Date.now()-86400000},
    {id:'user-lunch-3',title:'Lunch',category:'lunch',date:dateKey(0),time:'14:10',createdAt:Date.now()}
  ]));
  localStorage.setItem('nimmapp_checkins_v2','[]');
  sessionStorage.setItem('nimmapp_checkin_auto_opened','true');
},{language,profile});};

test('mobile home leads with a cautious data-derived priority',async({page},testInfo)=>{
  await page.setViewportSize({width:390,height:844});
  await prepare(page,'de');
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang','ar');
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  const card=page.getByTestId('personal-plan-home-card');
  await expect(card).toContainText('المهم اليوم');
  await expect(page.getByTestId('today-priorities')).toContainText('إيقاع الغداء');
  await expect(page.getByTestId('today-priorities')).toContainText('مبني على 3 إدخالات حقيقية');
  await expect(page.getByTestId('personal-plan-first-step')).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('today-priority-mobile-legacy-de-arabic.png'),fullPage:true});
});

test('desktop Arabic home keeps the same evidence transparent and localized',async({page},testInfo)=>{
  await page.setViewportSize({width:1280,height:900});
  await prepare(page,'ar');
  await page.goto('/');
  const card=page.getByTestId('personal-plan-home-card');
  await expect(card).toContainText('المهم اليوم');
  await expect(page.getByTestId('today-priorities')).toContainText('إيقاع الغداء');
  await expect(page.getByTestId('today-priorities')).toContainText('3 إدخالات حقيقية');
  await page.screenshot({path:testInfo.outputPath('today-priority-desktop-ar.png'),fullPage:true});
});

test('Today priority and recent moments render from the same hydrated snapshot',async({page},testInfo)=>{
  await page.setViewportSize({width:1280,height:900});
  await prepare(page,'de');
  await page.goto('/');
  await expect(page.getByTestId('today-priorities')).toContainText('3 إدخالات حقيقية');
  await expect(page.getByRole('heading', { name: 'لحظاتك الأخيرة', exact: true })).toBeVisible();
  const recentMeals=page.getByRole('button',{name:/14:\d{2} وجبة غداء سابقة/});
  await expect(recentMeals).toHaveCount(3);
  for (const meal of await recentMeals.all()) await expect(meal).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('nimmapp_moments_v2')||'[]').map((meal:{id:string;title:string})=>({id:meal.id,title:meal.title})))).toEqual([
    {id:'user-lunch-1',title:'Lunch'}, {id:'user-lunch-2',title:'Lunch'}, {id:'user-lunch-3',title:'Lunch'},
  ]);
  await page.screenshot({path:testInfo.outputPath('today-live-snapshot-desktop-legacy-de-arabic.png'),fullPage:true});
});
