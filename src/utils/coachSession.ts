import type { CoachChatMessage } from '../types';
import type { Scope } from '../auth/journalScope';
import { LEGACY_COACH_SESSION_KEY, readPersonalContextLocked, withPersonalContext, writePersonalContextLocked } from '../auth/personalContext';

export const COACH_SESSION_STORAGE_KEY = LEGACY_COACH_SESSION_KEY;
const MAX_SESSION_MESSAGES = 40;

const isCoachMessage = (value: unknown): value is CoachChatMessage => {
  if (!value || typeof value !== 'object') return false;
  const message = value as Partial<CoachChatMessage>;
  return (
    typeof message.id === 'string' &&
    (message.sender === 'user' || message.sender === 'coach') &&
    typeof message.text === 'string' &&
    typeof message.timestamp === 'string'
  );
};

export function readCoachSessionLocked(scope: Scope): CoachChatMessage[] {
  const parsed = readPersonalContextLocked('coach', scope);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isCoachMessage).slice(-MAX_SESSION_MESSAGES);
}

export function appendCoachMessageLocked(scope: Scope, message: CoachChatMessage): CoachChatMessage[] {
  const messages = [...readCoachSessionLocked(scope), message].slice(-MAX_SESSION_MESSAGES);
  writePersonalContextLocked('coach', scope, messages);
  return messages;
}

export const readCoachSession = (scope: Scope | undefined): Promise<CoachChatMessage[]> =>
  withPersonalContext(scope, () => true, readCoachSessionLocked).catch(() => []);

export const restoreCoachSessionOrDefault = async (defaultMessages: CoachChatMessage[], scope: Scope | undefined): Promise<CoachChatMessage[]> => {
  const restored = await readCoachSession(scope);
  return restored.length > 0 ? restored : defaultMessages;
};

export const writeCoachSession = (messages: CoachChatMessage[], scope: Scope | undefined): Promise<void> =>
  withPersonalContext(scope, () => true, current => writePersonalContextLocked('coach', current, messages.slice(-MAX_SESSION_MESSAGES)));
