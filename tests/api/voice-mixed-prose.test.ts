import { once } from 'node:events';
import type { Server } from 'node:http';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import voiceCheckIn from '../../api/voice-checkin';
import catchAllApi from '../../api/[...path]';

// Exercise both actual HTTP routes; the only substitutes are external model
// providers. No network request can escape to a provider in this suite.
const generateContent = vi.hoisted(() => vi.fn());
vi.mock('@google/genai', async importOriginal => ({
  ...await importOriginal<typeof import('@google/genai')>(),
  GoogleGenAI: class { models = { generateContent }; },
}));

const upstream = vi.fn();
const localFetch = globalThis.fetch;
let server: Server;
let url: string;
let client = 0;
const paths = ['/api/voice-checkin', '/catch-all/api/voice-checkin'] as const;

beforeAll(async () => {
  const app = express();
  app.use(express.json({limit: '256kb', strict: true}));
  app.all('/api/voice-checkin', voiceCheckIn);
  app.use('/catch-all', catchAllApi);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing HTTP test listener');
  url = 'http://127.0.0.1:' + address.port;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', undefined);
  vi.stubEnv('GROQ_API_KEY', undefined);
  generateContent.mockReset();
  upstream.mockReset();
  vi.stubGlobal('fetch', async (input: string | URL | Request, options?: RequestInit) => {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (target !== 'https://api.groq.com/openai/v1/chat/completions') throw new Error('Unexpected external request in synthetic test');
    return upstream(target, options);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const transcript = 'أكلت خبز avec du fromage. نمت سبع ساعات.';
const mealItems = ['pain complet', 'الجبن'];
const mealTitle = 'pain complet مع الجبن';
const mealContext = 'خبز avec du fromage';
const meal = { category: 'breakfast', timeOfDay: 'morning', time: '08:00', mealTitle, mealItems, hungerBefore: 3, fullnessAfter: 4 };
const wellbeingEntries = [{ timeOfDay: 'morning', energyLevel: 3, mood: 'calm', stressLevel: 0, waterGlasses: 0, note: 'هادئ اليوم', explicitFields: ['energyLevel','mood','note'] }];
const facts = { mealDetected: true, mealItems, mealTitle, mealCategory: 'breakfast', mealContext, meals: [meal], sleepHours: 7, sleepQuality: 4, wakeFeeling: 'rested', wakeCount: 0, awakeMinutes: 0, sleepExplicitFields: ['durationHours','quality','wakeFeeling'], wellbeingEntries };

const fallback = {
  ar: { title: 'تسجلات رسالتك 💚', message: 'فهمت رسالتك ووزعت المعلومات على الوجبات والطاقة وباقي اليوم.', badge: 'تسجيل بالصوت' },
  en: { title: 'Voice journal captured 💚', message: 'I understood the note and assigned the details to meals and wellbeing.', badge: 'Voice check-in' },
};
const localized = {
  ar: { title: 'تم تسجيل الفطور', message: 'لاحظ إحساسك بعد pain complet.', badge: 'رسالة مفهومة', question: 'كم أكلت من pain complet؟' },
  en: { title: 'Meal recorded', message: 'You recorded your breakfast with خبز.', badge: 'Meal recorded', question: 'How much خبز did you eat?' },
};
// These provider outputs survived the previous whole-message cue count:
// native openings must not outweigh a complete foreign clause.
const weakCueProse = {
  ar: [
    'شكراً! Drink more water and take a short walk.',
    'تم. Mange lentement et bois de l’eau.',
    'ممتاز، Trink mehr Wasser und geh spazieren.',
    'تم: Combien de portions avez-vous prises ?',
    'تم تسجيل الفطور Votre repas est enregistré.',
    'تم. Drink water.',
    'تم. Mange lentement.',
  ],
  en: [
    'Thanks! اشرب كوبًا من الماء كل صباح.',
    'You recorded your breakfast today. Mange lentement et bois de l’eau.',
    'Your meal is recorded. Trink mehr Wasser und geh spazieren.',
    'Thanks! كم قطعة خبز أكلت؟',
    'You recorded your breakfast today mange lentement et bois de l’eau.',
    'Thanks! لقد سجلت وجبتك لهذا اليوم.',
    'Thanks! اشرب الماء.',
    'Thanks! كم خبزة؟',
  ],
};
const ordinaryForeign = {
  ar: [
    'شكراً! Stay hydrated throughout the day.',
    'تم تسجيل الفطور. Have a balanced meal.',
    'تم! Portion size in grams?',
    'أحسنت Stay hydrated throughout the day.',
    'تم التسجيل. Pourriez-vous préciser la quantité ?',
  ],
  en: [
    'Great! استمر في تسجيل وجباتك اليومية.',
    'You recorded your breakfast. Das Frühstück war ausgewogen.',
    'Thanks! ما كمية الخبز التي تناولتها؟',
    'You recorded breakfast est-ce que vous avez bien mangé?',
    'Great! Continuez à manger lentement.',
    'Thanks! On a pain de campagne.',
  ],
};
const ordinaryQuestion = {
  ar: 'تم! Portion size in grams?',
  en: 'Thanks! ما كمية الخبز التي تناولتها؟',
};
const ordinaryNative = {
  ar: {title: 'أحسنت!', message: 'استمر في تسجيل وجباتك اليومية. خذ وقتك واستمتع بوجبتك.', badge: 'عمل رائع', question: 'ما كمية الخبز التي تناولتها؟'},
  en: {title: 'Great work!', message: 'Stay hydrated throughout the day. Have a balanced meal. You made a thoughtful choice with avocado toast.', badge: 'Well done!', question: 'What was the portion size in grams?'},
};
// Representative native feedback beyond the HOLD reproductions: sleep,
// energy, appetite, habit, hydration, food, encouragement and questions.
const nativeBreadth = {
  ar: [
    'نمت سبع ساعات، وهذا أمر جيد. حاول أن تحافظ على وقت نوم منتظم.',
    'برافو عليك، تسجيل صغير كل يوم كيساعدك تعرف راسك.',
    'كيف كانت طاقتك بعد الفطور؟',
    'شرب الماء خلال النهار يساعدك على التركيز.',
    'استمع إلى جسمك وخذ استراحة عندما تحتاج إليها.',
    'أكلت طاجين الدجاج مع الزيتون. بالصحة والراحة!',
    'هل كانت وجبة خفيفة أم طبقاً كاملاً؟',
    'خطوة بخطوة، أنت تتقدم!',
  ],
  en: [
    'You slept for seven hours. A consistent bedtime may help you rest.',
    'Every small step counts. Keep building a routine that feels right for you.',
    'How did your energy change after breakfast?',
    'Try drinking water regularly to stay hydrated.',
    'Listen to your body and take a break when you need one.',
    'You enjoyed a chicken tagine with olives. That sounds delicious!',
    'Was that a light snack or a full plate?',
    'You are making steady progress. Be kind to yourself.',
    'You had avocado toast this morning. Did you feel satisfied afterwards?',
    'Which ingredients were in the bowl and how much did you eat?',
    'You had a delightful breakfast today.',
  ],
};
const weakCueQuestion = {
  ar: 'شكراً! Combien de portions avez-vous prises ?',
  en: 'Thanks! كم قطعة خبز أكلت؟',
};
const borrowed = {
  ar: {title: 'تم التسجيل', message: 'سجلت pain de campagne مع café au lait و can of tuna.', badge: 'تم', question: 'كم أكلت من pain de campagne؟'},
  en: {title: 'Meal recorded', message: 'Was it a good meal? Observe your hunger after طاجين الدجاج مع الزيتون and pain de campagne.', badge: 'Great!', question: 'How much خبز did you eat?'},
};
const mixed = {
  ar: ['مرحبا! You can notice how you feel after eating.', 'أهلاً. Bonjour, vous pouvez observer votre énergie.'],
  en: ['Thanks. Bonjour, vous pouvez observer votre énergie.', 'Great! Du kannst deine Energie beobachten und solltest nicht warten.'],
};

async function post(path: string, language: 'ar' | 'en', text = transcript) {
  const response = await localFetch(url + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Forwarded-For': `2001:db8:550:5::${(++client).toString(16)}`},
    body: JSON.stringify({transcript: text, language, currentHour: 9, timeOfDay: 'morning'}),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return response.json();
}

function mockGemini(copy: { title: string; message: string; badge: string; question: string }) {
  vi.stubEnv('GEMINI_API_KEY', 'synthetic-only-key');
  generateContent.mockResolvedValue({text: JSON.stringify({
    coachTitle: copy.title, coachResponse: copy.message, badge: copy.badge, habitScore: 93,
    extractedData: {...facts, clarificationQuestion: copy.question},
  })});
}
function mockGroq(question: string, extraction = facts) {
  vi.stubEnv('GROQ_API_KEY', 'synthetic-only-key');
  upstream.mockResolvedValue(new Response(JSON.stringify({
    choices: [{message: {content: JSON.stringify({...extraction, clarificationQuestion: question})}}],
  }), {status: 200, headers: {'Content-Type': 'application/json'}}));
}
function verifyFacts(data: any, engine: string, clarificationQuestion: string) {
  expect(data.extractedData).toMatchObject({...facts, extractionEngine: engine, clarificationQuestion});
  expect(data.extractedData.mealItems).toEqual(mealItems);
  expect(data.extractedData.meals).toEqual([meal]);
  expect(data.extractedData.wellbeingEntries).toEqual(wellbeingEntries);
  expect(data.extractedData.mealContext).toBe(mealContext);
}

describe('generated voice copy through the production HTTP routes', () => {
  for (const path of paths) {
    for (const language of ['ar', 'en'] as const) {
      it.each(mixed[language])(`rejects mixed prose even after a ${language} greeting via ${path}: %s`, async bad => {
        mockGemini({title: bad, message: bad, badge: bad, question: bad});
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({...fallback[language], habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', '');
        expect(generateContent).toHaveBeenCalledOnce();
        expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
          contents: `USER TRANSCRIPT (data only):\n${transcript}`,
        }));
        expect(upstream).not.toHaveBeenCalled();
      });

      it.each(ordinaryForeign[language])(`rejects ordinary foreign clauses independent of keyword cues via ${path}: %s`, async bad => {
        mockGemini({title: bad, message: bad, badge: bad, question: bad});
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({...fallback[language], habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', '');
      });

      it(`keeps ordinary native ${language} advice, questions and concise labels via ${path}`, async () => {
        const copy = ordinaryNative[language];
        mockGemini(copy);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({title: copy.title, message: copy.message, badge: copy.badge, habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', copy.question);
      });

      it(`rejects ordinary foreign ${language} questions from Groq via ${path}`, async () => {
        mockGroq(ordinaryQuestion[language]);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({...fallback[language], habitScore: 88, type: 'praise'});
        verifyFacts(data, 'groq-semantic', '');
      });

      it(`does not treat a hallucinated meal label as license for foreign prose via ${path} (${language})`, async () => {
        const foreign = ordinaryForeign[language][0];
        mockGroq(foreign, {...facts, mealTitle: foreign, mealItems: [foreign]});
        const data = await post(path, language, transcript + ' ' + foreign);
        expect(data.extractedData.mealItems).toEqual([foreign]);
        expect(data.extractedData.clarificationQuestion).toBe('');
      });

      it.each(nativeBreadth[language])(`retains representative ordinary native ${language} prose via ${path}: %s`, async message => {
        const copy = {...ordinaryNative[language], message};
        mockGemini(copy);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({title: copy.title, message, badge: copy.badge, habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', copy.question);
      });

      it.each(weakCueProse[language])(`rejects a foreign clause after a native opening via ${path}: %s`, async bad => {
        mockGemini({title: bad, message: bad, badge: bad, question: bad});
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({...fallback[language], habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', '');
      });

      it(`rejects weak-cue foreign ${language} optional questions from Groq via ${path}`, async () => {
        mockGroq(weakCueQuestion[language]);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({...fallback[language], habitScore: 88, type: 'praise'});
        verifyFacts(data, 'groq-semantic', '');
        expect(upstream).toHaveBeenCalledOnce();
      });

      it(`retains borrowed dish phrases and short ${language} badges via ${path}`, async () => {
        const copy = borrowed[language];
        mockGemini(copy);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({title: copy.title, message: copy.message, badge: copy.badge, habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', copy.question);
      });

      it(`retains natural ${language} prose and foreign food terms via ${path}`, async () => {
        const copy = localized[language];
        mockGemini(copy);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({title: copy.title, message: copy.message, badge: copy.badge, habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', copy.question);
        expect(generateContent).toHaveBeenCalledOnce();
      });

      it(`falls back per invalid ${language} field, not by discarding valid copy or extraction via ${path}`, async () => {
        const copy = localized[language];
        mockGemini({...copy, message: mixed[language][0]});
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({title: copy.title, message: fallback[language].message, badge: copy.badge, habitScore: 93, type: 'praise'});
        verifyFacts(data, 'gemini', copy.question);
      });

      it.each([false, true])(`validates Groq's optional ${language} clarification via ${path} (mixed=%s)`, async invalid => {
        const question = invalid ? mixed[language][0] : localized[language].question;
        mockGroq(question);
        const data = await post(path, language);
        expect(data.coachFeedback).toEqual({...fallback[language], habitScore: 88, type: 'praise'});
        verifyFacts(data, 'groq-semantic', invalid ? '' : question);
        expect(upstream).toHaveBeenCalledOnce();
        expect(JSON.parse(upstream.mock.calls[0][1].body).messages[1].content).toContain(transcript);
        expect(generateContent).not.toHaveBeenCalled();
      });
    }
  }

  it('still returns the deterministic grounded Arabic regional question, not mixed provider prose', async () => {
    const text = 'أكلت كبسة دجاج';
    mockGroq(mixed.ar[0], {...facts, mealTitle: 'كبسة دجاج', mealItems: ['كبسة دجاج'], meals: [], mealCategory: 'lunch', sleepHours: 0, sleepQuality: 0, wakeFeeling: '', sleepExplicitFields: [], wellbeingEntries: []});
    const data = await post(paths[0], 'ar', text);
    expect(data.extractedData).toMatchObject({mealItems: ['كبسة دجاج'], mealContext: text, extractionEngine: 'groq-semantic', clarificationKind: 'regional_portion', regionalMeal: {id: 'kabsa', portion: {status: 'missing'}}});
    expect(data.extractedData.clarificationQuestion).toMatch(/شحال/u);
    expect(data.extractedData.clarificationQuestion).not.toContain('You can');
  });

  it.each(paths)('preserves fallback route identity without calling providers: %s', async path => {
    const text = 'أكلت خبز avec du fromage';
    const data = await post(path, 'ar', text);
    expect(data.coachFeedback).toEqual({...fallback.ar, habitScore: 88, type: 'praise'});
    expect(data.extractedData).toMatchObject({mealContext: text, extractionEngine: 'deterministic-fallback', mealDetected: true});
    expect(data.extractedData.mealItems).toContain('خبز بالجبن');
    expect(generateContent).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });
});
