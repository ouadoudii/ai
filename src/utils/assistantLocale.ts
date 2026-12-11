import { isUiLanguage, type UiLanguage } from './uiLanguage';

export function resolveAssistantLocale(value: unknown, missing: UiLanguage = 'en'): UiLanguage {
  return isUiLanguage(value) ? value : value == null ? missing : 'en';
}

const englishCue = /\b(?:about|after|before|bread|could|did|does|eat|feel|great|have|how|i|is|it|meal|might|notice|recorded|sleep|thanks|that|the|this|try|was|were|what|when|which|why|with|would|you|your)\b/i;

// Check generated copy only. Input, quotes in context and food labels retain their source text.
export function assistantTextForLocale(value: unknown, locale: UiLanguage): string | undefined {
  if (typeof value !== 'string') return;
  const text = value.trim();
  const firstLetter = text.match(/\p{Letter}/u)?.[0];
  if (!firstLetter) return;
  if (locale === 'ar') return /\p{Script=Arabic}/u.test(firstLetter) ? text : undefined;
  return /\p{Script=Latin}/u.test(firstLetter) && englishCue.test(text) ? text : undefined;
}
