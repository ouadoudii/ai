import { isUiLanguage, type UiLanguage } from './uiLanguage';

export function resolveAssistantLocale(value: unknown, missing: UiLanguage = 'en'): UiLanguage {
  return isUiLanguage(value) ? value : value == null ? missing : 'en';
}

const englishCue = /\b(?:about|after|before|bread|certainly|definitely|exactly|roughly|approximately|yes|consider|could|did|does|eat|feel|great|have|how|i|is|it|meal|might|notice|recorded|sleep|thanks|that|the|this|try|was|were|what|when|which|why|with|would|you|your)\b/i;

// Check generated copy only. Input, quotes in context and food labels retain their source text.
export function assistantTextForLocale(value: unknown, locale: UiLanguage): string | undefined {
  if (typeof value !== 'string') return;
  const text = value.trim();
  const firstLetter = text.match(/\p{Letter}/u)?.[0];
  if (!firstLetter) return;
  if (locale === 'ar') return /\p{Script=Arabic}/u.test(firstLetter) ? text : undefined;
  return /\p{Script=Latin}/u.test(firstLetter) && englishCue.test(text) ? text : undefined;
}

// Check the prose, not every dish name: recognized foreign-language prose
// must not pass solely because a greeting or a food name matches the locale.
const englishProse = new Set('after can could did does feel have how i is it might should that the this was we were what when where which why will would you your'.split(' '));
const frenchProse = new Set('apres bonjour comment dans des donc merci notre nous pouvez pourriez pour que quelle votre vous'.split(' '));
const germanProse = new Set('aber deine deinem deinen kannst konnte nach nicht sollten unser warum welche wenn wie wird wirst'.split(' '));

export function coachTextForLocale(value: unknown, locale: UiLanguage): string | undefined {
  const text = assistantTextForLocale(value, locale);
  if (!text) return;
  const words = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/\p{Script=Latin}+/gu) ?? [];
  const score = (cues: Set<string>) => new Set(words.filter(word => cues.has(word))).size;
  const english = score(englishProse);
  const other = Math.max(score(frenchProse), score(germanProse));
  if (locale === 'ar') return english >= 2 || other >= 2 ? undefined : text;
  return other > 0 && other >= english ? undefined : text;
}
