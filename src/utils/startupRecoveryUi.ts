import { JournalStartupFailure, type JournalStartupFailureReason } from '../auth/journalScope';
import type { UiLanguage } from './uiLanguage';

// Only fixed codes and fixed copy are eligible for display. The build stamp
// is public metadata; malformed or local values never reach the screen.
const messages: Record<UiLanguage, Record<JournalStartupFailureReason | 'unknown', string>> = {
  en: {
    'lock-unavailable': 'The browser could not acquire the protection needed to access this journal. Try reloading, or use a browser that supports secure journal access. A different browser may not contain this local journal.',
    blocked: 'This journal is marked as blocked to prevent access to unverified data. Reloading alone does not unlock a blocked journal.',
    'scope-invalid': 'The saved journal access record is invalid. The app cannot safely establish access to this journal.',
    'storage-unreadable': 'The browser did not allow the app to read required local storage. Reload the page to try again.',
    'identity-conflict': 'The saved access mode and journal access record could not be reconciled safely.',
    'credential-unverified': 'The saved sign-in information could not be verified safely.',
    'owner-mismatch': 'The saved sign-in information does not match the established journal owner.',
    'journal-invalid': 'The stored journal entries could not be validated. The app has stopped rather than risk changing them.',
    'legacy-migration-unverified': 'The app could not verify the upgrade of older journal storage.',
    'legacy-source-invalid': 'Older journal data has a format the app cannot safely validate.',
    'legacy-target-invalid': 'Existing journal data cannot safely be validated for the upgrade.',
    'legacy-id-conflict': 'The upgrade found conflicting versions of the same journal entry.',
    'legacy-copy-unverified': 'The app could not verify the copy of older journal data.',
    'legacy-copy-recovery-unverified': 'The protected local copy recovery could not finish safely. Reload the page to retry. Do not clear browser data.',
    'legacy-removal-unverified': 'The app could not verify completion of the older journal transfer.',
    'legacy-finalization-unverified': 'The app could not verify final completion of the journal upgrade.',
    'quarantine-unverified': 'The app could not verify safe separation of previously unassigned journal data.',
    'scope-publication-unverified': 'The app could not verify that its journal access record was saved.',
    'storage-changed': 'The journal access information changed during verification. Reload the page to try again.',
    'activation-receipt-unverified': 'The browser could not verify the journal upgrade receipt. Journal access remains closed until it can be verified.',
    'activation-proof-unverified': 'The journal upgrade no longer matches its saved access proof. The app has stopped rather than risk changing the journal.',
    unknown: 'Journal storage is unavailable or could not be verified. Reload the page to try again.',
  },
  ar: {
    'lock-unavailable': 'تعذّر على المتصفح تفعيل الحماية اللازمة للوصول إلى السجل. جرّب إعادة تحميل الصفحة أو استخدام متصفح يدعم الوصول الآمن إلى السجل. قد لا يحتوي متصفح آخر على هذا السجل المحلي.',
    blocked: 'السجل محظور لمنع الوصول إلى بيانات لم يتم التحقق منها. إعادة تحميل الصفحة وحدها لا تزيل هذا الحظر.',
    'scope-invalid': 'سجل صلاحية الوصول المحفوظ غير صالح. لا يمكن للتطبيق تحديد صلاحية الوصول إلى السجل بأمان.',
    'storage-unreadable': 'لم يسمح المتصفح للتطبيق بقراءة التخزين المحلي المطلوب. أعد تحميل الصفحة للمحاولة من جديد.',
    'identity-conflict': 'تعذّر التوفيق بأمان بين وضع الوصول المحفوظ وسجل صلاحية الوصول.',
    'credential-unverified': 'تعذّر التحقق بأمان من معلومات تسجيل الدخول المحفوظة.',
    'owner-mismatch': 'معلومات تسجيل الدخول المحفوظة لا تتطابق مع مالك السجل المحدد سابقًا.',
    'journal-invalid': 'تعذّر التحقق من صحة بيانات السجل المحفوظة. توقف التطبيق تجنبًا لمخاطر تغييرها.',
    'legacy-migration-unverified': 'تعذّر على التطبيق التحقق من ترقية تخزين السجل القديم.',
    'legacy-source-invalid': 'بيانات السجل القديمة بصيغة لا يستطيع التطبيق التحقق منها بأمان.',
    'legacy-target-invalid': 'تعذّر التحقق بأمان من بيانات السجل الحالية قبل الترقية.',
    'legacy-id-conflict': 'وجدت الترقية نسخًا متعارضة من إدخال السجل نفسه.',
    'legacy-copy-unverified': 'تعذّر على التطبيق التحقق من نسخ بيانات السجل القديمة.',
    'legacy-copy-recovery-unverified': 'تعذّر إكمال استرداد النسخة المحلية المحمية بأمان. أعد تحميل الصفحة للمحاولة مجدداً. لا تمسح بيانات المتصفح.',
    'legacy-removal-unverified': 'تعذّر على التطبيق التحقق من اكتمال نقل بيانات السجل القديمة.',
    'legacy-finalization-unverified': 'تعذّر على التطبيق التحقق من اكتمال ترقية السجل نهائيًا.',
    'quarantine-unverified': 'تعذّر على التطبيق التحقق من الفصل الآمن لبيانات السجل التي لم يُحدد مالكها سابقًا.',
    'scope-publication-unverified': 'تعذّر على التطبيق التحقق من حفظ سجل صلاحية الوصول.',
    'storage-changed': 'تغيّرت معلومات الوصول إلى السجل أثناء التحقق. أعد تحميل الصفحة للمحاولة من جديد.',
    'activation-receipt-unverified': 'تعذّر على المتصفح التحقق من إيصال ترقية السجل. سيظل الوصول إلى السجل مغلقًا حتى يتم التحقق منه.',
    'activation-proof-unverified': 'لم تعد ترقية السجل متطابقة مع إثبات الوصول المحفوظ. توقف التطبيق تجنبًا لمخاطر تغيير السجل.',
    unknown: 'تخزين السجل غير متاح أو تعذّر التحقق منه. أعد تحميل الصفحة للمحاولة من جديد.',
  },
};
export function startupRecoveryCopy(language: UiLanguage, error: unknown) {
  const candidate = error instanceof JournalStartupFailure ? error.reason : null;
  const reason = typeof candidate === 'string' && Object.hasOwn(messages.en, candidate) ? candidate : 'unknown';
  const details = {
    reason,
    message: messages[language][reason],
    reasonLabel: language === 'en' ? 'Reason code' : 'رمز السبب',
    buildLabel: language === 'en' ? 'Build' : 'الإصدار',
    unavailable: language === 'en' ? 'unavailable' : 'غير متاح',
  };
  if (language === 'en') {
    return {
      ...details,
      title: 'Journal could not open safely',
      preservation: 'This recovery screen does not delete journal data. Do not clear browser data or uninstall the app; locally stored entries could be lost.',
      reload: 'Reload page',
    };
  }
  return {
    ...details,
    title: 'تعذّر فتح السجل بأمان',
    preservation: 'شاشة الاسترداد هذه لا تحذف بيانات السجل. لا تمسح بيانات المتصفح ولا تزل التطبيق، فقد تفقد البيانات المحفوظة محليًا.',
    reload: 'إعادة تحميل الصفحة',
  };
}
export function verifiedStartupBuild(value: unknown): string | null {
  return typeof value === 'string' && value.length === 40 && /^[a-f0-9]{40}$/.test(value) ? value : null;
}

/** A standalone, pre-React terminal screen. No providers, account/cloud
 * calls, data reset, or unverified unlock. Reload uses normal navigation. */
export function renderStartupRecovery(host: HTMLElement, language: UiLanguage, error: unknown) {
  const copy = startupRecoveryCopy(language, error);
  const direction = language === 'en' ? 'ltr' : 'rtl';
  document.documentElement.lang = language;
  document.documentElement.dir = direction;
  document.title = copy.title;
  const main = document.createElement('main');
  main.id = 'rhythm-startup-recovery';
  main.lang = language;
  main.dir = direction;
  main.style.cssText = 'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f7f2ea;font-family:system-ui,-apple-system,sans-serif;color:#292524;box-sizing:border-box';
  const card = document.createElement('section');
  card.style.cssText = 'max-width:560px;width:100%;background:white;border:1px solid #e7e5e4;border-radius:24px;padding:24px;box-sizing:border-box;box-shadow:0 14px 40px rgba(57,45,35,.08);overflow-wrap:anywhere';
  const alert = document.createElement('div');
  alert.setAttribute('role', 'alert');
  const heading = document.createElement('h1');
  heading.style.cssText = 'font-size:22px;line-height:1.4;margin:0 0 12px;font-weight:700';
  heading.textContent = copy.title;
  const message = document.createElement('p');
  message.style.cssText = 'margin:0 0 12px;line-height:1.7';
  message.textContent = copy.message;
  const preservation = document.createElement('p');
  preservation.style.cssText = 'margin:0;line-height:1.7;color:#57534e';
  preservation.textContent = copy.preservation;
  const diagnostics = document.createElement('p');
  diagnostics.style.cssText = 'margin:12px 0 0;font-size:13px;line-height:1.6;color:#57534e;overflow-wrap:anywhere';
  const code = document.createElement('bdi');
  code.id = 'rhythm-startup-reason';
  code.dir = 'ltr';
  code.textContent = copy.reason;
  const build = document.createElement('bdi');
  build.id = 'rhythm-startup-build';
  const sha = verifiedStartupBuild(document.querySelector('meta[name="rhythm-build-sha"]')?.getAttribute('content'));
  if (sha) build.dir = 'ltr';
  build.textContent = sha ?? copy.unavailable;
  diagnostics.append(copy.reasonLabel + ': ', code, document.createElement('br'), copy.buildLabel + ': ', build);
  alert.append(heading, message, preservation, diagnostics);
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.style.cssText = 'margin-top:24px;min-height:44px;padding:10px 20px;width:100%;background:#40594b;color:#fff;border:1px solid #40594b;border-radius:12px;font:inherit;font-weight:700;cursor:pointer';
  reload.textContent = copy.reload;
  reload.addEventListener('click', () => window.location.reload());
  card.append(alert, reload);
  main.append(card);
  host.append(main);
}
