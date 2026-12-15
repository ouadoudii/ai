import type { Request, Response } from 'express';
import { LIMITS, cleanText, publicError, requestAssistantLocale } from './security.js';

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
type VoiceLanguage = 'ar' | 'en' | 'de' | 'fr';

async function readRawBody(req: Request): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > MAX_AUDIO_BYTES) throw new Error('audio-too-large');
    return req.body;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req as any) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_AUDIO_BYTES) throw new Error('audio-too-large');
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function extensionFor(contentType: string) {
  if (contentType.includes('ogg')) return 'ogg';
  if (contentType.includes('wav')) return 'wav';
  if (contentType.includes('mp4') || contentType.includes('m4a')) return 'm4a';
  return 'webm';
}

function requestedVoiceLanguage(req: Request): VoiceLanguage | null {
  const value = String(req.headers['x-voice-language'] || '').toLowerCase();
  return value === 'ar' || value === 'en' || value === 'de' || value === 'fr' ? value : null;
}

function hasArabicScript(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

function transcriptionPrompt(forcedLanguage: VoiceLanguage | null) {
  const base = 'اكتب الكلام كما قيل حرفياً بلا ترجمة. افهم الدارجة المغربية والجزائرية والتونسية والليبية والمصرية والسودانية والشامية والعراقية والخليجية واليمنية، وكذلك العربية الفصحى والكلام المختلط بالفرنسية أو الإنجليزية. انتبه خصوصاً لأسماء الأكل والشرب والكميات وطريقة التحضير مثل: بيض، بيض مسلوق، بيض مقلي، مسمن، بغرير، حريرة، طاجين، كسكس، رفيسة، بسطيلة، بيصارة، زعلوك، تكتوكة، أتاي، قهوة بالحليب، خبز، زيت الزيتون. لا تعيد الصياغة.';
  if (forcedLanguage !== 'ar') return base;
  return `${base} هذه محاولة استرجاع عربية: اكتب كل الكلمات العربية والدارجة بالحروف العربية حتى لو كان النطق عامياً أو سبق أن ظهر بحروف لاتينية/Arabizi مثل klit, khobz, bayd, atay, 3dess, 7lib أو 9ahwa. احتفظ فقط بالكلمات الفرنسية أو الإنجليزية الحقيقية بلغتها الأصلية، ولا تحوّلها إلى كلمات عربية مختلفة.`;
}

async function groqTranscribe(audio: Buffer, contentType: string, forcedLanguage: VoiceLanguage | null) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('not-configured');

  const form = new FormData();
  form.append('file', new Blob([audio], { type: contentType }), `voice.${extensionFor(contentType)}`);
  form.append('model', 'whisper-large-v3');
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');
  if (forcedLanguage) form.append('language', forcedLanguage);
  form.append('prompt', transcriptionPrompt(forcedLanguage));

  const upstream = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!upstream.ok) {
    const err = new Error(`groq-${upstream.status}`);
    (err as any).status = upstream.status;
    throw err;
  }

  const data = await upstream.json() as { text?: unknown; language?: unknown };
  const text = cleanText(data?.text, LIMITS.transcript);
  if (!text) throw new Error('empty-transcription');
  return { text, language: typeof data.language === 'string' ? data.language : null };
}

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');

  const language = requestAssistantLocale(req);
  if (req.method !== 'POST') return publicError(res, 405, 'Method not allowed', language);
  if (!process.env.GROQ_API_KEY) return publicError(res, 503, 'Server transcription is not configured', language);

  try {
    const contentType = String(req.headers['content-type'] || 'audio/webm').split(';')[0].toLowerCase();
    if (!contentType.startsWith('audio/') && contentType !== 'application/octet-stream') {
      return publicError(res, 415, 'Unsupported audio type', language);
    }

    const audio = await readRawBody(req);
    if (!audio.length) return publicError(res, 400, 'Missing audio', language);
    const preferredLanguage = requestedVoiceLanguage(req);

    // First let Whisper identify the language itself. This performs better for
    // Darija and mixed-language speech. If an Arabic voice session comes back
    // entirely in Latin script, run one Arabic-constrained recovery pass: auto
    // detection can otherwise misclassify Darija as French/English and turn food
    // names into unrelated Latin words. Keep the auto result unless the recovery
    // actually restores Arabic script, so genuine mixed/French speech is not
    // replaced just because the UI language is Arabic.
    try {
      const auto = await groqTranscribe(audio, contentType, null);
      if (preferredLanguage === 'ar' && !hasArabicScript(auto.text)) {
        try {
          const recovered = await groqTranscribe(audio, contentType, 'ar');
          if (hasArabicScript(recovered.text)) {
            return res.status(200).json({ text: recovered.text, engine: 'whisper-large-v3-ar-recovery', detectedLanguage: recovered.language });
          }
        } catch {
          // Recovery is best-effort. A usable auto transcript is better than
          // failing the request because the second pass was unavailable.
        }
      }
      return res.status(200).json({ text: auto.text, engine: 'whisper-large-v3-auto', detectedLanguage: auto.language });
    } catch (firstError) {
      const retryLanguage = preferredLanguage || 'ar';
      const forced = await groqTranscribe(audio, contentType, retryLanguage);
      return res.status(200).json({ text: forced.text, engine: `whisper-large-v3-${retryLanguage}-retry`, detectedLanguage: forced.language });
    }
  } catch (error: any) {
    if (error?.message === 'audio-too-large') return publicError(res, 413, 'Audio too large', language);
    const status = Number(error?.status);
    if (status === 429) return publicError(res, 429, 'Transcription rate limit reached', language);
    console.warn('Server transcription unavailable');
    return publicError(res, 502, 'Server transcription unavailable', language);
  }
}
