import {defineConfig,devices} from '@playwright/test';

// Keep product journeys deterministic even when CI runs around midnight.
// The app intentionally reveals meal phases by local clock time, while most
// browser specs test the flows themselves rather than the wall clock. Choose
// a synthetic timezone that makes the browser's local time roughly noon for
// every CI start hour; dedicated unit tests cover the actual phase thresholds.
const TARGET_BROWSER_HOUR=12;
const utcHour=new Date().getUTCHours();
const offsetToTarget=TARGET_BROWSER_HOUR-utcHour;
const deterministicTimezone=offsetToTarget===0
  ? 'Etc/GMT'
  : offsetToTarget>0
    ? `Etc/GMT-${offsetToTarget}`
    : `Etc/GMT+${Math.abs(offsetToTarget)}`;

// Most browser specs exercise returning-user product flows. Give those tests
// the same persisted intro profile a real returning user has. Dedicated
// first-run specs explicitly remove this key before navigation, so the
// mandatory onboarding gate remains covered and cannot be bypassed by the
// legacy voice-entry marker.
const returningUserIntroProfile=JSON.stringify({
  summary:'Returning Playwright user',
  priorities:[],
  preferences:[],
  rawIntro:'Returning Playwright user',
  firstPlan:{
    title:'Your first step',
    rationale:'Returning Playwright user',
    focusAreas:[],
    firstStep:'Notice what stands out in your everyday rhythm.',
    phase:'midday',
  },
  confirmedAt:1,
});

const production = process.env.RHYTHM_PRODUCTION_SMOKE === '1';
const expectedSHA = process.env.RHYTHM_EXPECTED_SHA;
if (production && !/^[a-f0-9]{40}$/.test(expectedSHA || '')) {
  throw new Error('Production smoke requires an exact build SHA');
}
const baseURL = production ? 'https://ai-lyart-tau-91.vercel.app' : 'http://127.0.0.1:4173';

export default defineConfig({
  testDir:'./e2e',
  timeout:45_000,
  retries:1,
  // A retry may diagnose intermittent failures, but must never turn a flaky
  // Desktop/Android user journey into a green release gate.
  failOnFlakyTests:true,
  use:{
    baseURL,
    trace:'retain-on-failure',
    screenshot:'only-on-failure',
    video:'retain-on-failure',
    timezoneId:deterministicTimezone,
    storageState:{
      cookies:[],
      origins:[{
        origin:baseURL,
        localStorage:[
          // Returning Arabic journeys explicitly choose Arabic. Migration specs remove
          // this key to start with only the historical preference.
          {name:'rhythm_ui_language_v2',value:'ar'},
          {name:'rhythm_voice_entry_seen_v1',value:'true'},
          {name:'rhythm_e2e_intro_fixture',value:returningUserIntroProfile},
        ],
      }],
    },
  },
  webServer:production ? undefined : {command:'npm run build && npm run preview -- --host 127.0.0.1 --port 4173',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:120_000},
  // Exercise Arabic/RTL journeys in genuine desktop Chromium and Android contexts.
  projects:[
    {name:'desktop-arabic',use:{...devices['Desktop Chrome']}},
    {name:'android-arabic',use:{...devices['Pixel 7']}},
  ],
  reporter:[['list'],['html',{outputFolder:'playwright-report',open:'never'}]],
});
