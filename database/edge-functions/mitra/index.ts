// =====================================================================
// STARPRINT — Supabase Edge Function: mitra
// Pendaftaran Mitra / Freelance Advertising Kaltara dari website.
//
// Alur:
//   1. Website meminta skema form (?schema=1). Skema dibaca LANGSUNG dari
//      Google Form asli, jadi perubahan pertanyaan di Google Form otomatis
//      ikut tampil di website.
//   2. Pendaftar mengirim jawaban + foto KTP (multipart POST).
//   3. Foto KTP disimpan di Supabase Storage bucket PRIVAT "mitra-ktp".
//      Salinan jawaban (JSON) juga disimpan sebagai cadangan.
//   4. Jawaban dikirim ke Google Form asli. Pertanyaan KTP diisi link
//      penampil khusus staf (butuh password), bukan file publik.
//   5. Staf membuka link KTP → ?action=ktp (password) → link sementara 5 menit.
//
// Secret (Edge Functions > Secrets):
//   GOOGLE_FORM_ID    opsional (default: form Starprint Kaltara)
//   LAPORAN_PASSWORD  dipakai juga untuk membuka foto KTP (sudah ada)
//   SITE_URL          opsional (default https://advertisingtarakan.github.io)
//   ALLOWED_ORIGINS   opsional
// Otomatis tersedia: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEYS
// =====================================================================

const VERSION = "2026-12-10b";
const FORM_ID = Deno.env.get("GOOGLE_FORM_ID") || "1FAIpQLSd6T8QV3m8w0OvsVXv3hUaD8GrThB2ecPMmeYr16oMwPS1FRA";
const FORM_BASE = Deno.env.get("GOOGLE_FORM_BASE") || `https://docs.google.com/forms/d/e/${FORM_ID}`;
const SITE_URL = (Deno.env.get("SITE_URL") || "https://advertisingtarakan.github.io").replace(/\/+$/, "");
const PASSWORD = Deno.env.get("LAPORAN_PASSWORD") || "";
const SB_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const BUCKET = "mitra-ktp";
const MAX_FILE = 6 * 1024 * 1024;
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ||
  "https://advertisingtarakan.github.io,http://localhost:8000,http://127.0.0.1:8000,http://localhost:8766")
  .split(",").map((s) => s.trim()).filter(Boolean);

function storageKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const first = Object.values(keys)[0];
    if (typeof first === "string") return first;
  } catch { /* abaikan */ }
  return Deno.env.get("MITRA_SECRET_KEY") || "";
}
const SKEY = storageKey();
const sbHeaders = (extra: Record<string, string> = {}) =>
  SKEY.startsWith("sb_") ? { apikey: SKEY, ...extra } : { apikey: SKEY, Authorization: `Bearer ${SKEY}`, ...extra };

class HttpError extends Error {
  constructor(public status: number, message: string, public code = "error") { super(message); }
}
function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

/* ---------------- Skema Google Form ---------------- */
type Item = {
  entry: number | null; title: string; description: string; type: number;
  required: boolean; options: string[]; hasOther: boolean; isKtp: boolean;
  validation: { kind: "email" | "regex" | "number" | "text"; pattern?: string; message?: string } | null;
};
type Section = { title: string; description: string; items: Item[] };
type Schema = { title: string; description: string; sections: Section[]; pages: number; fbzx: string; ktpIssue: string | null };
let schemaCache: { at: number; schema: Schema } | null = null;

const isKtpTitle = (t: string, type: number) =>
  /ktp/i.test(t) && !/^\s*nama/i.test(t) && (type === 13 || /foto|upload|unggah|link|file|scan/i.test(t));

async function loadSchema(force = false): Promise<Schema> {
  if (!force && schemaCache && Date.now() - schemaCache.at < 5 * 60_000) return schemaCache.schema;
  let r: Response;
  try {
    r = await fetch(`${FORM_BASE}/viewform?hl=id`, { redirect: "manual", headers: { "Accept-Language": "id,en;q=0.8", "User-Agent": "Mozilla/5.0 StarprintMitra" } });
  } catch (e) {
    throw new HttpError(502, "Google Form tidak bisa dihubungi: " + (e as Error).message, "form_down");
  }
  if (r.status >= 300 && r.status < 400) {
    throw new HttpError(503, "Google Form meminta login Google (biasanya karena ada pertanyaan Upload File atau pengaturan 'Batasi 1 tanggapan'). Ubah pertanyaan KTP jadi 'Jawaban singkat' — lihat PANDUAN-MITRA.txt.", "form_login");
  }
  const html = await r.text();
  const m = /FB_PUBLIC_LOAD_DATA_\s*=\s*([\s\S]*?);\s*<\/script>/.exec(html);
  if (!m) {
    if (/accounts\.google\.com|ServiceLogin|signin|Sign in|Masuk ke/i.test(html)) {
      throw new HttpError(503, "Google Form meminta login Google karena pertanyaan KTP masih bertipe 'Upload file' (atau setelan email/1 tanggapan aktif). Ubah pertanyaan KTP jadi 'Jawaban singkat' — lihat PANDUAN-MITRA.txt.", "form_login");
    }
    throw new HttpError(502, "Struktur Google Form tidak terbaca (form ditutup / tidak menerima tanggapan?).", "form_bad");
  }
  const data = JSON.parse(m[1]);
  const fbzx = (/name="fbzx"\s+value="(-?\d+)"/.exec(html) || [])[1] || String(data[1]?.[23] ?? "");
  const rawItems: any[] = data[1]?.[1] || [];
  const sections: Section[] = [{ title: "", description: data[1]?.[0] || "", items: [] }];
  let pages = 1, ktpIssue: string | null = null;
  for (const it of rawItems) {
    const type = it[3];
    const title = String(it[1] || "").trim();
    const description = String(it[2] || "").trim();
    if (type === 8) { sections.push({ title, description, items: [] }); pages++; continue; }
    const q = Array.isArray(it[4]) ? it[4][0] : null;
    const opts: any[] = (q && Array.isArray(q[1])) ? q[1] : [];
    const item: Item = {
      entry: q ? q[0] : null, title, description, type,
      required: !!(q && q[2]),
      options: opts.filter((o) => o && o[0] != null && !o[4]).map((o) => String(o[0])),
      hasOther: opts.some((o) => o && o[4]),
      isKtp: isKtpTitle(title, type),
      validation: null,
    };
    // aturan validasi Google Form: [2,102]=email, [4,301,[regex],pesan]=cocok regex, [1,...]=angka
    const rule = q && Array.isArray(q[4]) ? q[4][0] : null;
    if (Array.isArray(rule)) {
      if (rule[0] === 2 && rule[1] === 102) item.validation = { kind: "email", message: rule[3] || undefined };
      else if (rule[0] === 4 && Array.isArray(rule[2]) && rule[2][0] && [299, 300, 301].includes(rule[1])) item.validation = { kind: "regex", pattern: String(rule[2][0]), message: rule[3] || undefined };
      else if (rule[0] === 1) item.validation = { kind: "number", message: rule[3] || undefined };
    }
    if (type === 13) ktpIssue = `Pertanyaan "${title}" masih bertipe Upload File. Ubah jadi "Jawaban singkat" agar website bisa mengirim link KTP.`;
    sections[sections.length - 1].items.push(item);
  }
  const schema: Schema = { title: String(data[3] || data[1]?.[8] || "Pendaftaran Mitra"), description: data[1]?.[0] || "", sections: sections.filter((s, i) => i === 0 || s.items.length || s.title), pages, fbzx, ktpIssue };
  schemaCache = { at: Date.now(), schema };
  return schema;
}

/* ---------------- Storage (bucket privat) ---------------- */
async function ensureBucket() {
  const r = await fetch(`${SB_URL}/storage/v1/bucket/${BUCKET}`, { headers: sbHeaders() });
  if (r.ok) return;
  const c = await fetch(`${SB_URL}/storage/v1/bucket`, {
    method: "POST", headers: sbHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: MAX_FILE }),
  });
  if (!c.ok && c.status !== 409) throw new HttpError(500, "Bucket penyimpanan KTP gagal dibuat (" + c.status + ").", "storage");
}
async function putObject(path: string, body: BodyInit, type: string) {
  const send = () => fetch(`${SB_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST", headers: sbHeaders({ "Content-Type": type, "x-upsert": "false" }), body,
  });
  let r = await send();
  if (r.status === 404 || r.status === 400) { await ensureBucket(); r = await send(); }
  if (!r.ok) throw new HttpError(500, "Gagal menyimpan file (" + r.status + "): " + (await r.text()).slice(0, 160), "storage");
}
async function signedUrl(path: string, seconds = 300) {
  const r = await fetch(`${SB_URL}/storage/v1/object/sign/${BUCKET}/${path}`, {
    method: "POST", headers: sbHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ expiresIn: seconds }),
  });
  if (!r.ok) throw new HttpError(r.status === 404 || r.status === 400 ? 404 : 500, "File KTP tidak ditemukan.", "not_found");
  const j = await r.json();
  return `${SB_URL}/storage/v1${j.signedURL || j.signedUrl}`;
}

/* ---------------- Validasi & kirim ---------------- */
type Answer = string | string[] | { values: string[]; other?: string };
const clean = (s: unknown, max = 2000) => String(s ?? "").replace(/\u0000/g, "").trim().slice(0, max);

function validate(schema: Schema, answers: Record<string, Answer>) {
  const errors: string[] = [];
  const out: [string, string][] = [];
  for (const sec of schema.sections) for (const it of sec.items) {
    if (it.entry == null || it.isKtp) continue;
    const raw = answers[String(it.entry)];
    const key = `entry.${it.entry}`;
    if ([2, 3, 4].includes(it.type)) {
      let values: string[] = [], other = "";
      if (Array.isArray(raw)) values = raw.map((v) => clean(v, 300));
      else if (raw && typeof raw === "object") { values = (raw.values || []).map((v) => clean(v, 300)); other = clean(raw.other, 300); }
      else if (raw) values = [clean(raw, 300)];
      values = values.filter(Boolean);
      if (it.type !== 4) values = values.slice(0, 1);
      const bad = values.filter((v) => v !== "__other_option__" && !it.options.includes(v));
      if (bad.length) errors.push(`"${it.title}": pilihan tidak valid.`);
      if (values.includes("__other_option__") && !other) errors.push(`"${it.title}": isi kolom "Lainnya".`);
      if (it.required && !values.length) errors.push(`"${it.title}" wajib diisi.`);
      values.forEach((v) => out.push([key, v]));
      if (values.includes("__other_option__")) out.push([`${key}.other_option_response`, other]);
    } else {
      const v = clean(Array.isArray(raw) ? raw.join(", ") : raw, it.type === 1 ? 3000 : 400);
      if (it.required && !v) errors.push(`"${it.title}" wajib diisi.`);
      if (v && it.validation?.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors.push(`"${it.title}": format email tidak valid.`);
      if (v && it.validation?.kind === "regex") { try { if (!new RegExp(it.validation.pattern!).test(v)) errors.push(`"${it.title}": ${it.validation.message || "format tidak sesuai"}.`); } catch { /* abaikan regex aneh */ } }
      if (v) out.push([key, v]);
    }
  }
  return { errors, out };
}

async function submitToGoogle(schema: Schema, pairs: [string, string][]) {
  const body = new URLSearchParams();
  pairs.forEach(([k, v]) => body.append(k, v));
  body.set("fvv", "1");
  body.set("pageHistory", Array.from({ length: schema.pages }, (_, i) => i).join(","));
  if (schema.fbzx) { body.set("fbzx", schema.fbzx); body.set("partialResponse", JSON.stringify([null, null, schema.fbzx])); }
  body.set("submissionTimestamp", String(Date.now()));
  const r = await fetch(`${FORM_BASE}/formResponse`, {
    method: "POST", redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0 StarprintMitra", "Accept-Language": "id,en;q=0.8" },
    body,
  });
  if (r.status === 200) return true;
  if (r.status >= 300 && r.status < 400) throw new HttpError(503, "Google Form meminta login Google. Ubah pertanyaan KTP jadi 'Jawaban singkat' & matikan 'Batasi ke 1 tanggapan'.", "form_login");
  const text = await r.text();
  throw new HttpError(502, `Google Form menolak data (HTTP ${r.status}). ${text.includes("required") ? "Ada pertanyaan wajib yang kosong." : ""}`, "form_reject");
}

async function handleSubmit(req: Request) {
  const ct = req.headers.get("content-type") || "";
  if (!ct.includes("multipart/form-data")) throw new HttpError(400, "Format kiriman tidak dikenal.", "bad_request");
  const fd = await req.formData();
  let payload: any = {};
  try { payload = JSON.parse(String(fd.get("data") || "{}")); } catch { throw new HttpError(400, "Data form rusak.", "bad_request"); }
  // anti-spam sederhana
  if (payload.hp) return { ok: true, id: "ok" };
  if (Number(payload.t || 0) < 15_000) throw new HttpError(400, "Pengisian terlalu cepat. Silakan cek kembali data Anda.", "too_fast");

  const schema = await loadSchema();
  if (schema.ktpIssue) throw new HttpError(503, schema.ktpIssue, "form_ktp");
  const { errors, out } = validate(schema, payload.answers || {});
  const file = fd.get("ktp");
  if (!(file instanceof File) || !file.size) errors.push("Foto KTP wajib diunggah.");
  else if (file.size > MAX_FILE) errors.push("Ukuran file KTP maksimal 6 MB.");
  else if (!/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/i.test(file.type)) errors.push("File KTP harus berupa foto (JPG/PNG/WEBP) atau PDF.");
  if (errors.length) throw new HttpError(422, errors.slice(0, 6).join(" "), "invalid");
  if (!SB_URL || !SKEY) throw new HttpError(500, "Kunci penyimpanan Supabase tidak tersedia di fungsi.", "config");

  const now = new Date();
  const id = `${now.toISOString().slice(0, 10)}_${crypto.randomUUID().slice(0, 8)}`;
  const folder = now.toISOString().slice(0, 7);
  const f = file as File;
  const ext = f.type === "application/pdf" ? "pdf" : (f.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const ktpPath = `${folder}/${id}_ktp.${ext}`;
  await putObject(ktpPath, f, f.type);

  const ktpLink = `${SITE_URL}/tools/mitra/?f=${encodeURIComponent(ktpPath)}`;
  const ktpItem = schema.sections.flatMap((s) => s.items).find((i) => i.isKtp && i.entry != null);
  if (ktpItem) out.push([`entry.${ktpItem.entry}`, ktpLink]);

  // cadangan jawaban (jika Google Form bermasalah, data tidak hilang)
  const name = clean((payload.answers || {})[String(schema.sections.flatMap((s) => s.items).find((i) => /nama lengkap/i.test(i.title))?.entry)] || "", 120);
  await putObject(`${folder}/${id}_data.json`, JSON.stringify({ id, created: now.toISOString(), name, ktp: ktpPath, answers: out }, null, 2), "application/json");

  await submitToGoogle(schema, out);
  return { ok: true, id };
}

async function handleKtp(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!PASSWORD) throw new HttpError(500, "Secret LAPORAN_PASSWORD belum diisi.", "config");
  if (String(body.password || "") !== PASSWORD) {
    await new Promise((r) => setTimeout(r, 800));
    throw new HttpError(401, "Password salah.", "password");
  }
  const path = String(body.path || "");
  if (!/^\d{4}-\d{2}\/[\w-]+_ktp\.(jpg|png|webp|heic|heif|pdf)$/.test(path)) throw new HttpError(400, "Link KTP tidak valid.", "bad_request");
  return { ok: true, url: await signedUrl(path, 300), pdf: path.endsWith(".pdf") };
}

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  const url = new URL(req.url);
  try {
    let body: unknown;
    if (url.searchParams.has("ping")) {
      let form: any = { ok: false };
      try { const s = await loadSchema(true); form = { ok: true, title: s.title, questions: s.sections.reduce((n, x) => n + x.items.filter((i) => i.entry).length, 0), ktpIssue: s.ktpIssue }; }
      catch (e) { form = { ok: false, error: (e as Error).message }; }
      body = { ok: true, pong: true, version: VERSION, storage: !!(SB_URL && SKEY), password: !!PASSWORD, form };
    } else if (req.method === "GET" && url.searchParams.has("schema")) {
      const s = await loadSchema();
      body = { ok: true, title: s.title, description: s.description, sections: s.sections, ktpIssue: s.ktpIssue };
    } else if (req.method === "POST" && url.searchParams.get("action") === "ktp") {
      body = await handleKtp(req);
    } else if (req.method === "POST") {
      body = await handleSubmit(req);
    } else {
      throw new HttpError(404, "Tidak ditemukan.", "not_found");
    }
    return new Response(JSON.stringify(body), { headers });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, (e as Error).message || "Kesalahan tidak dikenal");
    return new Response(JSON.stringify({ ok: false, code: err.code, error: err.message }), { status: err.status, headers });
  }
});
