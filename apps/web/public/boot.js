(function () {
  var p = {};
  try {
    p = JSON.parse(localStorage.getItem('wanger.prefs') || '{}');
  } catch {
    /* storage may be blocked */
  }
  var root = document.documentElement;
  var fa = p.locale ? p.locale === 'fa' : /^fa/i.test(navigator.language || '');
  root.lang = fa ? 'fa' : 'en';
  root.dir = fa ? 'rtl' : 'ltr';
  var dark = p.theme === 'dark' || (p.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  if (p.reducedMotion) root.dataset.motion = 'reduced';
})();
