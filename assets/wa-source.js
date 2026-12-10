/* STARPRINT — penanda asal chat WhatsApp.
   Setiap tombol/link WhatsApp (wa.me) di website otomatis menambahkan
   keterangan halaman & bagian asal + link-nya di akhir pesan, supaya admin
   tahu customer datang dari mana. Dipakai di beranda, galeri dan halaman partner. */
(function () {
  "use strict";
  var SITE = "Website STARPRINT";
  var LABEL = {
    top: "Beranda (atas)", layanan: "Layanan", galeri: "Galeri", alur: "Cara order",
    tentang: "Tentang kami", partner: "Partner proyek", faq: "FAQ", kontak: "Kontak",
    nav: "Menu atas", drawer: "Menu HP", waFloat: "Tombol chat melayang", main: "Halaman"
  };
  function pageName() {
    var p = location.pathname;
    if (/mitra/.test(p)) return "Gabung Partner Proyek";
    if (/gallery/.test(p)) return "Galeri";
    return "Beranda";
  }
  function sectionOf(el) {
    if (!el || !el.closest) return null;
    var n = el.closest("[data-wa-from]");
    if (n) return { label: n.getAttribute("data-wa-from"), id: n.id || "" };
    n = el.closest("#waFloat,#nav,#drawer,footer,section[id],.cta");
    if (!n) return null;
    if (n.tagName === "FOOTER") return { label: "Footer", id: "" };
    if (n.classList && n.classList.contains("cta") && !n.id) return { label: "Ajakan konsultasi", id: "" };
    return { label: LABEL[n.id] || n.id, id: /^(waFloat|nav|drawer|main)$/.test(n.id) ? "" : n.id };
  }
  function extraContext() {
    // galeri: kategori / pencarian yang sedang dibuka
    var bits = [];
    if (/gallery/.test(location.pathname)) {
      var cat = decodeURIComponent((location.hash || "").slice(1));
      var on = document.querySelector('.chip[aria-pressed="true"]');
      if (on && on.dataset.cat && on.dataset.cat !== "all") cat = on.textContent.replace(/\d+\s*$/, "").trim();
      if (cat) bits.push("kategori " + cat);
      var q = document.getElementById("search");
      if (q && q.value.trim()) bits.push('cari "' + q.value.trim() + '"');
    }
    return bits.join(", ");
  }
  /* Teks penutup: dipakai juga oleh form kontak & form partner */
  window.spWaFooter = function (from, el) {
    var sec = sectionOf(el);
    var where = [pageName(), from || (sec && sec.label), extraContext()].filter(Boolean)
      .filter(function (v, i, a) { return a.indexOf(v) === i; }).join(" · ");
    var link = location.origin + location.pathname + (sec && sec.id ? "#" + sec.id : "");
    return "\n\n———\nDikirim dari " + SITE + ": " + where + "\n" + link;
  };
  function rewrite(a) {
    var m = /wa\.me\/(\d+)/.exec(a.getAttribute("href") || "");
    if (!m) return;
    if (!a.hasAttribute("data-wa-base")) {
      var t = "";
      try { t = new URL(a.href).searchParams.get("text") || ""; } catch (e) {}
      a.setAttribute("data-wa-base", t || "Halo STARPRINT, saya mau konsultasi.");
    }
    if (a.hasAttribute("data-wa-raw")) return;           // pesan sudah lengkap (punya footer sendiri)
    a.href = "https://wa.me/" + m[1] + "?text=" + encodeURIComponent(a.getAttribute("data-wa-base") + window.spWaFooter("", a));
  }
  // diperbarui tepat saat diklik / disentuh, sehingga bagian & filter terkini ikut tercatat
  ["pointerdown", "keydown", "click"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (ev === "keydown" && e.key !== "Enter") return;
      var a = e.target.closest && e.target.closest('a[href*="wa.me/"]');
      if (a) rewrite(a);
    }, true);
  });
})();
