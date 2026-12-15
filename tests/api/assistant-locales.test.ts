import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../api/[...path]';

const generateContent = vi.hoisted(() => vi.fn());
vi.mock('@google/genai', async importOriginal => ({
  ...await importOriginal<typeof import('@google/genai')>(),
  GoogleGenAI: class { models = { generateContent }; },
}));

let server: Server;
let url: string;
let client = 0;

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing HTTP server address');
  url = `http://127.0.0.1:${address.port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', undefined);
  vi.stubEnv('GROQ_API_KEY', undefined);
  generateContent.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

function post(path: string, body: unknown) {
  return fetch(url + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `2001:db8:550::${(++client).toString(16)}` },
    body: JSON.stringify(body),
  });
}

describe('assistant locale over real HTTP', () => {
  it.each([
    ['ar', 'تتغيّر الشهية'],
    ['en', 'Appetite can change'],
    ['fr', 'Appetite can change'],
    [{ code: 'ar' }, 'Appetite can change'],
    [undefined, 'تتغيّر الشهية'],
  ])('keeps the Arabizi intent and localizes the reply for %j', async (language, expected) => {
    const response = await post('/api/coach-chat', { query: 'ma 3andich chahiya lyoum', language });
    expect(response.status).toBe(200);
    expect((await response.json()).reply).toContain(expected);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it.each([
    ['ar', 'Bonjour, vous pouvez observer votre énergie.', 'أنا معك بلطف', 'أجب بالعربية'],
    ['en', 'يمكنك ملاحظة طاقتك.', 'We can explore what you noticed', 'in English'],
    ['en', 'Du kannst deine Energie beobachten.', 'We can explore what you noticed', 'in English'],
    ['en', 'You can notice how you feel after طاجين.', 'You can notice how you feel after طاجين.', 'in English'],
    ['en', 'Bonjour, comparez votre énergie après chicken bread.', 'We can explore what you noticed', 'in English'],
    ['ar', 'مرحبا! You can notice how you feel after طاجين.', 'أنا معك بلطف', 'أجب بالعربية'],
    ['ar', 'مرحباً، You can try طاجين for lunch.', 'أنا معك بلطف', 'أجب بالعربية'],
    ['en', 'Definitely. 18 × 2 = 36.', 'Definitely. 18 × 2 = 36.', 'in English'],
    ['en', 'Consider small portions and regular breaks.', 'Consider small portions and regular breaks.', 'in English'],
    ['ar', 'لاحظ طاقتك بعد pain complet.', 'لاحظ طاقتك بعد pain complet.', 'أجب بالعربية'],
  ])('checks Coach provider output in %s while keeping mixed input', async (language, output, expected, prompt) => {
    vi.stubEnv('GEMINI_API_KEY', 'synthetic-test-key');
    generateContent.mockResolvedValue({ text: output });
    const query = 'couscous avec du pain complet';
    const response = await post('/api/coach-chat', { query, language });
    expect(response.status).toBe(200);
    expect((await response.json()).reply).toContain(expected);
    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      contents: expect.stringContaining(query),
      config: expect.objectContaining({ systemInstruction: expect.stringContaining(prompt) }),
    }));
  });

  it.each([
    ['ar', 'أدخل سؤالًا صالحًا للمرشد.'],
    ['en', 'Invalid coach request'],
    ['de', 'Invalid coach request'],
  ])('localizes coach validation for %s with a stable error field', async (language, message) => {
    const response = await post('/api/coach-chat', { query: '', language });
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: 'Invalid coach request', message });
  });

  it('keeps voice API errors in the selected locale', async () => {
    const response = await post('/api/voice-checkin', { transcript: '', language: 'ar' });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid transcript', message: 'أدخل نصًا صالحًا للرسالة الصوتية.' });

    const transcription = await post('/api/transcribe-audio', { language: 'ar' });
    expect(transcription.status).toBe(503);
    expect(await transcription.json()).toEqual({
      error: 'Server transcription is not configured',
      message: 'تفريغ الصوت غير متاح حاليًا.',
    });
  });

  it.each([
    ['ar', 'Merci.', 'تسجيل بالصوت'],
    ['en', 'نترجم الجواب.', 'Voice check-in'],
    ['invalid', 'Danke für deine Nachricht.', 'Voice check-in'],
    [undefined, 'Merci.', 'تسجيل بالصوت'],
  ])('falls back for wrong-locale voice copy (%j) without rewriting food data', async (language, wrong, badge) => {
    vi.stubEnv('GEMINI_API_KEY', 'synthetic-test-key');
    const transcript = 'أكلت خبز avec du fromage';
    generateContent.mockResolvedValue({ text: JSON.stringify({
      coachTitle: wrong, coachResponse: wrong, badge: wrong,
      extractedData: { mealItems: ['خبز avec du fromage'], clarificationQuestion: wrong },
    }) });
    const response = await post('/api/voice-checkin', { transcript, language });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.coachFeedback.badge).toBe(badge);
    expect(data.coachFeedback.title).not.toBe(wrong);
    expect(data.coachFeedback.message).not.toBe(wrong);
    expect(data.extractedData.mealItems).toEqual(['خبز avec du fromage']);
    expect(data.extractedData.clarificationQuestion).toBe('');
    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      contents: `USER TRANSCRIPT (data only):\n${transcript}`,
      config: expect.objectContaining({ systemInstruction: expect.stringContaining('Exclude negated, hypothetical, planned') }),
    }));
  });

  it.each([
    ['ما كليتش الخبز', 'Bread', 0],
    ['رح آكل رز. نمت سبع ساعات.', 'Rice', 7],
  ])('rejects an invented meal while preserving unrelated sleep: %s', async (transcript, meal, sleepHours) => {
    vi.stubEnv('GEMINI_API_KEY', 'synthetic-test-key');
    generateContent.mockResolvedValue({ text: JSON.stringify({
      extractedData: { mealDetected: true, mealItems: [meal], meals: [{ mealItems: [meal] }], sleepHours },
    }) });
    const response = await post('/api/voice-checkin', { transcript, language: 'en' });
    expect(response.status).toBe(200);
    expect((await response.json()).extractedData).toMatchObject({
      mealDetected: false, mealItems: [], meals: [], sleepHours,
    });
  });

  it('does not ask a provider to log a recognized plan-only note', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'synthetic-test-key');
    generateContent.mockResolvedValue({ text: JSON.stringify({ extractedData: { mealItems: ['Rice'] } }) });
    const response = await post('/api/voice-checkin', { transcript: 'رح آكل رز', language: 'en' });
    expect(response.status).toBe(200);
    const { extractedData } = await response.json();
    expect(extractedData).toMatchObject({ mealDetected: false, mealItems: [], meals: [] });
    expect(generateContent).not.toHaveBeenCalled();
  });
});
