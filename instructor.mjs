// Private data for the instructor dashboard. Every request must carry the instructor password.
// GET  /api/instructor?action=list           -> all records
// GET  /api/instructor?action=pdf&id=...     -> one saved resume PDF
// POST /api/instructor?action=delete  {ids}  -> delete records and their PDFs
import { store, json, checkInstructor, listRecords, deleteRecord, accessCodes } from "../lib/common.mjs";

export default async (req) => {
  const auth = checkInstructor(req);
  if (auth === "not_configured") return json({ error: "not_configured" }, 503);
  if (auth !== "ok") {
    await new Promise((r) => setTimeout(r, 800)); // slow down password guessing
    return json({ error: "denied" }, 401);
  }
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "list";
  const s = store();

  if (action === "list" && req.method === "GET") {
    const records = await listRecords(s);
    records.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return json({ records, programs: Array.from(new Set(Object.values(accessCodes()))) });
  }

  if (action === "pdf" && req.method === "GET") {
    const id = url.searchParams.get("id") || "";
    if (!/^[a-z0-9-]{8,64}$/i.test(id)) return json({ error: "bad_id" }, 400);
    const data = await s.get(`pdf/${id}.pdf`, { type: "arrayBuffer" });
    if (!data) return json({ error: "not_found" }, 404);
    return new Response(data, { headers: { "content-type": "application/pdf", "cache-control": "no-store" } });
  }

  if (action === "delete" && req.method === "POST") {
    let body = {};
    try { body = await req.json(); } catch {}
    const ids = (Array.isArray(body.ids) ? body.ids : []).filter((x) => /^[a-z0-9-]{8,64}$/i.test(String(x))).slice(0, 1000);
    for (const id of ids) await deleteRecord(s, id);
    return json({ ok: true, deleted: ids.length });
  }

  return json({ error: "bad_action" }, 400);
};

export const config = { path: "/api/instructor" };
