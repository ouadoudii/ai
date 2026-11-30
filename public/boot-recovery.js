// Same-origin external script: Bilingual startup recovery under strict production CSP.
(function () {
  var statusId = 'rhythm-boot-status';
  var failedMessage = 'تعذر بدء التطبيق. يُرجى تحديث الصفحة والمحاولة مرة أخرى.';
  var timeoutMessage = 'لم يبدأ التطبيق بعد 8 ثوانٍ. يُرجى تحديث الصفحة والمحاولة مرة أخرى.';

  var english = false;
  try { english = localStorage.getItem('rhythm_ui_language_v2') === 'en'; } catch { /* Arabic default */ }
  if (english) {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.title = 'Rhythm — Food, sleep and your everyday rhythm';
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
