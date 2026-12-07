import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const requireFromTest = createRequire(import.meta.url);

describe('minimatch security regression GHSA-3924-r96c-gp9w', () => {
  it.each(['eslint', '@typescript-eslint/typescript-estree'])(
    'keeps default matching case-sensitive after untrusted options via %s',
    (consumer) => {
      const requireFromConsumer = createRequire(requireFromTest.resolve(consumer));
      const { minimatch } = requireFromConsumer('minimatch') as {
        minimatch: (path: string, pattern: string, options?: Record<string, unknown>) => boolean;
      };
      const pattern = `rhythm-security-${consumer.replace(/[^a-z]/g, '-')}.txt`;
      const upper = pattern.toUpperCase();
      expect(minimatch(upper, pattern + '.control')).toBe(false);
      minimatch(upper, pattern, JSON.parse('{"__proto__":{"nocase":true}}'));
      expect(minimatch(upper, pattern)).toBe(false);
      expect(minimatch(upper, pattern, { nocase: true })).toBe(true);
      expect(minimatch(upper, pattern)).toBe(false);
      expect(minimatch(pattern, pattern)).toBe(true);
    },
  );
});
