import { describe, expect, it } from 'vitest';
import { accountGateCopy, englishAccountGateCopy, accountFeedbackText, type AccountFeedbackKey } from '../../src/components/CaryAccountGateCopy';

describe('bilingual account feedback', () => {
  it('renders the same pending feedback key in either current language', () => {
    const cases: Array<[AccountFeedbackKey, string, string]> = [
      ['created', 'تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم سجّل الدخول.', 'Account created. Confirm your email, then sign in.'],
      ['failed', 'تعذر تسجيل الدخول', 'Could not sign in'],
      ['signupFailed', 'تعذر إنشاء الحساب', 'Could not create an account'],
      ['emailRequired', 'أدخل بريدك الإلكتروني.', 'Enter your email address.'],
      ['emailInvalid', 'أدخل بريداً إلكترونياً صالحاً.', 'Enter a valid email address.'],
      ['passwordRequired', 'أدخل كلمة المرور.', 'Enter your password.'],
      ['passwordTooShort', 'استخدم ستة أحرف على الأقل في كلمة المرور.', 'Use at least six characters.'],
    ];
    for (const [key, ar, en] of cases) {
      expect(accountFeedbackText(accountGateCopy, key)).toBe(ar);
      expect(accountFeedbackText(englishAccountGateCopy, key)).toBe(en);
      expect(accountFeedbackText(accountGateCopy, key)).toBe(ar);
    }
  });

  it('keeps cleared feedback empty in either language', () => {
    expect(accountFeedbackText(accountGateCopy, null)).toBe('');
    expect(accountFeedbackText(englishAccountGateCopy, null)).toBe('');
  });
});
