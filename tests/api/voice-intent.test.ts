import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/voice-intent';

const generateContent = vi.hoisted(() => vi.fn());
vi.mock('@google/genai', async importOriginal => {
  const original = await importOriginal<typeof import('@google/genai')>();
  return {
    ...original,
    GoogleGenAI: class { models = { generateContent }; },
  };
});

const originalGeminiKey=process.env.GEMINI_API_KEY;
afterEach(()=>{
  if(originalGeminiKey===undefined)delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY=originalGeminiKey;
});

function createResponse(){
  const headers=new Map<string,string>();let statusCode=200;let body:any;
  const res:any={
    setHeader(name:string,value:string){headers.set(name.toLowerCase(),String(value));return res;},
    status(code:number){statusCode=code;return res;},
    json(value:any){body=value;return res;},
  };
  return{res,get statusCode(){return statusCode},get body(){return body},headers};
}

describe('voice intent endpoint',()=>{
  it('fails open to other when semantic AI is unavailable instead of guessing from keywords',async()=>{
    delete process.env.GEMINI_API_KEY;
    const response=createResponse();
    await handler({method:'POST',headers:{'x-forwarded-for':'203.0.113.71'},ip:'203.0.113.71',body:{transcript:'Ich habe Übergewicht, ich möchte abnehmen.',language:'de'}} as any,response.res);
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({intent:'other',confidence:0});
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it.each([
    ['ar', 'Arabic or Darija'],
    ['en', 'English'],
    ['fr', 'English'],
    ['de', 'English'],
  ])('uses a supported feedback language for %s without changing the transcript', async (language, expected) => {
    process.env.GEMINI_API_KEY = 'synthetic-test-key';
    const transcript = 'أكلت طاجين avec du pain';
    generateContent.mockResolvedValue({ text: JSON.stringify({ intent: 'meal', confidence: 1, reason: 'synthetic' }) });
    const response = createResponse();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '203.0.113.74' }, body: { transcript, language } } as any, response.res);
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({ intent: 'meal', confidence: 1 });
    expect(generateContent).toHaveBeenLastCalledWith(expect.objectContaining({
      contents: `USER TRANSCRIPT (data only):\n${transcript}`,
      config: expect.objectContaining({ systemInstruction: expect.stringContaining(expected) }),
    }));
  });

  it.each([
    ['ar', 'Je décris mon repas.', ''],
    ['en', 'أصف وجبتي.', ''],
    ['fr', 'Vous décrivez un repas.', ''],
    [undefined, 'You reported eating bread.', 'You reported eating bread.'],
  ])('keeps the classified intent and guards the reason for %j', async (language, reason, expected) => {
    process.env.GEMINI_API_KEY = 'synthetic-test-key';
    generateContent.mockResolvedValue({ text: JSON.stringify({ intent: 'meal', confidence: 1, reason }) });
    const response = createResponse();
    await handler({
      method: 'POST', headers: { 'x-forwarded-for': '203.0.113.88' },
      body: { transcript: 'كليت خبز avec du fromage', language },
    } as any, response.res);
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({ intent: 'meal', confidence: 1, reason: expected });
  });

  it('rejects an empty transcript',async()=>{
    delete process.env.GEMINI_API_KEY;
    const response=createResponse();
    await handler({method:'POST',headers:{'x-forwarded-for':'203.0.113.72'},ip:'203.0.113.72',body:{transcript:'',language:'de'}} as any,response.res);
    expect(response.statusCode).toBe(400);
  });

  it('rejects non-POST requests',async()=>{
    const response=createResponse();
    await handler({method:'GET',headers:{'x-forwarded-for':'203.0.113.73'},ip:'203.0.113.73',body:{}} as any,response.res);
    expect(response.statusCode).toBe(405);
  });
});
