// =====================================================================
// STARPRINT — Supabase Edge Function: odoo-tasks
// Mengambil tahap & task Project Odoo (default project 4) untuk halaman
// /laporans.html. Cookie / API key Odoo disimpan sebagai SECRET Supabase,
// tidak pernah dikirim ke browser.
//
// Secret yang dipakai (Edge Functions > Secrets):
//   ODOO_URL         wajib   contoh: https://starprint.click
//   ODOO_PROJECT_ID  opsional (default 4)
//   --- pilih SALAH SATU cara login ---
//   ODOO_SESSION     isi cookie session_id dari DevTools (cara cookie)
//   ODOO_DB + ODOO_LOGIN + ODOO_API_KEY   (cara API key, lebih awet)
//   LAPORAN_PASSWORD wajib   password bersama untuk membuka halaman Laporan
//   ALLOWED_ORIGINS  opsional, dipisah koma (default github pages + localhost)
//
// Akses: header x-access-password harus sama dengan secret LAPORAN_PASSWORD
// (atau login staf Supabase yang terdaftar di public.warranty_staff).
// =====================================================================

const ODOO_URL = (Deno.env.get("ODOO_URL") || "").replace(/\/+$/, "");
const PROJECT_ID = Number(Deno.env.get("ODOO_PROJECT_ID") || 4);
const SESSION = (Deno.env.get("ODOO_SESSION") || "").replace(/^session_id=/, "").trim();
const DB = Deno.env.get("ODOO_DB") || "";
const LOGIN = Deno.env.get("ODOO_LOGIN") || "";
const API_KEY = Deno.env.get("ODOO_API_KEY") || "";
const VERSION = "2026-12-12a";
const PASSWORD = Deno.env.get("LAPORAN_PASSWORD") || "";
const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_KEY = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("STARPRINT_PUBLISHABLE_KEY") ||
  "sb_publishable_casvb12cqDwmWUcs-jpfxw_xEhmPUA4"; // kunci publik (sama dengan cloud-config.js)
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ||
  "https://advertisingtarakan.github.io,http://localhost:8000,http://127.0.0.1:8000,http://localhost:8766")
  .split(",").map((s) => s.trim()).filter(Boolean);

class HttpError extends Error {
  constructor(public status: number, message: string, public code = "error") { super(message); }
}

function cors(origin: string | null): Record<string, string> {
  const allow = origin && ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-access-password",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

/* ---------- Akses: password bersama (secret LAPORAN_PASSWORD) atau login staf ---------- */
async function sha(s: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function sameText(a: string, b: string) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
async function requireAccess(req: Request, bodyPw = "") {
  const pw = req.headers.get("x-access-password") || bodyPw;
  if (pw) {
    if (!PASSWORD) throw new HttpError(500, "Secret LAPORAN_PASSWORD belum diisi di Supabase.", "config");
    if (await sameText(pw, PASSWORD)) return;
    await new Promise((r) => setTimeout(r, 800)); // perlambat tebak-tebakan password
    throw new HttpError(401, "Password salah.", "password");
  }
  if (/^Bearer\s+ey/i.test(req.headers.get("authorization") || "")) return requireStaff(req);
  throw new HttpError(401, "Masukkan password untuk membuka laporan.", "password");
}

/* ---------- Cek login staf Supabase ---------- */
async function requireStaff(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+/i.test(auth)) throw new HttpError(401, "Silakan login staf terlebih dahulu.", "login");
  if (!SB_URL) throw new HttpError(500, "SUPABASE_URL tidak tersedia di fungsi.");
  const r = await fetch(`${SB_URL}/rest/v1/rpc/is_warranty_staff`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: auth, "Content-Type": "application/json" },
    body: "{}",
  });
  if (r.status === 401) throw new HttpError(401, "Sesi login staf kedaluwarsa. Silakan login ulang.", "login");
  if (!r.ok) throw new HttpError(403, "Akses staf tidak bisa diverifikasi (" + r.status + ").", "forbidden");
  if ((await r.json()) !== true) throw new HttpError(403, "Akun ini belum terdaftar sebagai staf.", "forbidden");
}

/* ---------- Pemanggil Odoo ---------- */
let rpcId = 0;
let cachedUid: number | null = null;

async function jsonrpc(url: string, params: unknown, headers: Record<string, string> = {}) {
  let r: Response;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", method: "call", id: ++rpcId, params }),
      redirect: "manual",
    });
  } catch (e) {
    throw new HttpError(502, "Server Odoo tidak bisa dihubungi: " + (e as Error).message, "odoo_down");
  }
  if (r.status >= 300 && r.status < 400) {
    throw new HttpError(401, "Odoo mengalihkan ke halaman login — cookie session sudah tidak berlaku.", "odoo_session");
  }
  const text = await r.text();
  let data: any;
  try { data = JSON.parse(text); } catch {
    throw new HttpError(502, `Balasan Odoo bukan JSON (HTTP ${r.status}). Periksa ODOO_URL.`, "odoo_bad");
  }
  if (data.error) {
    const name = data.error?.data?.name || "";
    const msg = data.error?.data?.message || data.error?.message || "Kesalahan Odoo";
    if (data.error.code === 100 || /SessionExpired/i.test(name)) {
      throw new HttpError(401, "Cookie session Odoo sudah kedaluwarsa / logout. Ambil cookie baru lalu ganti secret ODOO_SESSION.", "odoo_session");
    }
    if (/AccessDenied/i.test(name)) throw new HttpError(401, "Login Odoo ditolak. Periksa ODOO_LOGIN / ODOO_API_KEY.", "odoo_session");
    const err = new HttpError(502, msg, "odoo_error");
    (err as any).odooName = name;
    throw err;
  }
  return data.result;
}

async function call(model: string, method: string, args: unknown[] = [], kwargs: Record<string, unknown> = {}) {
  if (!ODOO_URL) throw new HttpError(500, "Secret ODOO_URL belum diisi.", "config");
  if (API_KEY && DB && LOGIN) {
    if (cachedUid === null) {
      const uid = await jsonrpc(`${ODOO_URL}/jsonrpc`, { service: "common", method: "login", args: [DB, LOGIN, API_KEY] });
      if (!uid) throw new HttpError(401, "Login Odoo dengan API key gagal. Periksa ODOO_DB / ODOO_LOGIN / ODOO_API_KEY.", "odoo_session");
      cachedUid = uid;
    }
    return jsonrpc(`${ODOO_URL}/jsonrpc`, {
      service: "object", method: "execute_kw", args: [DB, cachedUid, API_KEY, model, method, args, kwargs],
    });
  }
  if (!SESSION) throw new HttpError(500, "Secret ODOO_SESSION (atau ODOO_API_KEY) belum diisi.", "config");
  return jsonrpc(`${ODOO_URL}/web/dataset/call_kw/${model}/${method}`, { model, method, args, kwargs }, {
    Cookie: `session_id=${SESSION}`,
  });
}

/* search_read yang tahan beda versi Odoo: buang field yang tidak dikenal lalu coba lagi */
async function searchRead(model: string, domain: unknown[], fields: string[], extra: Record<string, unknown> = {}) {
  let list = [...fields];
  for (let i = 0; i < 8; i++) {
    try {
      return await call(model, "search_read", [], { domain, fields: list, ...extra, context: { active_test: true } });
    } catch (e) {
      const m = /Invalid field '?"?([\w.]+)'?"?/i.exec((e as Error).message) ||
        /field[^']*'([\w.]+)'[^']*(does not exist|tidak ada)/i.exec((e as Error).message);
      if (m && list.includes(m[1])) { list = list.filter((f) => f !== m[1]); continue; }
      throw e;
    }
  }
  throw new HttpError(502, "Field Odoo tidak cocok.", "odoo_error");
}

const m2o = (v: any) => (Array.isArray(v) ? { id: v[0], name: v[1] } : null);

async function namesOf(model: string, ids: number[]) {
  if (!ids.length) return new Map<number, string>();
  try {
    const rows = await call(model, "read", [ids, ["display_name"]]);
    return new Map<number, string>(rows.map((r: any) => [r.id, r.display_name || r.name || String(r.id)]));
  } catch {
    return new Map<number, string>();
  }
}

/* ---------- Ambil data ---------- */
let cache: { at: number; body: unknown } | null = null;

async function loadBoard() {
  if (cache && Date.now() - cache.at < 20_000) return cache.body;

  const [project] = await searchRead("project.project", [["id", "=", PROJECT_ID]], ["name"], { limit: 1 });
  const stages = await searchRead("project.task.type", [["project_ids", "in", [PROJECT_ID]]],
    ["name", "sequence", "fold"], { order: "sequence asc, id asc" });

  const since = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 19).replace("T", " ");
  const tasks = await searchRead("project.task", [
    ["project_id", "=", PROJECT_ID],
    "|", ["stage_id.fold", "=", false], ["write_date", ">=", since],
  ], [
    "name", "stage_id", "date_deadline", "user_ids", "priority", "state", "kanban_state",
    "create_date", "write_date", "date_last_stage_update", "partner_id", "tag_ids", "sequence",
    "parent_id", "display_in_project", "sale_order_id",
  ], { order: "sequence asc, priority desc, id desc", limit: 1000 });

  const userIds = [...new Set(tasks.flatMap((t: any) => t.user_ids || []))] as number[];
  const tagIds = [...new Set(tasks.flatMap((t: any) => t.tag_ids || []))] as number[];
  const [users, tags] = await Promise.all([namesOf("res.users", userIds), namesOf("project.tags", tagIds)]);

  const body = {
    ok: true,
    fetchedAt: new Date().toISOString(),
    source: API_KEY && DB && LOGIN ? "api_key" : "cookie",
    odooUrl: ODOO_URL,
    project: { id: PROJECT_ID, name: project?.name || `Project ${PROJECT_ID}` },
    stages: stages.map((s: any) => ({ id: s.id, name: s.name, fold: !!s.fold, sequence: s.sequence })),
    tasks: tasks.map((t: any) => ({
      id: t.id,
      name: t.name,
      stage: m2o(t.stage_id),
      deadline: t.date_deadline || null,
      users: (t.user_ids || []).map((id: number) => users.get(id) || `User ${id}`),
      priority: String(t.priority || "0"),
      state: t.state || t.kanban_state || null,
      created: t.create_date || null,
      updated: t.write_date || null,
      stageUpdated: t.date_last_stage_update || null,
      partner: m2o(t.partner_id)?.name || null,
      tags: (t.tag_ids || []).map((id: number) => tags.get(id)).filter(Boolean),
      parent: m2o(t.parent_id)?.name || null,
      so: m2o(t.sale_order_id)?.name || null,
      // sub-task = tidak tampil di papan project Odoo (Odoo 17+: display_in_project=false)
      sub: t.display_in_project === false || (t.display_in_project === undefined && !!t.parent_id),
      url: `${ODOO_URL}/odoo/project/${PROJECT_ID}/tasks/${t.id}`,
    })),
  };
  cache = { at: Date.now(), body };
  return body;
}


/* ---------- Gambar di deskripsi / catatan Odoo ----------
   Gambar Odoo (/web/image/...) hanya bisa dibuka oleh user yang login Odoo, jadi di sini
   diambil memakai cookie/API key lalu disisipkan langsung ke HTML sebagai data:image. */
const IMG_MAX = 10, IMG_BYTES = 2_500_000, IMG_TOTAL = 9_000_000;
function toBase64(buf: Uint8Array) {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
async function fetchOdooImage(src: string): Promise<string | null> {
  const odooHost = new URL(ODOO_URL).host;
  let u: URL;
  try { u = new URL(src.replace(/&amp;/g, "&"), ODOO_URL + "/"); } catch { return null; }
  if (u.host !== odooHost) return null;                  // gambar luar dibiarkan apa adanya
  if (/^\/web\/image\//.test(u.pathname) && !u.searchParams.has("width")) u.searchParams.set("width", "1280");
  if (SESSION) {
    try {
      const r = await fetch(u.toString(), { headers: { Cookie: `session_id=${SESSION}` }, redirect: "manual" });
      const type = r.headers.get("content-type") || "";
      if (r.ok && type.startsWith("image/")) {
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf.length <= IMG_BYTES) return `data:${type.split(";")[0]};base64,${toBase64(buf)}`;
        return null;
      }
    } catch { /* coba lewat RPC */ }
  }
  const id = Number((/\/web\/(?:image|content)\/(\d+)/.exec(u.pathname) || [])[1] || u.searchParams.get("id") || 0);
  if (!id) return null;
  try {
    const [att] = await call("ir.attachment", "read", [[id], ["datas", "mimetype", "file_size"]]);
    if (att?.datas && String(att.mimetype || "").startsWith("image/") && (att.file_size || 0) <= IMG_BYTES) {
      return `data:${att.mimetype};base64,${att.datas}`;
    }
  } catch { /* tidak ada akses */ }
  return null;
}
async function inlineImages(htmls: string[]) {
  const srcs = new Set<string>();
  for (const h of htmls) for (const m of (h || "").matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)) {
    if (!/^data:/i.test(m[1])) srcs.add(m[1]);
  }
  const map = new Map<string, string>();
  let total = 0;
  for (const src of [...srcs].slice(0, IMG_MAX)) {
    const data = await fetchOdooImage(src);
    if (data && total + data.length <= IMG_TOTAL) { map.set(src, data); total += data.length; }
  }
  return (h: string) => (h || "").replace(/(<img\b[^>]*?\ssrc\s*=\s*["'])([^"']+)(["'])/gi,
    (all, a, src, b) => map.has(src) ? a + map.get(src) + b : (/^data:/i.test(src) ? all : a + "about:blank" + b + ' data-odoo-missing="1"'));
}

/* ---------- Rincian satu task (deskripsi, sub-task, catatan) ---------- */
async function loadTask(id: number) {
  const rows = await searchRead("project.task", [["id", "=", id], ["project_id", "=", PROJECT_ID]], [
    "name", "description", "stage_id", "date_deadline", "user_ids", "priority", "state", "kanban_state",
    "create_date", "write_date", "date_assign", "date_end", "partner_id", "tag_ids", "parent_id",
    "child_ids", "sale_order_id", "sale_line_id", "partner_phone", "email_from", "allocated_hours",
  ], { limit: 1 });
  if (!rows.length) throw new HttpError(404, "Task tidak ditemukan di project ini.", "not_found");
  const t = rows[0];
  const [users, tags] = await Promise.all([namesOf("res.users", t.user_ids || []), namesOf("project.tags", t.tag_ids || [])]);
  let children: unknown[] = [];
  if ((t.child_ids || []).length) {
    try {
      const ch = await searchRead("project.task", [["id", "in", t.child_ids]], ["name", "stage_id", "state", "date_deadline"], { limit: 50 });
      children = ch.map((c: any) => ({ id: c.id, name: c.name, stage: m2o(c.stage_id)?.name || null, state: c.state || null, deadline: c.date_deadline || null }));
    } catch { /* abaikan */ }
  }
  let notes: unknown[] = [];
  try {
    const msgs = await searchRead("mail.message", [["model", "=", "project.task"], ["res_id", "=", id], ["message_type", "in", ["comment", "email"]]],
      ["body", "author_id", "date", "subtype_id"], { order: "date desc", limit: 8 });
    notes = msgs.filter((m: any) => m.body && (String(m.body).replace(/<[^>]*>/g, "").trim() || /<img\b/i.test(m.body)))
      .map((m: any) => ({ author: m2o(m.author_id)?.name || "-", date: m.date, body: m.body }));
  } catch { /* hak akses pesan bisa berbeda; abaikan */ }
  // data Sales Order & pelanggan (untuk isi otomatis surat garansi)
  const soId = Array.isArray(t.sale_order_id) ? t.sale_order_id[0] : null;
  let order: any = null;
  if (soId) {
    try {
      const [so] = await searchRead("sale.order", [["id", "=", soId]],
        ["name", "partner_id", "date_order", "commitment_date", "client_order_ref"], { limit: 1 });
      const lines = await searchRead("sale.order.line", [["order_id", "=", soId], ["display_type", "=", false]],
        ["name", "product_uom_qty", "product_id"], { order: "sequence asc, id asc", limit: 60 });
      order = {
        name: so?.name || null, partner: m2o(so?.partner_id)?.name || null, partnerId: m2o(so?.partner_id)?.id || null,
        date: so?.date_order || null, commitment: so?.commitment_date || null, ref: so?.client_order_ref || null,
        lines: lines.map((l: any) => ({ name: String(l.name || m2o(l.product_id)?.name || "").trim(), qty: l.product_uom_qty || null })),
      };
    } catch { /* modul Sales bisa tidak terpasang / tidak ada akses */ }
  }
  let partnerInfo: any = null;
  const partnerId = order?.partnerId || (Array.isArray(t.partner_id) ? t.partner_id[0] : null);
  if (partnerId) {
    try {
      const [pt] = await searchRead("res.partner", [["id", "=", partnerId]], ["display_name", "phone", "mobile"], { limit: 1 });
      partnerInfo = pt || null;
    } catch { /* abaikan */ }
  }
  const fix = await inlineImages([t.description || "", ...notes.map((n: any) => n.body)]);
  notes = notes.map((n: any) => ({ ...n, body: fix(n.body) }));
  return {
    ok: true,
    task: {
      id: t.id, name: t.name, description: fix(t.description || ""),
      order, partnerPhone: t.partner_phone || partnerInfo?.mobile || partnerInfo?.phone || null,
      partnerFull: partnerInfo?.display_name || order?.partner || null,
      stage: m2o(t.stage_id)?.name || null, deadline: t.date_deadline || null,
      users: (t.user_ids || []).map((u: number) => users.get(u) || `User ${u}`),
      tags: (t.tag_ids || []).map((g: number) => tags.get(g)).filter(Boolean),
      priority: String(t.priority || "0"), state: t.state || t.kanban_state || null,
      created: t.create_date || null, updated: t.write_date || null, assigned: t.date_assign || null, ended: t.date_end || null,
      partner: m2o(t.partner_id)?.name || null, phone: t.partner_phone || null, email: t.email_from || null,
      parent: m2o(t.parent_id)?.name || null, so: m2o(t.sale_order_id)?.name || null, soLine: m2o(t.sale_line_id)?.name || null,
      hours: t.allocated_hours || null, children, notes,
    },
  };
}

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  const url = new URL(req.url);
  // cek cepat dari browser: .../functions/v1/odoo-tasks?ping=1
  if (url.searchParams.has("ping")) {
    return new Response(JSON.stringify({
      ok: true, pong: true, version: VERSION,
      config: { ODOO_URL: !!ODOO_URL, ODOO_SESSION: !!SESSION, ODOO_API_KEY: !!(API_KEY && DB && LOGIN), LAPORAN_PASSWORD: !!PASSWORD },
    }), { headers });
  }
  try {
    // permintaan dari halaman dikirim sebagai POST teks biasa (tanpa preflight CORS)
    let input: any = {};
    if (req.method === "POST") { try { input = JSON.parse(await req.text() || "{}"); } catch { input = {}; } }
    await requireAccess(req, typeof input.password === "string" ? input.password : "");
    const taskId = Number(input.task || url.searchParams.get("task") || 0);
    const body = taskId > 0 ? await loadTask(Math.floor(taskId)) : await loadBoard();
    return new Response(JSON.stringify(body), { headers });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, (e as Error).message || "Kesalahan tidak dikenal");
    if (err.code === "odoo_session") cachedUid = null;
    return new Response(JSON.stringify({ ok: false, code: err.code, error: err.message }), { status: err.status, headers });
  }
});
