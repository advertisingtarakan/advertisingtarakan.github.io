/* STARPRINT — pengatur tema terang/gelap.
   Dimuat di <head> (tanpa defer) supaya tidak ada kedipan warna saat halaman dibuka.
   Mode: "auto" (ikut sistem HP/laptop), "light", atau "dark". */
(function () {
  var KEY = 'starprint.theme';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function stored() {
    try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; }
  }
  function resolve(mode) {
    if (mode === 'light' || mode === 'dark') return mode;
    return media && media.matches ? 'dark' : 'light';
  }
  function apply(mode) {
    var theme = resolve(mode);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-theme-mode', mode);
    root.style.colorScheme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1824' : '#f6f8fb');
    var label = mode === 'auto' ? 'Tema: otomatis' : (mode === 'dark' ? 'Tema: gelap' : 'Tema: terang');
    var btns = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-label', label + ' (klik untuk ganti)');
      btns[i].setAttribute('title', label);
      btns[i].setAttribute('data-mode', mode);
    }
  }
  function next(mode) {
    // urutan: otomatis → terang → gelap → otomatis
    return mode === 'auto' ? 'light' : (mode === 'light' ? 'dark' : 'auto');
  }

  apply(stored());

  if (media) {
    var onChange = function () { if (stored() === 'auto') apply('auto'); };
    if (media.addEventListener) media.addEventListener('change', onChange);
    else if (media.addListener) media.addListener(onChange);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    var mode = next(stored());
    try { localStorage.setItem(KEY, mode); } catch (err) {}
    apply(mode);
  });

  document.addEventListener('DOMContentLoaded', function () { apply(stored()); });
})();
