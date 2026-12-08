import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const component=fs.readFileSync(path.join(process.cwd(),'src/components/CaryAccountGate.tsx'),'utf8');
const copy=fs.readFileSync(path.join(process.cwd(),'src/components/CaryAccountGateCopy.ts'),'utf8');

describe('Arabic-first bilingual account gate',()=>{
  it('does not expose historical language choices',()=>{
    expect(component).not.toContain('account-language');
    expect(component).not.toContain('<select');
    for(const value of ['de','en','fr']) expect(component).not.toContain(`<option value="${value}">`);
    expect(component).not.toContain('setLanguage');
    expect(component).not.toContain('AppLanguage');
  });

  it('keeps existing Arabic copy and never reveals raw provider errors',()=>{
    expect(copy).toContain("back:'رجوع'");
    expect(copy).toContain("created:'تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم سجّل الدخول.'");
    expect(copy).not.toContain("en:{");
    expect(copy).not.toContain("de:{");
    expect(copy).not.toContain("fr:{");
    expect(component).toContain("setMessage('created')");
    expect(component).toMatch(/catch\s*\{\s*if \(activeSubmission\.current === submission\) \{\s*setError\(screen==='signup'\?'signupFailed':'failed'\);\s*\}\s*\}/);
    expect(copy).toContain("signupFailed:'تعذر إنشاء الحساب'");
    expect(copy).toContain("signupRecovery:'راجع البريد الإلكتروني وكلمة المرور أو حاول بعد قليل.");
    expect(component).not.toContain('x instanceof Error?x.message:c.failed');
  });

  it('uses the Arabic product brand and RTL account flow',()=>{
    expect(component).toContain("{ar?'ريثم':'Rhythm'}</strong>");
    expect(component).toContain('<LanguageChoice/>');
    expect(component).not.toContain('>Moment</strong>');
    expect(component).toContain('const c=ar?accountGateCopy:englishAccountGateCopy');
    expect(component).toContain('rotate-180');
    for(const key of ['c.title','c.intro','c.signin','c.create','c.back','c.email','c.password']) expect(component).toContain(key);
  });
  it('offers calm, screen-reader-readable recovery instead of red alarm feedback',()=>{
    expect(copy).toContain("recovery:'راجع بياناتك أو حاول مرة أخرى بعد قليل.");
    expect(component).toContain('id="account-form-feedback" role="status" aria-live="polite"');
    expect(component).toContain("{screen==='signup'?c.signupRecovery:c.recovery}");
    expect(copy).not.toMatch(/(?:\bfailed:'Signup failed'|\bsignupRecovery:'Failed)/);
    expect(component).not.toContain('text-red-700');
    expect(component).toContain('bg-[#FFF8EB]');
    expect(component).toContain('text-[#544A3E]');
  });

  it('labels both fields, announces errors and clears stale feedback when changing screens',()=>{
    expect(component).toContain('aria-label={c.email}');
    expect(component).toContain('aria-label={c.password}');
    expect(component).toContain('aria-describedby={emailError?"account-email-feedback":error?"account-form-feedback":undefined}');
    expect(component).toContain('aria-describedby={passwordError?"account-password-feedback":error?"account-form-feedback":undefined}');
    expect(component).toContain('aria-invalid={emailError?true:undefined}');
    expect(component).toContain('aria-invalid={passwordError?true:undefined}');
    expect(component).toContain('autoComplete="email"');
    expect(component).toContain("autoComplete={screen==='login'?'current-password':'new-password'}");
    expect(component).toMatch(/const showScreen = .* => \{\s*invalidateSubmission\(\);\s*setError\(null\);\s*setMessage\(null\);\s*setEmailError\(null\);\s*setPasswordError\(null\);\s*setScreen\(next\);\s*\}/);
    expect(component).toContain('aria-busy={busy}');
    expect(component).toContain('focus-visible:outline');
  });

  it('resolves all semantic feedback in the current language and synchronizes native validity after a language or screen change',()=>{
    expect(component).toContain('const message=accountFeedbackText(c,messageKey);const error=accountFeedbackText(c,errorKey);const emailError=accountFeedbackText(c,emailErrorKey);const passwordError=accountFeedbackText(c,passwordErrorKey);');
    expect(component).toContain('React.useEffect(()=>{emailInput.current?.setCustomValidity(emailError);passwordInput.current?.setCustomValidity(passwordError)},[emailError,passwordError,screen]);');
    expect(component).toContain("const [messageKey,setMessage]=React.useState<AccountFeedbackKey|null>(null)");
    expect(component).toContain("const [errorKey,setError]=React.useState<AccountFeedbackKey|null>(null)");
    expect(component).toContain("const [emailErrorKey,setEmailError]=React.useState<AccountFeedbackKey|null>(null)");
    expect(component).toContain("const [passwordErrorKey,setPasswordError]=React.useState<AccountFeedbackKey|null>(null)");
    expect(component).toContain('{message&&<p role="status" aria-live="polite"');
    expect(component).toContain('{error}</p>');
    expect(component).toContain("e.currentTarget.setCustomValidity('');setEmailError(null)");
    expect(component).toContain("e.currentTarget.setCustomValidity('');setPasswordError(null)");
  });

});
