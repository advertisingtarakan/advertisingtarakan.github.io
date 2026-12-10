/* STARPRINT — album galeri.
   Satu item orderan bisa berisi beberapa foto (maks. 5 dari uploader).
   - Format baru di gallery-manifest.json:
       { category, title, date, file:<cover>, album:<id>, photos:[{file,label}] }
   - Entri lama (satu foto per entri) dengan kategori + judul + tanggal yang sama
     otomatis digabung menjadi satu album, foto yang di-upload pertama jadi cover.
   Dipakai oleh beranda (landing.js) dan halaman galeri. */
(function () {
  "use strict";
  var stamp = function (f) { return Number(((f || "").match(/__(\d+)\.[a-z0-9]+$/i) || [])[1] || 0); };
  var norm = function (s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m]; }); };
  var url = function (f) { return /^https?:\/\//.test(f || "") ? f : "/" + String(f || "").replace(/^\/+/, ""); };
  var clean = function (p) { return String(p || "").replace(/^\/+/, ""); };

  function photosOf(entry) {
    if (entry && Array.isArray(entry.photos) && entry.photos.length) {
      return entry.photos.map(function (p) {
        return typeof p === "string" ? { file: p, label: "" } : { file: p && p.file, label: (p && p.label) || "" };
      }).filter(function (p) { return p.file; });
    }
    return entry && entry.file ? [{ file: entry.file, label: entry.label || "" }] : [];
  }

  function group(entries) {
    var map = new Map(), out = [];
    (entries || []).forEach(function (e) {
      var photos = photosOf(e);
      if (!photos.length) return;
      var isAlbum = Array.isArray(e.photos) && e.photos.length;
      // item dengan kategori + judul + tanggal yang sama dianggap satu orderan → satu album
      var key = [e.category, norm(e.title), e.date].join("|");
      var a = map.get(key);
      if (!a) {
        a = { key: key, category: e.category, title: e.title, date: e.date, photos: [], loose: [] };
        map.set(key, a); out.push(a);
      }
      if (isAlbum) a.photos = a.photos.concat(photos); else a.loose = a.loose.concat(photos);
    });
    out.forEach(function (a) {
      a.loose.sort(function (x, y) { return stamp(x.file) - stamp(y.file); });
      a.photos = a.photos.concat(a.loose); delete a.loose;
      a.file = a.photos[0].file;
      a.count = a.photos.length;
      a.stamp = Math.max.apply(null, a.photos.map(function (p) { return stamp(p.file); }));
    });
    return out;
  }

  /* Hapus satu foto dari daftar entri manifest (format lama & baru). */
  function removePhoto(entries, path) {
    var target = clean(path), found = false;
    var list = (entries || []).reduce(function (acc, entry) {
      if (Array.isArray(entry.photos) && entry.photos.length) {
        var left = entry.photos.filter(function (p) { return clean(typeof p === "string" ? p : p && p.file) !== target; });
        if (left.length !== entry.photos.length) {
          found = true;
          if (left.length) {
            var copy = Object.assign({}, entry, { photos: left });
            copy.file = typeof left[0] === "string" ? left[0] : left[0].file;
            acc.push(copy);
          }
          return acc;
        }
        acc.push(entry); return acc;
      }
      if (clean(entry.file) === target) { found = true; return acc; }
      acc.push(entry); return acc;
    }, []);
    return { list: list, found: found };
  }

  /* Badge jumlah foto di kartu galeri */
  function badge(album) {
    if (!album || album.count < 2) return "";
    return '<span class="gcount" aria-label="' + album.count + ' foto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="7" y="7" width="14" height="14" rx="2.5"/><path d="M17 3H5.5A2.5 2.5 0 0 0 3 5.5V17"/></svg>' + album.count + "</span>";
  }

  /* Teks keterangan modal */
  function caption(album, pIdx, idx, total, catLabel, fmtDate) {
    var n = album.photos.length, p = album.photos[pIdx] || {};
    var bits = [];
    if (n > 1) bits.push("Foto " + (pIdx + 1) + "/" + n + (p.label ? " · " + esc(p.label) : ""));
    else if (p.label) bits.push(esc(p.label));
    bits.push((total > 1 ? "Proyek " + (idx + 1) + "/" + total + " · " : "") + esc(catLabel(album.category)) + (album.date ? " · " + esc(fmtDate(album.date)) : ""));
    return esc(album.title || "Tanpa judul") + "<small>" + bits.join(" — ") + "</small>";
  }

  /* Strip thumbnail album di bawah foto (muncul bila foto > 1) */
  function strip(modal, album, pIdx, onPick, captionEl) {
    var el = modal.querySelector(".album-strip");
    if (!el) {
      el = document.createElement("div");
      el.className = "album-strip";
      el.setAttribute("aria-label", "Foto dalam album");
      modal.appendChild(el);
      el.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-p]");
        if (b) { e.stopPropagation(); if (el._pick) el._pick(Number(b.dataset.p)); }
      });
    }
    el._pick = onPick;
    if (!album || album.photos.length < 2) { el.hidden = true; el.dataset.key = ""; modal.classList.remove("has-album"); return; }
    modal.classList.add("has-album");
    el.hidden = false;
    if (el.dataset.key !== album.key) {
      el.dataset.key = album.key;
      el.innerHTML = album.photos.map(function (p, i) {
        return '<button type="button" data-p="' + i + '" aria-label="Foto ' + (i + 1) + (p.label ? ": " + esc(p.label) : "") + '">' +
          '<img src="' + esc(url(p.file)) + '" alt="" decoding="async">' + (p.label ? "<span>" + esc(p.label) + "</span>" : "") + "</button>";
      }).join("");
    }
    Array.prototype.forEach.call(el.children, function (b, i) { b.setAttribute("aria-current", String(i === pIdx)); });
    if (captionEl) el.style.bottom = (captionEl.offsetHeight + 28) + "px";
    var cur = el.children[pIdx];
    if (cur) el.scrollLeft = cur.offsetLeft - el.clientWidth / 2 + cur.clientWidth / 2;
  }

  window.SPAlbums = { group: group, photosOf: photosOf, removePhoto: removePhoto, badge: badge, caption: caption, strip: strip, stamp: stamp, url: url };
})();
