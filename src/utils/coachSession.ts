import type { CoachChatMessage } from '../types';
import type { Scope } from '../auth/journalScope';
import { LEGACY_COACH_SESSION_KEY, PersonalContextStorageError, readPersonalContextLocked, withPersonalContext, writePersonalContextLocked } from '../auth/personalContext';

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

function readCoachSnapshotLocked(scope:Scope):{raw:string|null;messages:CoachChatMessage[]} {
  const snapshot=readPersonalContextLocked('coach',scope);
  if(snapshot.raw===null)return{raw:null,messages:[]};
  const parsed=snapshot.value;
  // Validate every required core row, including rows outside the visible
  // window. Optional metadata is opaque: preserve it on append, and let
  // presentation filter unsafe suggestion labels without rewriting history.
  if(!Array.isArray(parsed)||!parsed.every(isCoachMessage))throw new PersonalContextStorageError();
  return {raw:snapshot.raw,messages:parsed};
}

export function readCoachSessionLocked(scope: Scope): CoachChatMessage[] {
  return readCoachSnapshotLocked(scope).messages.slice(-MAX_SESSION_MESSAGES);
}

export function appendCoachTurnLocked(scope: Scope, message: CoachChatMessage): {previous:CoachChatMessage[];messages:CoachChatMessage[]} {
  const previous=readCoachSnapshotLocked(scope);
  if(!isCoachMessage(message))throw new PersonalContextStorageError();
  const messages=[...previous.messages,message].slice(-MAX_SESSION_MESSAGES);
  writePersonalContextLocked('coach',scope,previous.raw,messages);
  return {previous:previous.messages.slice(-MAX_SESSION_MESSAGES),messages};
}

export function appendCoachMessageLocked(scope:Scope,message:CoachChatMessage):CoachChatMessage[]{
  return appendCoachTurnLocked(scope,message).messages;
}

export const readCoachSession = (scope: Scope | undefined): Promise<CoachChatMessage[]> =>
  withPersonalContext(scope, () => true, readCoachSessionLocked);

export const restoreCoachSessionOrDefault = async (defaultMessages: CoachChatMessage[], scope: Scope | undefined): Promise<CoachChatMessage[]> => {
  const restored = await readCoachSession(scope);
  return restored.length > 0 ? restored : defaultMessages;
};

export const writeCoachSession = (messages: CoachChatMessage[], scope: Scope | undefined): Promise<void> =>
  withPersonalContext(scope, () => true, current => {
    const previous=readCoachSnapshotLocked(current);
    if(!Array.isArray(messages)||!messages.every(isCoachMessage))throw new PersonalContextStorageError();
    writePersonalContextLocked('coach',current,previous.raw,messages.slice(-MAX_SESSION_MESSAGES));
  });
