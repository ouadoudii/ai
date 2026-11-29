import { expect, test, type Page } from '@playwright/test';
import express from 'express';
import { once } from 'node:events';
import { loadFoodDialectDataset } from '../benchmarks/food-dialects/dataset';
import { type Server } from 'node:http';
import voiceCheckin from '../api/voice-checkin';

const { fixtures } = loadFoodDialectDataset();
let server: Server;
let extractionUrl: string;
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
      const resp = await route.fetch({url: extractionUrl});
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
      const rows = JSON.parse(localStorage.getItem('nimmapp_moments_v1') ?? '[]') as Array<{id: string; title: string}>;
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
