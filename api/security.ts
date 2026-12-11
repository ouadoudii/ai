import type { Request, Response, NextFunction } from 'express';
import { resolveAssistantLocale } from '../src/utils/assistantLocale.js';
import type { UiLanguage } from '../src/utils/uiLanguage.js';

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;
const buckets = new Map<string, { count: number; resetAt: number }>();

export const LIMITS = {
  transcript: 4_000,
  query: 2_000,
  moments: 100,
  checkIns: 100,
} as const;

function clientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (raw?.split(',')[0]?.trim() || req.ip || 'unknown').slice(0, 128);
}

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  const key = clientKey(req);
  const existing = buckets.get(key);
  const bucket = !existing || existing.resetAt <= now
    ? { count: 0, resetAt: now + WINDOW_MS }
    : existing;

  bucket.count += 1;
  buckets.set(key, bucket);

  res.setHeader('RateLimit-Limit', String(MAX_REQUESTS));
  res.setHeader('RateLimit-Remaining', String(Math.max(0, MAX_REQUESTS - bucket.count)));
  res.setHeader('RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

  if (bucket.count > MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return publicError(res, 429, 'Too many requests', requestAssistantLocale(req));
  }

  next();
}

export function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\u0000/g, '').trim();
  if (!text || text.length > maxLength) return null;
  return text;
}

export function safeArray(value: unknown, maxItems: number): any[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  return value;
}

export function requestAssistantLocale(req: Request, missing: UiLanguage = 'en'): UiLanguage {
  return resolveAssistantLocale(req.body?.language ?? req.headers?.['x-ui-language'], missing);
}

const arabicErrors: Record<string, string> = {
  'Too many requests': 'طلبات كثيرة. حاول مرة أخرى بعد قليل.',
  'Method not allowed': 'طريقة الطلب غير مسموح بها.',
  'Invalid transcript': 'أدخل نصًا صالحًا للرسالة الصوتية.',
  'Invalid coach request': 'أدخل سؤالًا صالحًا للمرشد.',
  'Coach chat failed': 'تعذّر الحصول على رد من المرشد الآن.',
  'AI Voice Processing failed': 'تعذّرت معالجة الرسالة الصوتية الآن.',
  'Request too large': 'حجم الطلب أكبر من الحد المسموح.',
  'Invalid JSON': 'تنسيق الطلب غير صالح.',
  'Internal server error': 'تعذّرت معالجة الطلب الآن.',
  'Server transcription is not configured': 'تفريغ الصوت غير متاح حاليًا.',
  'Unsupported audio type': 'صيغة الملف الصوتي غير مدعومة.',
  'Missing audio': 'لم يصل تسجيل صوتي.',
  'Empty transcription': 'لم يُعثر على كلام في التسجيل.',
  'Audio too large': 'حجم التسجيل الصوتي أكبر من الحد المسموح.',
  'Transcription rate limit reached': 'طلبات تفريغ كثيرة. حاول مرة أخرى بعد قليل.',
  'Server transcription unavailable': 'يتعذّر تفريغ الصوت الآن.',
};

export function publicError(res: Response, status: number, error: string, language?: UiLanguage) {
  // Keep the legacy error field for existing clients. The UI gets localized copy separately.
  const message = language === 'ar' ? arabicErrors[error] ?? arabicErrors['Internal server error'] : error;
  return res.status(status).json({ error, ...(language ? { message } : {}) });
}

export function applyApiSecurityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
}
