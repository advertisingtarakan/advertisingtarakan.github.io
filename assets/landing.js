/* =========================================================
   STARPRINT — Landing page (index.html)
   1) Mesin animasi scroll (teks & elemen masuk / keluar)
   2) Efek interaktif (hero, marquee, spotlight, magnetic, dll)
   3) Galeri, modal foto, form WhatsApp
   Tanpa library eksternal — aman untuk GitHub Pages.
   ========================================================= */
(() => {
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const root = document.documentElement;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
const WA_NUMBER = "6281240428118";

/* =========================================================
   1. PECAH TEKS JADI KATA  (untuk animasi per kata)
   ========================================================= */
function splitWords(el){
  let i = 0;
  const walk = node => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 3) {
        const parts = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        parts.forEach(p => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(" ")); return; }
          const w = document.createElement("span"); w.className = "w";
          const wi = document.createElement("span"); wi.className = "wi";
          wi.style.setProperty("--i", i++); wi.textContent = p;
          w.appendChild(wi); frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== "BR") {
        walk(child);
      }
    });
  };
  walk(el);
  el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
}
$$("[data-split]").forEach(splitWords);

/* Pernyataan besar: setiap kata menyala saat di-scroll */
const stWords = [];
$$("[data-scrub-text]").forEach(el => {
  const walk = (node, cls) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(p => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(" ")); return; }
          const s = document.createElement("span");
          s.className = "sw" + (cls ? " " + cls : "");
          s.textContent = p; frag.appendChild(s); stWords.push(s);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) {
        walk(child, child.className);
        child.replaceWith(...child.childNodes);
      }
    });
  };
  walk(el, "");
});

/* =========================================================
   2. OBSERVER: MASUK & KELUAR SAAT SCROLL
   ========================================================= */
let revealIO = null;
function observeReveal(els){
  if (REDUCED || !revealIO) { els.forEach(el => el.classList.add("is-in")); return; }
  els.forEach(el => revealIO.observe(el));
}
if (!REDUCED && "IntersectionObserver" in window) {
  revealIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      const el = e.target;
      if (e.isIntersecting) {
        el.classList.add("is-in");
        el.classList.remove("is-above");
        el.dispatchEvent(new CustomEvent("sp:in"));
      } else {
        const topEdge = e.rootBounds ? e.rootBounds.top : 0;
        const above = e.boundingClientRect.bottom <= topEdge + 1;
        el.classList.remove("is-in");
        el.classList.toggle("is-above", above);
      }
    });
  }, { rootMargin: "-12% 0px -10% 0px", threshold: 0 });
}
observeReveal($$("[data-split],[data-reveal],.stat"));

/* =========================================================
   3. HERO
   ========================================================= */
const hero = $(".hero");
requestAnimationFrame(() => setTimeout(() => hero && hero.classList.add("ready"), 80));

/* kata yang berganti */
$$(".rotator").forEach(r => {
  const items = $$("span", r);
  if (items.length < 2) return;
  let k = 0;
  items[0].classList.add("on");
  if (REDUCED) return;
  setInterval(() => {
    const cur = items[k];
    k = (k + 1) % items.length;
    const nxt = items[k];
    cur.classList.remove("on"); cur.classList.add("off");
    nxt.classList.remove("off"); nxt.classList.add("on");
    setTimeout(() => cur.classList.remove("off"), 650);
  }, 2200);
});

/* tumpukan foto berganti otomatis */
const stack = $(".stack");
if (stack) {
  let cards = $$(".card-photo", stack);
  const place = () => cards.forEach((c, i) => c.dataset.pos = i < 3 ? String(i) : "hide");
  place();
  let paused = false;
  stack.addEventListener("pointerenter", () => paused = true);
  stack.addEventListener("pointerleave", () => paused = false);
  const cycle = () => {
    if (paused || document.hidden || cards.length < 2) return;
    const front = cards[0];
    front.dataset.pos = "out";
    setTimeout(() => { cards = [...cards.slice(1), front]; place(); }, 650);
  };
  if (!REDUCED) setInterval(cycle, 3800);
  cards.forEach(c => c.addEventListener("click", () => $("#galeri").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" })));
  cards.forEach(c => { const img = $("img", c); img && img.addEventListener("error", () => c.classList.add("broken")); });
}

/* kursor menggerakkan cahaya & kemiringan foto */
if (hero && FINE && !REDUCED) {
  const bg = $(".hero-bg"), vis = $(".hero-visual");
  hero.addEventListener("pointermove", e => {
    const r = hero.getBoundingClientRect();
    bg.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100) + "%");
    bg.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100) + "%");
    if (vis && stack) {
      const v = vis.getBoundingClientRect();
      const dx = (e.clientX - (v.left + v.width / 2)) / v.width;
      const dy = (e.clientY - (v.top + v.height / 2)) / v.height;
      stack.style.setProperty("--rx", clamp(dx * 14, -10, 10) + "deg");
      stack.style.setProperty("--ry", clamp(-dy * 12, -8, 8) + "deg");
    }
  });
  hero.addEventListener("pointerleave", () => { stack && stack.style.setProperty("--rx", "0deg"); stack && stack.style.setProperty("--ry", "0deg"); });
}

/* =========================================================
   4. MARQUEE — kecepatan & arah ikut scroll
   ========================================================= */
const marquees = $$(".marquee").map(m => {
  const track = $(".track", m);
  const unit = track.innerHTML;
  let guard = 0;
  while (track.scrollWidth < innerWidth * 2.2 && guard++ < 12) track.insertAdjacentHTML("beforeend", unit);
  const copy = track.cloneNode(true);
  copy.setAttribute("aria-hidden", "true");
  m.appendChild(copy);
  return { el: m, tracks: [track, copy], x: 0, w: track.scrollWidth, dir: Number(m.dataset.dir || -1), visible: true };
});
let scrollVel = 0, scrollDir = 1;
if ("IntersectionObserver" in window) {
  const mio = new IntersectionObserver(es => es.forEach(e => { const m = marquees.find(q => q.el === e.target); if (m) m.visible = e.isIntersecting; }));
  marquees.forEach(m => mio.observe(m.el));
}
addEventListener("resize", () => marquees.forEach(m => m.w = m.tracks[0].scrollWidth));
let lastT = performance.now();
function marqueeLoop(t){
  const dt = Math.min(64, t - lastT); lastT = t;
  scrollVel *= 0.92;
  marquees.forEach(m => {
    if (!m.visible || !m.w) return;
    const speed = (0.055 + Math.min(Math.abs(scrollVel) * 0.012, 0.9)) * dt;
    m.x += speed * m.dir * scrollDir;
    if (m.x <= -m.w) m.x += m.w;
    if (m.x > 0) m.x -= m.w;
    const tf = `translate3d(${m.x}px,0,0)`;
    m.tracks[0].style.transform = tf; m.tracks[1].style.transform = tf;
  });
  requestAnimationFrame(marqueeLoop);
}
if (marquees.length && !REDUCED) requestAnimationFrame(marqueeLoop);

/* =========================================================
   5. LOOP SCROLL: progres, navbar, hero keluar, pernyataan,
      garis proses, wordmark footer
   ========================================================= */
const nav = $("#nav"), progress = $(".progress"), waFloat = $("#waFloat");
const statement = $(".statement"), process = $(".process"), steps = $$(".step"), trackLine = $(".track-line");
const wordmark = $(".wordmark");
let lastY = scrollY, ticking = false;

function onScroll(){
  ticking = false;
  const y = scrollY, vh = innerHeight;
  const max = Math.max(1, document.documentElement.scrollHeight - vh);
  progress && progress.style.setProperty("--p", (y / max).toFixed(4));

  const dy = y - lastY;
  if (Math.abs(dy) > 0) { scrollVel = dy; scrollDir = dy >= 0 ? 1 : -1; }
  nav.classList.toggle("scrolled", y > 20);
  if (!document.body.classList.contains("drawer-open")) {
    if (dy > 6 && y > 420) nav.classList.add("hide");
    else if (dy < -6 || y < 420) nav.classList.remove("hide");
  }
  lastY = y;

  if (hero) {
    // mulai memudar saat bagian bawah hero sudah terlihat (aman untuk HP yang hero-nya tinggi)
    const start = Math.max(0, hero.offsetHeight - vh);
    const hs = clamp((y - start) / (vh * 0.85), 0, 1);
    hero.style.setProperty("--hs", REDUCED ? 0 : hs.toFixed(4));
    waFloat && waFloat.classList.toggle("show", hero.getBoundingClientRect().bottom < 120);
  }

  if (statement && stWords.length && !REDUCED) {
    const r = statement.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
    const lit = Math.round(clamp(p * 1.18 - 0.04, 0, 1) * stWords.length);
    stWords.forEach((w, i) => w.classList.toggle("lit", i < lit));
    statement.style.setProperty("--sp2", p.toFixed(4));
  }

  if (process) {
    const r = process.getBoundingClientRect();
    const pp = clamp((vh * 0.62 - r.top) / Math.max(1, r.height * 0.7), 0, 1);
    process.style.setProperty("--pp", pp.toFixed(4));
    const lineVisible = trackLine && trackLine.offsetParent !== null;
    const lw = lineVisible ? trackLine.offsetWidth : 0;
    steps.forEach(s => {
      let on;
      if (lineVisible) {
        const dot = $(".dot", s);
        on = pp * lw >= dot.offsetLeft + s.offsetLeft + dot.offsetWidth * 0.3;
      } else {
        on = s.getBoundingClientRect().top < vh * 0.68;
      }
      s.classList.toggle("active", on);
    });
  }

  if (wordmark) {
    // terisi penuh (100%) tepat saat halaman sampai paling bawah
    const r = wordmark.getBoundingClientRect();
    const left = max - y;                       // sisa jarak scroll
    const span = Math.max(1, Math.min(vh * 0.7, r.height + vh * 0.3));
    const p = r.top > vh ? 0 : clamp(1 - left / span, 0, 1);
    wordmark.style.setProperty("--wm", (p * 100).toFixed(1) + "%");
  }
}
/* wordmark footer: ukuran huruf menyesuaikan lebar kontainer */
function fitWordmark(){
  if (!wordmark) return;
  wordmark.style.fontSize = "100px";
  const range = document.createRange(); range.selectNodeContents(wordmark);
  const w = range.getBoundingClientRect().width, target = wordmark.clientWidth;
  if (w && target) wordmark.style.fontSize = Math.min(260, 100 * target / w * 0.98) + "px";
}
fitWordmark();
document.fonts && document.fonts.ready.then(fitWordmark);
addEventListener("resize", fitWordmark);

addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener("resize", onScroll);
onScroll();

/* =========================================================
   6. NAVBAR: indikator meluncur + menu aktif + drawer
   ========================================================= */
const navLinks = $$(".nav-links a"), pill = $(".nav-pill"), linksWrap = $(".nav-links");
let activeLink = null;
function movePill(a){
  if (!pill || !a) { pill && (pill.style.opacity = 0); return; }
  pill.style.width = a.offsetWidth + "px";
  pill.style.transform = `translateX(${a.offsetLeft}px)`;
  pill.style.opacity = 1;
}
navLinks.forEach(a => a.addEventListener("pointerenter", () => movePill(a)));
linksWrap && linksWrap.addEventListener("pointerleave", () => movePill(activeLink));
if ("IntersectionObserver" in window) {
  const secObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      activeLink = navLinks.find(a => a.getAttribute("href") === "#" + e.target.id) || null;
      navLinks.forEach(a => a.classList.toggle("active", a === activeLink));
      movePill(activeLink);
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  navLinks.forEach(a => { const s = $(a.getAttribute("href")); if (s) secObs.observe(s); });
  const top = $("#top"); if (top) secObs.observe(top);
}

const drawer = $("#drawer"), btnMenu = $("#btnMenu");
function openDrawer(){
  document.body.classList.add("drawer-open");
  drawer.setAttribute("aria-hidden", "false");
  btnMenu.setAttribute("aria-expanded", "true");
  nav.classList.remove("hide");
  $("#btnClose").focus();
}
function closeDrawer(){
  if (!document.body.classList.contains("drawer-open")) return;
  document.body.classList.remove("drawer-open");
  drawer.setAttribute("aria-hidden", "true");
  btnMenu.setAttribute("aria-expanded", "false");
}
btnMenu.addEventListener("click", openDrawer);
$("#btnClose").addEventListener("click", () => { closeDrawer(); btnMenu.focus(); });
$("#scrim").addEventListener("click", closeDrawer);
$$("#drawer a").forEach(a => a.addEventListener("click", closeDrawer));
addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
matchMedia("(min-width:1081px)").addEventListener?.("change", e => { if (e.matches) closeDrawer(); });

/* scroll halus untuk tautan #anchor */
document.addEventListener("click", e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute("href");
  const t = id.length > 1 ? $(id) : null;
  if (!t) return;
  e.preventDefault();
  t.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
  history.replaceState(null, "", id);
});

/* =========================================================
   7. EFEK KECIL: spotlight kartu, tombol magnet, angka berjalan
   ========================================================= */
if (FINE) {
  document.addEventListener("pointermove", e => {
    const s = e.target.closest && e.target.closest(".service");
    if (!s) return;
    const r = s.getBoundingClientRect();
    s.style.setProperty("--x", (e.clientX - r.left) + "px");
    s.style.setProperty("--y", (e.clientY - r.top) + "px");
  }, { passive: true });

  if (!REDUCED) $$("[data-magnetic]").forEach(m => {
    m.addEventListener("pointermove", e => {
      const r = m.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      m.style.transform = `translate(${dx * 0.22}px,${dy * 0.32}px)`;
    });
    m.addEventListener("pointerleave", () => m.style.transform = "");
  });
}

function runCount(el){
  if (!el.dataset.count || el.dataset.seen !== "1" || el.dataset.done) return;
  el.dataset.done = "1";
  const to = Number(el.dataset.count), suffix = el.dataset.suffix || "";
  if (REDUCED || !to) { el.innerHTML = to.toLocaleString("id-ID") + suffix; return; }
  const t0 = performance.now(), dur = 1600;
  const step = t => {
    const k = clamp((t - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 4);
    el.innerHTML = Math.round(to * e).toLocaleString("id-ID") + suffix;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
$$("[data-count-el]").forEach(el => {
  const host = el.closest(".stat") || el;
  const mark = () => { el.dataset.seen = "1"; runCount(el); };
  if (host.classList.contains("is-in")) mark();
  host.addEventListener("sp:in", mark, { once: true });
});

/* FAQ: cukup satu yang terbuka */
$$(".faq details").forEach(d => d.addEventListener("toggle", () => {
  if (d.open) $$(".faq details").forEach(o => { if (o !== d) o.open = false; });
}));

/* =========================================================
   8. GALERI (data dari gallery-manifest.json)
   ========================================================= */
const CAT_LABEL = {
  "neonbox":"Neonbox","huruf-timbul":"Huruf Timbul","plang":"Plang","neonflex":"Neonflex",
  "sticker-reflektif":"Sticker Reflektif","cnc-cutting":"CNC Cutting","cnc-cutting-MDF":"CNC Cutting MDF",
  "cutting-sticker":"Cutting Sticker","cutting-akrilik":"Cutting Akrilik","backdrop":"Backdrop",
  "billboard":"Billboard","papan-standing":"Papan Standing","display":"Display","letter-sign":"Letter Sign",
  "kaca-film":"Kaca Film","jasa-pasang-sticker":"Pasang Sticker","lainnya":"Lainnya"
};
const catLabel = c => CAT_LABEL[c] || String(c || "-").replace(/[-_]+/g, " ").replace(/\b\w/g, m => m.toUpperCase());
const BULAN = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const fmtDate = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : (d || ""); };
const escapeHtml = s => String(s).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
const mediaUrl = f => /^https?:\/\//.test(f || "") ? f : "/" + String(f || "").replace(/^\/+/, "");

const DISPLAY_LIMIT = 8;
const grid = $("#grid"), chipsEl = $("#chips"), searchEl = $("#search"), countEl = $("#count"), moreBtn = $("#btnMoreItems");
let DATA = [], activeCat = "all", currentGalleryItems = [];

async function fetchJSON(url){
  const r = await fetch(url + "?v=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error("Gagal memuat " + url + " (HTTP " + r.status + ")");
  return r.json();
}
const stamp = f => Number(((f || "").match(/__(\d+)\.[a-z0-9]+$/i) || [])[1] || 0);
function byNewest(a, b){
  const da = (a.date || "").trim(), db = (b.date || "").trim();
  if (da && db && da !== db) return db.localeCompare(da);
  const t = (b.stamp || stamp(b.file)) - (a.stamp || stamp(a.file));
  return t || String(b.file || "").localeCompare(String(a.file || ""));
}

function buildChips(categories){
  const counts = {};
  DATA.forEach(i => { counts[i.category] = (counts[i.category] || 0) + 1; });
  const used = categories.filter(c => counts[c]);
  Object.keys(counts).forEach(c => { if (!used.includes(c)) used.push(c); });
  const chip = (val, label, n) => `<button type="button" class="chip" data-cat="${escapeHtml(val)}" aria-pressed="${val === activeCat}">${escapeHtml(label)} <small>${n}</small></button>`;
  chipsEl.innerHTML = chip("all", "Semua", DATA.length) + used.map(c => chip(c, catLabel(c), counts[c])).join("");
}
chipsEl.addEventListener("click", e => {
  const b = e.target.closest(".chip");
  if (!b) return;
  activeCat = b.dataset.cat;
  $$(".chip", chipsEl).forEach(c => c.setAttribute("aria-pressed", String(c === b)));
  render();
});

function render(){
  const q = searchEl.value.trim().toLowerCase();
  const filtered = DATA.filter(i =>
    (activeCat === "all" || i.category === activeCat) &&
    (!q || String(i.title || "").toLowerCase().includes(q) || catLabel(i.category).toLowerCase().includes(q) ||
      (i.photos || []).some(p => String(p.label || "").toLowerCase().includes(q)))
  ).sort(byNewest);
  const shown = filtered.slice(0, DISPLAY_LIMIT);
  currentGalleryItems = shown;
  countEl.textContent = filtered.length
    ? `Menampilkan ${shown.length} dari ${filtered.length} proyek${activeCat !== "all" ? " · " + catLabel(activeCat) : ""}`
    : "Tidak ada foto yang cocok.";

  grid.classList.remove("animate"); void grid.offsetWidth; grid.classList.add("animate");
  if (!shown.length) {
    grid.innerHTML = `<div class="empty"><b>Belum ketemu 🙂</b>Coba kata kunci lain atau pilih kategori “Semua”.</div>`;
  } else {
    grid.innerHTML = shown.map((i, idx) => `
      <button type="button" class="gcard${i.count > 1 ? " is-album" : ""}" data-idx="${idx}" style="--i:${idx}" aria-label="Lihat ${i.count > 1 ? i.count + " foto" : "foto"} ${escapeHtml(i.title || "dokumentasi")}">
        <div class="gthumb">${SPAlbums.badge(i)}<img loading="lazy" decoding="async" src="${escapeHtml(mediaUrl(i.file))}" alt="${escapeHtml(i.title || "Dokumentasi")}"></div>
        <div class="gmeta">
          <span class="tag">${escapeHtml(catLabel(i.category))}</span>
          <h3>${escapeHtml(i.title || "Tanpa judul")}</h3>
          <time datetime="${escapeHtml(i.date || "")}">${escapeHtml(fmtDate(i.date))}</time>
        </div>
      </button>`).join("");
    $$(".gthumb img", grid).forEach(img => {
      const done = () => img.classList.add("loaded");
      if (img.complete && img.naturalWidth) done();
      img.addEventListener("load", done);
      img.addEventListener("error", () => img.parentElement.classList.add("broken"));
    });
  }
  const params = new URLSearchParams();
  if (q) params.set("q", searchEl.value.trim());
  moreBtn.href = "/gallery.html" + (params.toString() ? "?" + params : "") + (activeCat !== "all" ? "#" + encodeURIComponent(activeCat) : "");
}
grid.addEventListener("click", e => {
  const card = e.target.closest(".gcard[data-idx]");
  if (card) openModal(Number(card.dataset.idx));
});
let searchTimer;
searchEl.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(render, 160); });

function fillStats(){
  const setCount = (id, n) => { const el = document.getElementById(id); if (!el) return; el.dataset.count = n; runCount(el); };
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const dates = DATA.map(x => x.date).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
  const latest = dates.length ? dates[dates.length - 1] : "";
  const photoTotal = DATA.reduce((n, x) => n + (x.count || 1), 0);
  setCount("stMedia", photoTotal);
  setCount("stCats", new Set(DATA.map(x => x.category).filter(Boolean)).size);
  set("fcCount", photoTotal.toLocaleString("id-ID"));
  set("stLatest", latest ? fmtDate(latest) : "—");

  const counts = {}, newest = {};
  DATA.slice().sort(byNewest).forEach(i => {
    counts[i.category] = (counts[i.category] || 0) + (i.count || 1);
    if (!newest[i.category]) newest[i.category] = i;
  });
  $$("#services .service[data-cat]").forEach(s => {
    const cats = (s.dataset.cat || "").split(",").filter(Boolean);
    if (!cats.length) return;
    const n = cats.reduce((sum, c) => sum + (counts[c] || 0), 0);
    const best = cats.slice().sort((a, b) => (counts[b] || 0) - (counts[a] || 0))[0];
    if (counts[best]) s.href = "/gallery.html#" + encodeURIComponent(best);
    const c = $(".count", s);
    if (c && n) c.textContent = n + " foto";
    const bg = $(".bgimg", s);
    const pick = cats.map(x => newest[x]).filter(Boolean)[0];
    if (bg && !bg.children.length && pick) bg.innerHTML = `<img loading="lazy" decoding="async" alt="" src="${escapeHtml(mediaUrl(pick.file))}">`;
  });
}

async function initGallery(){
  try {
    const [cfg, manifest] = await Promise.all([fetchJSON("/gallery-config.json"), fetchJSON("/gallery-manifest.json")]);
    DATA = SPAlbums.group(Array.isArray(manifest.items) ? manifest.items : []);
    buildChips(Array.isArray(cfg.categories) ? cfg.categories : []);
    fillStats();
    render();
  } catch (err) {
    console.error(err);
    countEl.textContent = "";
    grid.innerHTML = `<div class="empty"><b>Galeri belum bisa dimuat</b>Periksa koneksi internet lalu muat ulang halaman, atau <a href="/gallery.html" style="color:var(--accent);font-weight:700">buka halaman galeri</a>.</div>`;
  }
}
initGallery();

/* =========================================================
   9. MODAL FOTO: zoom, geser, swipe, download
   ========================================================= */
const modal = $("#modal"), stage = $("#modalInner"), layer = $("#modalZoomLayer"), mImg = $("#modalImg");
const zOut = $("#modalZoomOut"), zIn = $("#modalZoomIn"), zReset = $("#modalZoomReset"), zVal = $("#modalZoomValue");
const dlBtn = $("#modalDownload"), prevBtn = $("#modalPrev"), nextBtn = $("#modalNext"), caption = $("#modalCaption");
const MIN_Z = .5, MAX_Z = 5, STEP_Z = .25;
let idx = -1, pIdx = 0, scale = 1, panX = 0, panY = 0, lastFocus = null;
let swipeX = 0, swipeY = 0, moved = false, lastTap = 0, lastTapX = 0, lastTapY = 0;
let dragId = null, pinchDist = 0, pinchScale = 1;
const pointers = new Map();

function viewport(){
  const cs = getComputedStyle(stage);
  return { w: stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
           h: stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) };
}
function applyZoom(){
  if (mImg.clientWidth && mImg.clientHeight) {
    const v = viewport();
    const mx = Math.max(0, (mImg.clientWidth * scale - v.w) / 2);
    const my = Math.max(0, (mImg.clientHeight * scale - v.h) / 2);
    panX = clamp(panX, -mx, mx); panY = clamp(panY, -my, my);
  }
  layer.style.transform = `translate3d(${panX}px,${panY}px,0) scale(${scale})`;
  zVal.textContent = Math.round(scale * 100) + "%";
  zOut.disabled = scale <= MIN_Z + .001;
  zIn.disabled = scale >= MAX_Z - .001;
  modal.classList.toggle("zoomed", scale > 1.001);
}
function setZoom(next, cx = null, cy = null){
  const old = scale;
  next = clamp(next, MIN_Z, MAX_Z);
  if (cx !== null && cy !== null) {
    const r = stage.getBoundingClientRect();
    const px = cx - (r.left + r.width / 2), py = cy - (r.top + r.height / 2), k = next / old;
    panX = px - (px - panX) * k; panY = py - (py - panY) * k;
  }
  scale = next;
  if (Math.abs(scale - 1) < .001) { panX = 0; panY = 0; }
  applyZoom();
}
function resetZoom(){ scale = 1; panX = 0; panY = 0; applyZoom(); }
const toggleZoom = (x, y) => setZoom(scale > 1.001 ? 1 : 2.5, x, y);

const curPhoto = () => { const a = currentGalleryItems[idx]; return a ? a.photos[pIdx] || a.photos[0] : null; };
function updateModal(){
  const item = currentGalleryItems[idx], photo = curPhoto();
  if (!item || !photo) return;
  resetZoom();
  mImg.src = mediaUrl(photo.file);
  mImg.alt = (item.title || "Preview dokumentasi") + (photo.label ? " — " + photo.label : "");
  caption.innerHTML = SPAlbums.caption(item, pIdx, idx, currentGalleryItems.length, catLabel, fmtDate);
  SPAlbums.strip(modal, item, pIdx, p => { pIdx = p; updateModal(); }, caption);
  const single = currentGalleryItems.length <= 1 && item.photos.length <= 1;
  prevBtn.disabled = single; nextBtn.disabled = single;
  if (!single) [-1, 1].forEach(s => {
    const n = item.photos[pIdx + s] || (currentGalleryItems[(idx + s + currentGalleryItems.length) % currentGalleryItems.length] || {});
    if (n.file) new Image().src = mediaUrl(n.file);
  });
}
function openModal(i){
  lastFocus = document.activeElement;
  idx = i; pIdx = 0; updateModal();
  modal.classList.add("open");
  document.body.classList.add("modal-open");
  $("#modalClose").focus();
}
function closeModal(){
  if (!modal.classList.contains("open")) return;
  modal.classList.remove("open", "zoomed", "dragging");
  document.body.classList.remove("modal-open");
  mImg.removeAttribute("src");
  pointers.clear(); idx = -1; resetZoom();
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function go(step){
  const item = currentGalleryItems[idx];
  if (!item) return;
  const p = pIdx + step, n = item.photos.length;
  if (p >= 0 && p < n) { pIdx = p; return updateModal(); }
  if (currentGalleryItems.length <= 1) { if (n > 1) { pIdx = (p + n) % n; updateModal(); } return; }
  idx = (idx + step + currentGalleryItems.length) % currentGalleryItems.length;
  pIdx = step > 0 ? 0 : currentGalleryItems[idx].photos.length - 1;
  updateModal();
}
async function download(){
  const item = curPhoto();
  if (!item) return;
  const url = mediaUrl(item.file);
  const name = decodeURIComponent(String(item.file).split("/").pop().split("?")[0]) || "dokumentasi";
  dlBtn.disabled = true;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const blobUrl = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: blobUrl, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  } catch (err) {
    console.warn("Download langsung gagal, membuka file asli.", err);
    Object.assign(document.createElement("a"), { href: url, download: name, target: "_blank", rel: "noopener" }).click();
  } finally { dlBtn.disabled = false; }
}

$("#modalClose").addEventListener("click", closeModal);
prevBtn.addEventListener("click", () => go(-1));
nextBtn.addEventListener("click", () => go(1));
zOut.addEventListener("click", () => setZoom(scale - STEP_Z));
zIn.addEventListener("click", () => setZoom(scale + STEP_Z));
zReset.addEventListener("click", resetZoom);
dlBtn.addEventListener("click", download);
mImg.addEventListener("load", applyZoom);
mImg.addEventListener("dblclick", e => { e.preventDefault(); toggleZoom(e.clientX, e.clientY); });
document.addEventListener("keydown", e => {
  if (!modal.classList.contains("open")) return;
  if (e.key === "Escape") closeModal();
  else if (e.key === "ArrowLeft" && scale <= 1.001) go(-1);
  else if (e.key === "ArrowRight" && scale <= 1.001) go(1);
  else if (e.key === "+" || e.key === "=") setZoom(scale + STEP_Z);
  else if (e.key === "-") setZoom(scale - STEP_Z);
  else if (e.key === "0") resetZoom();
});
stage.addEventListener("click", e => { if (e.target === stage && !moved && scale <= 1.001) closeModal(); });
stage.addEventListener("wheel", e => {
  if (!modal.classList.contains("open")) return;
  e.preventDefault();
  setZoom(scale + (e.deltaY < 0 ? STEP_Z : -STEP_Z), e.clientX, e.clientY);
}, { passive: false });

const dist = () => { const p = [...pointers.values()]; return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
stage.addEventListener("pointerdown", e => {
  if (e.button !== undefined && e.button !== 0) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = false;
  if (pointers.size === 1) {
    dragId = e.pointerId; swipeX = e.clientX; swipeY = e.clientY;
    if (scale > 1.001) { modal.classList.add("dragging"); stage.setPointerCapture?.(e.pointerId); }
  } else if (pointers.size === 2) {
    pinchDist = dist(); pinchScale = scale; modal.classList.add("dragging");
  }
});
stage.addEventListener("pointermove", e => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size >= 2) { if (pinchDist > 0) setZoom(pinchScale * dist() / pinchDist); moved = true; return; }
  if (Math.abs(e.clientX - swipeX) > 6 || Math.abs(e.clientY - swipeY) > 6) moved = true;
  if (e.pointerId === dragId && scale > 1.001) { panX += e.clientX - prev.x; panY += e.clientY - prev.y; applyZoom(); }
});
function endPointer(e){
  if (!pointers.has(e.pointerId)) return;
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (pointers.size === 0) {
    modal.classList.remove("dragging");
    const dx = p.x - swipeX, dy = p.y - swipeY;
    if (scale <= 1.001 && Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    else if (scale <= 1.001 && !moved && e.pointerType === "touch" && e.target === mImg) {
      const now = Date.now();
      if (now - lastTap < 320 && Math.hypot(p.x - lastTapX, p.y - lastTapY) < 36) { toggleZoom(p.x, p.y); lastTap = 0; }
      else { lastTap = now; lastTapX = p.x; lastTapY = p.y; }
    }
    dragId = null;
    setTimeout(() => { moved = false; }, 0);
  } else {
    const [id, pt] = [...pointers.entries()][0];
    dragId = id; swipeX = pt.x; swipeY = pt.y;
  }
}
stage.addEventListener("pointerup", endPointer);
stage.addEventListener("pointercancel", endPointer);
addEventListener("resize", () => { if (modal.classList.contains("open")) applyZoom(); });

/* =========================================================
   10. FORM KONTAK → WHATSAPP
   ========================================================= */
const form = $("#contactForm"), note = $("#formNote");
form.addEventListener("submit", e => {
  e.preventDefault();
  const nama = $("#nama"), pesan = $("#pesan");
  let ok = true;
  [nama, pesan].forEach(f => { const bad = !f.value.trim(); f.setAttribute("aria-invalid", String(bad)); if (bad) ok = false; });
  if (!ok) {
    note.className = "form-note err";
    note.textContent = "Mohon isi nama dan pesan terlebih dahulu.";
    (nama.value.trim() ? pesan : nama).focus();
    return;
  }
  const lokasi = $("#lokasi").value.trim();
  const kebutuhan = $("#kebutuhan").value;
  const text = "Halo admin STARPRINT 👋\n\n" +
    `Perkenalkan, saya *${nama.value.trim()}*. Saya mau konsultasi untuk kebutuhan berikut ✨\n\n` +
    `📌 *Jenis:* ${kebutuhan}\n` +
    (lokasi ? `📍 *Lokasi pemasangan:* ${lokasi}\n` : "") +
    `💬 *Detail kebutuhan:*\n${pesan.value.trim()}\n\n` +
    "📷 Kalau perlu, saya bisa kirimkan foto lokasi / contoh desainnya.\n\n" +
    "Mohon info estimasi harga & lama pengerjaannya ya. Terima kasih 🙏" +
    (window.spWa ? window.spWa.footer("Form kontak", form) : "\n\n> 🔗 " + location.href);
  const url = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(text);
  Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener" }).click();
  note.className = "form-note ok";
  note.textContent = "WhatsApp sedang dibuka… tinggal tekan kirim di sana.";
});
form.addEventListener("reset", () => {
  note.textContent = ""; note.className = "form-note";
  $$("[aria-invalid]", form).forEach(f => f.removeAttribute("aria-invalid"));
});
$$("#nama,#pesan").forEach(f => f.addEventListener("input", () => f.removeAttribute("aria-invalid")));

const yr = $("#year"); if (yr) yr.textContent = new Date().getFullYear();
})();
