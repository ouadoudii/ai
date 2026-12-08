// Same-origin external script: Bilingual startup recovery under strict production CSP.
(function () {
  var statusId = 'rhythm-boot-status';
  var failedMessage = 'تعذر بدء التطبيق. يُرجى تحديث الصفحة والمحاولة مرة أخرى.';
  var timeoutMessage = 'لم يبدأ التطبيق بعد 8 ثوانٍ. يُرجى تحديث الصفحة والمحاولة مرة أخرى.';

  var english = false;
  try {
    // Keep startup recovery in sync with src/utils/uiLanguage.ts when the app bundle cannot load.
    var saved = localStorage.getItem('rhythm_ui_language_v2') ||
      localStorage.getItem('rhythm_language_v1') ||
      localStorage.getItem('cary_app_lang');
    english = Boolean(saved) && saved !== 'ar';
  } catch { /* Arabic default */ }
  if (english) {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.title = 'Rhythm — Food, sleep and your everyday rhythm';
    // Keep the pre-hydration document metadata in the same language as the UI.
    var description = document.querySelector('meta[name="description"]');
    var ogTitle = document.querySelector('meta[property="og:title"]');
    var ogDescription = document.querySelector('meta[property="og:description"]');
    if (description) description.setAttribute('content', 'Rhythm helps you easily log food, sleep, energy and well-being, then reveals patterns when they really repeat.');
    if (ogTitle) ogTitle.setAttribute('content', 'Rhythm');
    if (ogDescription) ogDescription.setAttribute('content', 'Discover what shapes your everyday rhythm without turning your life into a tracking project.');
    var boot = document.getElementById('rhythm-boot');
    var heading = boot && boot.querySelector('h1');
    var loading = document.getElementById(statusId);
    if (heading) heading.textContent = 'Opening Rhythm…';
    if (loading) loading.textContent = 'Loading Rhythm…';
    failedMessage = 'Rhythm could not start. Reload the page and try again.';
    timeoutMessage = 'Rhythm is taking longer to open. Reload the page and try again.';
  }

  function showRecovery(message) {
    var status = document.getElementById(statusId);
    if (status) status.textContent = message;
  }

  window.addEventListener('error', function () {
    showRecovery(failedMessage);
  });
  window.addEventListener('unhandledrejection', function () {
    showRecovery(failedMessage);
  });
  window.setTimeout(function () {
    var status = document.getElementById(statusId);
    if (status && status.textContent !== failedMessage) {
      showRecovery(timeoutMessage);
    }
  }, 8000);
})();
