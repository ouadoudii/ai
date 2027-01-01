import { describe, expect, it } from 'vitest';
import { JournalStartupFailure, type JournalStartupFailureReason } from '../../src/auth/journalScope';
import { startupRecoveryCopy, verifiedStartupBuild } from '../../src/utils/startupRecoveryUi';

describe('startup diagnostic allowlist', () => {
  const reasons: JournalStartupFailureReason[] = [
    'lock-unavailable', 'blocked', 'scope-invalid', 'storage-unreadable',
    'identity-conflict', 'credential-unverified', 'owner-mismatch', 'journal-invalid',
    'legacy-migration-unverified', 'legacy-source-invalid', 'legacy-target-invalid',
    'legacy-id-conflict', 'legacy-copy-unverified', 'legacy-removal-unverified', 'legacy-finalization-unverified', 'quarantine-unverified', 'scope-publication-unverified', 'storage-changed', 'activation-receipt-unverified', 'activation-proof-unverified',
  ];
  for (const language of ['ar', 'en'] as const) {
    it(`has distinct localized copy and stable codes in ${language}`, () => {
      const copy = reasons.map(reason => startupRecoveryCopy(language, new JournalStartupFailure(reason)));
      expect(copy.map(item => item.reason)).toEqual(reasons);
      expect(new Set(copy.map(item => item.message)).size).toBe(reasons.length);
      expect(copy.every(item => item.preservation && item.reload)).toBe(true);
    });
    it(`never exposes arbitrary errors or unknown codes in ${language}`, () => {
      for (const error of [new Error('SECRET'), { reason: 'blocked' }, new JournalStartupFailure('SECRET' as JournalStartupFailureReason), new JournalStartupFailure('__proto__' as JournalStartupFailureReason)]) {
        const copy = startupRecoveryCopy(language, error);
        expect(copy.reason).toBe('unknown');
        expect(JSON.stringify(copy)).not.toContain('SECRET');
      }
    });
  }
  it('only displays an exact public build stamp', () => {
    const sha = 'a'.repeat(40);
    expect(verifiedStartupBuild(sha)).toBe(sha);
    for (const value of ['local', 'SECRET', sha+'\n', sha+'0', sha.toUpperCase(), null, {}, 123]) expect(verifiedStartupBuild(value)).toBeNull();
  });
});
