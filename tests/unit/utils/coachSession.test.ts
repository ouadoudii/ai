import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COACH_SESSION_STORAGE_KEY,
  readCoachSession,
  restoreCoachSessionOrDefault,
  writeCoachSession,
} from '../../../src/utils/coachSession';
import { personalContextKey } from '../../../src/auth/personalContext';
import { installPersonalScopeFixture, testGuestScope } from '../../support/personal-scope-fixture';
import { CoachChatMessage } from '../../../src/types';

const messages: CoachChatMessage[] = [
  { id: 'u1', sender: 'user', text: 'Heute war ich nach dem Mittagessen müde.', timestamp: '14:10' },
  { id: 'c1', sender: 'coach', text: 'Dann schauen wir auf Mittagessen und Schlaf zusammen.', timestamp: '14:11' },
];

const welcome: CoachChatMessage[] = [
  { id: 'welcome', sender: 'coach', text: 'Hallo, ich bin Cary.', timestamp: 'Heute' },
];

describe('coach session continuity', () => {
  const values = new Map<string,string>();
  const key=personalContextKey('coach',testGuestScope);
  beforeEach(()=>{values.clear();installPersonalScopeFixture(values)});
  afterEach(()=>vi.unstubAllGlobals());
  it('restores a valid Cary conversation after remount', async () => {
    await writeCoachSession(messages,testGuestScope);
    expect(await readCoachSession(testGuestScope)).toEqual(messages);
    expect(values.has(key)).toBe(true);
    expect(values.has(COACH_SESSION_STORAGE_KEY)).toBe(false);
  });

  it('prefers the restored thread over the default welcome message', async () => {
    values.set(key,JSON.stringify(messages));
    expect(await restoreCoachSessionOrDefault(welcome,testGuestScope)).toEqual(messages);
  });

  it('uses the default welcome message when no previous thread exists', async () => {
    expect(await restoreCoachSessionOrDefault(welcome,testGuestScope)).toEqual(welcome);
  });

  it('rejects malformed owned data without rewriting it or showing a fresh conversation', async () => {
    values.set(key,'{not-json');
    await expect(readCoachSession(testGuestScope)).rejects.toThrow();
    await expect(restoreCoachSessionOrDefault(welcome,testGuestScope)).rejects.toThrow();
    await expect(writeCoachSession(messages,testGuestScope)).rejects.toThrow();
    expect(values.get(key)).toBe('{not-json');
  });

  it('keeps the session bounded to the latest 40 messages', async () => {
    const many = Array.from({ length: 45 }, (_, index): CoachChatMessage => ({
      id: `u${index}`,
      sender: 'user',
      text: `message ${index}`,
      timestamp: '12:00',
    }));
    await writeCoachSession(many,testGuestScope);
    const restored=await readCoachSession(testGuestScope);
    expect(restored).toHaveLength(40);
    expect(restored[0].id).toBe('u5');
  });
});
