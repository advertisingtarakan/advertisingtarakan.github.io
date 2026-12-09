/* STARPRINT — pengatur tema terang/gelap.
   Dimuat di <head> (tanpa defer) supaya tidak ada kedipan warna saat halaman dibuka.
   Mode tersimpan: "auto" (ikut sistem), "light", atau "dark".
   Tema awal per halaman bisa diatur lewat atribut <html data-theme-default="dark">
   (dipakai di beranda). Tanpa atribut itu, awalnya "auto".
   Tombol [data-theme-toggle] berganti gelap ↔ terang. */
(function () {
  var KEY = 'starprint.theme';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var DEFAULT = root.getAttribute('data-theme-default') || 'auto';
  var COLORS = { dark: '#0f0f10', light: '#f3f3f1' };

  function stored() {
    try { return localStorage.getItem(KEY) || DEFAULT; } catch (e) { return DEFAULT; }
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
    if (meta) meta.setAttribute('content', COLORS[theme]);
    var label = mode === 'auto' ? 'Tema: otomatis' : (mode === 'dark' ? 'Tema: gelap' : 'Tema: terang');
    var btns = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-label', label + ' (klik untuk ganti)');
      btns[i].setAttribute('title', label);
      btns[i].setAttribute('data-mode', mode);
    }
  }
  function next(mode) {
    // gelap ↔ terang (dari "auto" pindah ke kebalikan tampilan sekarang)
    return resolve(mode) === 'dark' ? 'light' : 'dark';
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
    root.classList.add('theme-switching');
    apply(mode);
    setTimeout(function () { root.classList.remove('theme-switching'); }, 450);
  });

  document.addEventListener('DOMContentLoaded', function () { apply(stored()); });
})();
