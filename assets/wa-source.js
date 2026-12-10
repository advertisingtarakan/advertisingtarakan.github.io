/* STARPRINT — template chat WhatsApp dari website.
   - Setiap tombol/link WhatsApp (wa.me) otomatis memakai template pesan yang
     ramah & sesuai bagian halaman yang diklik.
   - Di akhir pesan selalu ada blok kutipan (> ...) berisi asal halaman + link,
     supaya admin tahu customer datang dari mana (di WhatsApp tampil abu-abu).
   Dipakai di beranda, galeri dan halaman partner. */
(function () {
  "use strict";
  var SITE = "*Website STARPRINT Advertising*";
  var LABEL = {
    top: "Bagian atas", layanan: "Layanan", galeri: "Galeri", alur: "Cara order",
    tentang: "Tentang kami", partner: "Partner proyek", faq: "FAQ", kontak: "Kontak",
    nav: "Menu atas", drawer: "Menu HP", waFloat: "Tombol chat melayang", main: "Halaman"
  };

  function page() {
    var p = location.pathname;
    if (/mitra/.test(p)) return "mitra";
    if (/gallery/.test(p)) return "galeri";
    return "beranda";
  }
  var PAGE_NAME = { beranda: "Beranda", galeri: "Galeri karya", mitra: "Gabung Partner Proyek" };

  function sectionOf(el) {
    if (!el || !el.closest) return null;
    var n = el.closest("[data-wa-from]");
    if (n) return { key: n.getAttribute("data-wa-key") || "", label: n.getAttribute("data-wa-from"), id: n.id || "" };
    n = el.closest("#waFloat,#nav,#drawer,footer,section[id],.cta");
    if (!n) return null;
    if (n.tagName === "FOOTER") return { key: "footer", label: "Footer", id: "" };
    if (n.classList && n.classList.contains("cta") && !n.id) return { key: "cta", label: "Ajakan konsultasi", id: "" };
    return { key: n.id, label: LABEL[n.id] || n.id, id: /^(waFloat|nav|drawer|main)$/.test(n.id) ? "" : n.id };
  }

  function galleryContext() {
    var out = { cat: "", q: "" };
    if (page() !== "galeri") return out;
    out.cat = decodeURIComponent((location.hash || "").slice(1)).replace(/[-_]+/g, " ");
    var on = document.querySelector('.chip[aria-pressed="true"]');
    if (on && on.dataset.cat) out.cat = on.dataset.cat === "all" ? "" : on.textContent.replace(/\d+\s*$/, "").trim();
    var q = document.getElementById("search");
    if (q && q.value.trim()) out.q = q.value.trim();
    return out;
  }

  /* ---- Blok penutup (kutipan abu-abu di WhatsApp) ---- */
  function footer(from, el) {
    var sec = sectionOf(el);
    var g = galleryContext();
    var where = [PAGE_NAME[page()], from || (sec && sec.label),
      g.cat && "Kategori " + g.cat, g.q && 'Cari "' + g.q + '"']
      .filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(" · ");
    var link = location.origin + location.pathname + (sec && sec.id ? "#" + sec.id : "");
    return "\n\n> 🌐 Dikirim dari " + SITE + "\n> 📍 " + where + "\n> 🔗 " + link;
  }

  var FORM_KEBUTUHAN =
    "📝 *Kebutuhan saya* (boleh diisi singkat)\n" +
    "▫️ Jenis : \n" +
    "▫️ Ukuran : \n" +
    "▫️ Lokasi pasang : \n" +
    "▫️ Target selesai : ";
  var PENUTUP = "Mohon info estimasi harga & lama pengerjaannya ya. Terima kasih 🙏";

  /* ---- Template pesan per halaman / bagian ---- */
  function compose(el) {
    var sec = sectionOf(el) || {};
    var custom = el && el.getAttribute && el.getAttribute("data-wa-msg");
    var hi = "Halo admin STARPRINT 👋\n\n";
    var body;
    if (custom) {
      body = custom;
    } else if (page() === "mitra") {
      body = "Saya tertarik bergabung sebagai *Partner Proyek Kaltara* 🤝, tapi masih ada yang ingin saya tanyakan / ada kendala saat mengisi formulir pendaftaran.\n\n" +
        "❓ *Pertanyaan / kendala saya:*\n\n\n" +
        "Mohon dibantu ya, terima kasih 🙏";
    } else if (page() === "galeri") {
      var g = galleryContext();
      body = "Saya habis lihat-lihat *galeri karya STARPRINT Advertising* 🖼️" +
        (g.cat ? " dan tertarik dengan hasil *" + g.cat + "*-nya." : " dan suka dengan hasil kerjanya.") +
        "\nSaya mau dibuatkan yang serupa untuk usaha saya ✨\n\n" + FORM_KEBUTUHAN +
        "\n\n📷 Nanti saya kirimkan foto lokasi / contoh desain yang saya suka.\n\n" + PENUTUP;
    } else if (sec.key === "faq") {
      body = "Saya sudah membaca FAQ di website STARPRINT Advertising, tapi masih ada yang ingin saya tanyakan 🙋\n\n" +
        "❓ *Pertanyaan saya:*\n\n\n" +
        "Terima kasih sebelumnya 🙏";
    } else if (sec.key === "kontak" || sec.key === "footer") {
      body = "Saya mau konsultasi soal pembuatan media promosi / reklame 💡\n\n" + FORM_KEBUTUHAN +
        "\n\n📷 Kalau perlu, saya bisa kirimkan foto lokasi pemasangannya.\n\n" + PENUTUP;
    } else {
      body = "Saya lihat *website STARPRINT Advertising* dan tertarik membuat media promosi untuk usaha saya ✨\n" +
        "Boleh saya konsultasi dulu?\n\n" + FORM_KEBUTUHAN +
        "\n\n📷 Nanti saya kirimkan foto lokasi / contoh desainnya juga.\n\n" + PENUTUP;
    }
    return hi + body + footer("", el);
  }

  window.spWa = { footer: footer, compose: compose, hi: "Halo admin STARPRINT 👋\n\n" };
  window.spWaFooter = footer; // kompatibel dengan versi sebelumnya

  function rewrite(a) {
    var m = /wa\.me\/(\d+)/.exec(a.getAttribute("href") || "");
    if (!m || a.hasAttribute("data-wa-raw")) return;   // data-wa-raw = pesan sudah lengkap
    a.href = "https://wa.me/" + m[1] + "?text=" + encodeURIComponent(compose(a));
  }
  // dibuat tepat saat diklik / disentuh, sehingga bagian & filter terkini ikut tercatat
  ["pointerdown", "keydown", "click"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (ev === "keydown" && e.key !== "Enter") return;
      var a = e.target.closest && e.target.closest('a[href*="wa.me/"]');
      if (a) rewrite(a);
    }, true);
  });
})();
