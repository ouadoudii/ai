import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import voiceCheckin from '../api/voice-checkin';
import catchAllApi from '../api/[...path]';
import { mealIntentCases } from './support/meal-intent-cases';

describe('Arabic voice check-in over real HTTP without AI credentials', () => {
  let server: Server;
  let baseURL: string;
  let clientSequence = 0;
  let client: string;

  beforeEach(() => {
    client = `2001:db8:1::${(++clientSequence).toString(16)}`;
  });
  const originalGemini = process.env.GEMINI_API_KEY;
  const originalGroq = process.env.GROQ_API_KEY;

  beforeAll(async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    const app = express();
    app.use(express.json({ limit: '256kb', strict: true }));
    app.all('/api/voice-checkin', voiceCheckin);
    app.use('/catch-all', catchAllApi);
    server = createServer(app).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing HTTP address');
    baseURL = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (originalGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGemini;
    if (originalGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalGroq;
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  it('extracts an Arabic sentence and returns Arabic feedback through the production handler', async () => {
    const transcript = 'أكلت كسكس وشربت أتاي';
    const response = await fetch(`${baseURL}/api/voice-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': client },
      body: JSON.stringify({ transcript, language: 'ar', currentHour: 12 }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    const result = await response.json();
    expect(result.extractedData).toMatchObject({ mealDetected: true, extractionEngine: 'deterministic-fallback', mealContext: transcript });
    expect(result.extractedData.mealItems).toEqual(expect.arrayContaining(['كسكس', 'أتاي']));
    expect(result.coachFeedback.message).toMatch(/[\u0600-\u06ff]/);
  });

  it.each([
    ['', 'fr'],
    ['/catch-all', 'de'],
  ])('keeps mixed-script input and uses English feedback through %s for %s', async (prefix, language) => {
    const transcript = 'أكلت كسكس وشربت café au lait';
    const response = await fetch(`${baseURL}${prefix}/api/voice-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': client },
      body: JSON.stringify({ transcript, language, currentHour: 12 }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('ratelimit-remaining')).toBe('29');
    const result = await response.json();
    expect(result.coachFeedback.badge).toBe('Voice check-in');
    expect(result.extractedData.mealContext).toBe(transcript);
    expect(result.extractedData.mealItems).toEqual(expect.arrayContaining(['كسكس', 'قهوة بالحليب']));
  });

  it('keeps the retired archetype endpoint compatible with older clients and returns English copy', async () => {
    const response = await fetch(`${baseURL}/catch-all/api/analyze-archetype`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': client },
      body: JSON.stringify({ language: 'de', moments: [{ title: 'طاجين mit Brot', nutrition: { protein: 25 } }], checkIns: [] }),
    });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({
      id: 'profile-protein_performer',
      archetype: 'protein_performer',
      typeName: 'The protein-focused eater',
      dataPointsCurrent: 1,
      unlocked: false,
      recommendedFocus: 'Notice how your sleep, meals and energy fit into your daily rhythm.',
    });
    expect(result.traits[0]).toMatchObject({ name: 'Mindful eating', label: 'Room to grow' });
  });

  it.each(mealIntentCases)('returns grounded meal data for $name', async ({ transcript, items, category }) => {
    const response = await fetch(`${baseURL}/api/voice-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': client },
      body: JSON.stringify({ transcript, language: 'ar' }),
    });
    expect(response.status).toBe(200);
    const { extractedData } = await response.json();
    expect(extractedData).toMatchObject({
      extractionEngine: 'deterministic-fallback',
      mealDetected: items.length > 0,
      mealItems: items,
      mealContext: items.length ? transcript : '',
    });
    expect(extractedData.meals).toHaveLength(items.length ? 1 : 0);
    if (category) expect(extractedData.meals[0]).toMatchObject({ category, mealItems: items });
    expect(extractedData).not.toHaveProperty('regionalMeal');
  });

  it('enforces the per-client request limit without blocking another guest', async () => {
    const request = (ip: string) => fetch(`${baseURL}/api/voice-checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify({ transcript: 'أكلت كشري، بس مش فاكر الكمية', language: 'ar' }),
    });
    for (let i = 0; i < 30; i += 1) {
      const response = await request(client);
      expect(response.status).toBe(200);
      expect(response.headers.get('ratelimit-remaining')).toBe(String(29 - i));
      await response.json();
    }
    const denied = await request(client);
    expect(denied.status).toBe(429);
    expect(await denied.json()).toMatchObject({ error: 'Too many requests' });
    const otherGuest = await request('2001:db8:2::1');
    expect(otherGuest.status).toBe(200);
    expect(otherGuest.headers.get('ratelimit-remaining')).toBe('29');
    expect((await otherGuest.json()).extractedData.regionalMeal.portion).toMatchObject({ status: 'uncertain' });
  });

  it('rejects an empty transcript at the HTTP boundary', async () => {
    const response = await fetch(`${baseURL}/api/voice-checkin`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': client }, body: JSON.stringify({ transcript: '  ', language: 'ar' }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'Invalid transcript' });
  });

  it('rejects unsupported methods instead of returning an HTML app shell', async () => {
    const response = await fetch(`${baseURL}/api/voice-checkin`, { headers: { 'x-forwarded-for': client } });
    expect(response.status).toBe(405);
    expect(await response.json()).toMatchObject({ error: 'Method not allowed' });
  });
});
