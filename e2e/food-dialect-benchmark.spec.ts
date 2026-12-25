import { expect, test, type Page, type Route } from './support/scopedTest';
import express from 'express';
import { once } from 'node:events';
import { loadFoodDialectDataset } from '../benchmarks/food-dialects/dataset';
import { type Server } from 'node:http';
import voiceCheckin from '../api/voice-checkin';
import { mealIntentCases } from '../tests/support/meal-intent-cases';

const { fixtures } = loadFoodDialectDataset();
let server: Server;
let extractionUrl: string;
let clientSequence = 0;
let benchmarkClient: string;
const previousKeys = new Map<string, string | undefined>();

test.use({ serviceWorkers: 'block' });

test.beforeAll(async () => {
  for (const key of ['GROQ_API_KEY', 'GEMINI_API_KEY']) {
    previousKeys.set(key, process.env[key]);
    delete process.env[key];
  }
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  app.post('/api/voice-checkin', voiceCheckin);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No benchmark HTTP listener');
  extractionUrl = 'http://127.0.0.1:' + address.port + '/api/voice-checkin';
});

// Each browser test is a separate guest, not another request from the same
// loopback IP. Keep the real production rate limiter enabled on every request.
test.beforeEach(() => {
  benchmarkClient = `2001:db8::${(++clientSequence).toString(16)}`;
});

async function fetchExtraction(route: Route) {
  const response = await route.fetch({url: extractionUrl, headers: {
    ...route.request().headers(), 'x-forwarded-for': benchmarkClient,
  }});
  expect(response.status(), 'Real benchmark HTTP response must succeed').toBe(200);
  return response;
}

test.afterAll(async () => {
  for (const [key, value] of previousKeys) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

async function useFixtureTranscript(page: Page, transcript: string) {
  await page.addInitScript(text => {
    localStorage.setItem('rhythm_language_v1', 'ar');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
    class Recorder {
      static isTypeSupported() { return true; }
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable?: (event: {data: Blob}) => void;
      onstop?: () => void;
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({data: new Blob(['synthetic speech fixture'], {type: 'audio/webm'})});
        this.onstop?.();
      }
    }
    class AudioDecoder {
      async decodeAudioData() { return {numberOfChannels: 1, length: 3200, sampleRate: 16000, getChannelData: () => new Float32Array(3200).fill(.2)}; }
      async close() { return; }
    }
    class FixtureTranscriber {
      onmessage?: (event: {data: {id: string; type: string; text: string}}) => void;
      postMessage(message: {type: string; id: string}) {
        if (message.type === 'audio') setTimeout(() => this.onmessage?.({data: {id: message.id, type: 'result', text}}), 5);
      }
      terminate() { return; }
    }
    // Stub microphone and ASR at the UI edge so the benchmark starts with
    // exact transcripts; /api/voice-checkin itself runs the real server code.
    Object.defineProperty(window, 'MediaRecorder', {configurable: true, value: Recorder});
    Object.defineProperty(window, 'AudioContext', {configurable: true, value: AudioDecoder});
    Object.defineProperty(window, 'Worker', {configurable: true, value: FixtureTranscriber});
    Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {getUserMedia: async () => ({getTracks: () => [{stop: () => undefined}]})}});
  }, transcript);
}

for (const id of ['moroccan-017', 'egyptian-047', 'levantine-046', 'arabizi_mixed-040']) {
  test('real offline HTTP + Arabic browser journal for benchmark case ' + id, async ({page}) => {
    const fixture = fixtures.find(c => c.id === id);
    if (!fixture) throw new Error('Benchmark case missing: ' + id);
    const expected = fixture.expected.slots[0]?.foods[0]?.food;
    let requestTranscript: string | undefined;
    let actualEngine: string | undefined;
    let reportedMeal: boolean | undefined;
    await page.context().route('**/*', async route => {
      const host = new URL(route.request().url()).hostname;
      if (host === '127.0.0.1' || host === 'localhost') await route.continue();
      else await route.abort();
    });
    await page.route('**/api/voice-checkin', async route => {
      requestTranscript = route.request().postDataJSON().transcript;
      const resp = await fetchExtraction(route);
      const payload = await resp.json();
      actualEngine = payload.extractedData?.extractionEngine;
      reportedMeal = payload.extractedData?.mealDetected;
      await route.fulfill({response: resp});
    });
    await useFixtureTranscript(page, fixture.text);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', {name: 'سجّل لحظة', exact: true}).filter({visible: true}).first().click();
    await page.getByRole('dialog').getByRole('button', {name: /احكِ لي/u}).click();
    await page.getByRole('button', {name: /ابدأ التسجيل/u}).click();
    await page.getByRole('button', {name: /إيقاف التسجيل/u}).click();
    await expect.poll(() => requestTranscript).toBe(fixture.text);
    await expect.poll(() => actualEngine).toBe('deterministic-fallback');
    const savedMeals = () => page.evaluate(() => {
      const rows = JSON.parse(localStorage.getItem('nimmapp_moments_v2') ?? '[]') as Array<{id: string; title: string}>;
      return rows.filter(row => row.id.startsWith('voice-moment-')).map(row => row.title);
    });
    expect(reportedMeal).toBe(Boolean(expected));
    if (expected) {
      await expect.poll(async () => (await savedMeals()).length).toBe(1);
      expect((await savedMeals())[0]).toContain(expected);
      for (const denied of fixture.expected.excludedFoods) expect((await savedMeals())[0]).not.toContain(denied);
      await expect(page.getByTestId('repeat-latest-meal')).toContainText(expected);
    } else {
      await expect(page.getByTestId('voice-understanding-card')).toContainText(fixture.text);
      await expect(page.getByTestId('repeat-latest-meal')).toBeHidden();
      expect(await savedMeals()).toEqual([]);
    }
  });
}

for (const {name, transcript, items, category} of mealIntentCases) {
  test('offline meal intent and journal persistence for ' + name, async ({page}) => {
    await page.context().route('**/*', async route => {
      const host = new URL(route.request().url()).hostname;
      if (host === '127.0.0.1' || host === 'localhost') await route.continue();
      else await route.abort();
    });
    await page.route('**/api/voice-checkin', async route => {
      expect(route.request().postDataJSON().transcript).toBe(transcript);
      await route.fulfill({response: await fetchExtraction(route)});
    });
    await useFixtureTranscript(page, transcript);
    await page.goto('/');
    await page.getByRole('button', {name: 'سجّل لحظة', exact: true}).filter({visible: true}).first().click();
    await page.getByRole('dialog').getByRole('button', {name: /احكِ لي/u}).click();
    await page.getByRole('button', {name: /ابدأ التسجيل/u}).click();
    const response = page.waitForResponse('**/api/voice-checkin');
    await page.getByRole('button', {name: /إيقاف التسجيل/u}).click();
    const {extractedData} = await (await response).json();
    expect(extractedData).toMatchObject({
      extractionEngine: 'deterministic-fallback',
      mealDetected: items.length > 0,
      mealItems: items,
      mealContext: items.length ? transcript : '',
    });

    const savedJournal = () => page.evaluate(() => {
      const meals = JSON.parse(localStorage.getItem('nimmapp_moments_v2') ?? '[]') as Array<{id: string; title: string}>;
      const checkIns = JSON.parse(localStorage.getItem('nimmapp_checkins_v2') ?? '[]') as Array<{
        food?: {mealTitle?: string};
        wellbeing?: {voiceTranscription?: string};
      }>;
      return {
        mealTitles: meals.filter(row => row.id.startsWith('voice-moment-')).map(row => row.title),
        foodTranscripts: checkIns.filter(row => row.food?.mealTitle).map(row => row.wellbeing?.voiceTranscription),
      };
    });
    if (category) expect(extractedData.meals[0]).toMatchObject({category, mealItems: items});
    else expect(extractedData.meals).toEqual([]);
    const expectSavedJournal = async () => {
      await expect.poll(async () => (await savedJournal()).mealTitles).toEqual(items.length ? [items.join(' · ')] : []);
      if (!items.length) await expect.poll(async () => (await savedJournal()).foodTranscripts).toEqual([]);
      else if (category !== 'snack') await expect.poll(async () => (await savedJournal()).foodTranscripts).toEqual([transcript]);
    };
    if (!items.length) {
      await expect(page.getByTestId('voice-understanding-card')).toContainText(transcript);
      await expect(page.getByTestId('repeat-latest-meal')).toBeHidden();
    }
    await expectSavedJournal();
    await page.reload();
    await expectSavedJournal();
  });
}

for (const fixture of [
  { name: 'asks only for the missing portion and keeps the completed answer',
    text: 'كليت tajine djaj avec citron confit بلا خبز', expected: 'طاجين دجاج بالليمون المصير',
    state: 'missing', answer: 'نصف طبق تقريباً' },
  { name: 'keeps an explicit code-switched serving without a second question',
    text: 'j ai mangé un demi plat de koshary بلا شطة', expected: 'كشري',
    state: 'explicit', answer: '' },
  { name: 'respects a declared unknown amount without asking again',
    text: 'أكلت كشري، بس مش فاكر الكمية', expected: 'كشري',
    state: 'uncertain', answer: '' },
] as const) {
  test('regional meal ' + fixture.name, async ({page}) => {
    let calls = 0;
    let portion: unknown;
    let question: unknown;
    await page.context().route('**/*', async route => {
      const host = new URL(route.request().url()).hostname;
      if (host === '127.0.0.1' || host === 'localhost') await route.continue();
      else await route.abort();
    });
    await page.route('**/api/voice-checkin', async route => {
      calls++;
      expect(route.request().postDataJSON().transcript).toBe(fixture.text);
      const resp = await fetchExtraction(route);
      const {extractedData} = await resp.json();
      expect(extractedData.extractionEngine).toBe('deterministic-fallback');
      expect(extractedData.mealContext).toBe(fixture.text);
      portion = extractedData.regionalMeal.portion;
      question = extractedData.clarificationQuestion;
      await route.fulfill({response: resp});
    });
    await useFixtureTranscript(page, fixture.text);
    await page.goto('/');
    await page.getByRole('button', {name: 'سجّل لحظة', exact: true}).filter({visible: true}).first().click();
    await page.getByRole('dialog').getByRole('button', {name: /احكِ لي/u}).click();
    await page.getByRole('button', {name: /ابدأ التسجيل/u}).click();
    await page.getByRole('button', {name: /إيقاف التسجيل/u}).click();

    const rows = () => page.evaluate(() => JSON.parse(localStorage.getItem('nimmapp_moments_v2') ?? '[]') as
      Array<{title: string; notes?: string; nutrition?: unknown}>);
    const card = page.getByTestId('meal-clarification-card');
    if (fixture.state === 'missing') {
      await expect(card).toBeVisible();
      await expect(card).toContainText('شحال');
      await expect(card).not.toContainText('خبز');
      expect(await rows()).toHaveLength(0);
      await page.getByTestId('meal-clarification-answer').fill(fixture.answer);
      await page.getByRole('button', {name: 'إضافة الجواب', exact: true}).click();
      await expect(page.getByTestId('meal-clarification-answer')).toHaveCount(0);
      await page.getByTestId('meal-clarification-save').click();
    }
    await expect.poll(async () => (await rows()).length).toBe(1);
    await expect(card).toHaveCount(0);
    const [meal] = await rows();
    expect(meal.title).toContain(fixture.expected);
    expect(meal.notes).toContain(fixture.text);
    if (fixture.answer) { expect(meal.notes).toContain(fixture.answer); expect(meal.title).not.toContain(fixture.answer); }
    expect(Object.keys(meal.nutrition ?? {})).toEqual([]);
    expect(calls).toBe(1);
    expect(portion).toMatchObject({status: fixture.state});
    if (fixture.state === 'explicit') expect(portion).toMatchObject({text: 'un demi plat', value: .5, unit: 'plate'});
    if (fixture.state === 'uncertain') expect(portion).not.toHaveProperty('value');
    if (!fixture.answer) expect(question).toBe('');
    await page.reload();
    expect(await rows()).toHaveLength(1);
    expect((await rows())[0].notes).toContain(fixture.text);
  });
}
