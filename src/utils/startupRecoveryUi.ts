import { JournalStartupFailure } from '../auth/journalScope';
import type { UiLanguage } from './uiLanguage';

// Copy is selected by a finite, non-sensitive failure class only. This helper
// neither reads nor writes journal storage and never displays an error detail.
export function startupRecoveryCopy(language: UiLanguage, error: unknown) {
  const reason = error instanceof JournalStartupFailure ? error.reason : null;
  if (language === 'en') {
    return {
      title: 'Journal could not open safely',
      message: reason === 'lock-unavailable'
        ? 'The browser could not acquire the protection needed to access this journal. Try reloading, or use a browser that supports secure journal access. A different browser may not contain this local journal.'
        : reason === 'blocked'
          ? 'This journal is marked as blocked to prevent access to unverified data. Reloading alone does not unlock a blocked journal.'
          : 'Journal storage is unavailable or could not be verified. Reload the page to try again.',
      preservation: 'This recovery screen does not delete journal data. Do not clear browser data or uninstall the app; locally stored entries could be lost.',
      reload: 'Reload page',
    };
  }
  return {
    title: 'تعذّر فتح السجل بأمان',
    message: reason === 'lock-unavailable'
      ? 'تعذّر على المتصفح تفعيل الحماية اللازمة للوصول إلى السجل. جرّب إعادة تحميل الصفحة أو استخدام متصفح يدعم الوصول الآمن إلى السجل. قد لا يحتوي متصفح آخر على هذا السجل المحلي.'
      : reason === 'blocked'
        ? 'السجل محظور لمنع الوصول إلى بيانات لم يتم التحقق منها. إعادة تحميل الصفحة وحدها لا تزيل هذا الحظر.'
        : 'تخزين السجل غير متاح أو تعذّر التحقق منه. أعد تحميل الصفحة للمحاولة من جديد.',
    preservation: 'شاشة الاسترداد هذه لا تحذف بيانات السجل. لا تمسح بيانات المتصفح ولا تزل التطبيق، فقد تفقد البيانات المحفوظة محليًا.',
    reload: 'إعادة تحميل الصفحة',
  };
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
  alert.append(heading, message, preservation);
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.style.cssText = 'margin-top:24px;min-height:44px;padding:10px 20px;width:100%;background:#40594b;color:#fff;border:1px solid #40594b;border-radius:12px;font:inherit;font-weight:700;cursor:pointer';
  reload.textContent = copy.reload;
  reload.addEventListener('click', () => window.location.reload());
  card.append(alert, reload);
  main.append(card);
  host.append(main);
}
