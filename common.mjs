// Shared helpers for the GLS Resume Builder functions.
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const RETENTION_DAYS = 730; // keep saved resumes 2 years

export function store() {
  // Tests swap in an in-memory store; on Netlify this is the site's private Blobs storage.
  return globalThis.__TEST_STORE || getStore({ name: "gls-resumes", consistency: "strong" });
}

export function env(name, fallback = "") {
  const v = globalThis.Netlify?.env?.get?.(name) ?? process.env[name];
  return v === undefined || v === null || v === "" ? fallback : String(v);
}

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

// ACCESS_CODES looks like:  GLS3030=GLS Workshops; JOBCORPS2027=Cincinnati Job Corps
export function accessCodes() {
  const out = {};
  env("ACCESS_CODES", "GLS3030=GLS Workshops")
    .split(/[;\n]/)
    .forEach((pair) => {
      const [code, ...rest] = pair.split("=");
      if (code && code.trim()) out[code.trim().toUpperCase()] = rest.join("=").trim() || "General";
    });
  return out;
}
export function programForCode(code) {
  return accessCodes()[String(code || "").trim().toUpperCase()] || null;
}

export function clip(v, n) {
  return String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
}

export function checkInstructor(req) {
  const want = env("INSTRUCTOR_PASSWORD");
  if (!want) return "not_configured";
  const got = req.headers.get("x-instructor-key") || "";
  const a = createHash("sha256").update(got).digest();
  const b = createHash("sha256").update(want).digest();
  return timingSafeEqual(a, b) ? "ok" : "denied";
}

export async function listRecords(s) {
  const { blobs } = await s.list({ prefix: "meta/" });
  const out = [];
  for (let i = 0; i < blobs.length; i += 50) {
    const batch = await Promise.all(blobs.slice(i, i + 50).map((b) => s.get(b.key, { type: "json" })));
    batch.forEach((r) => r && out.push(r));
  }
  return out;
}

export async function deleteRecord(s, id) {
  await s.delete(`meta/${id}.json`);
  await s.delete(`pdf/${id}.pdf`);
}
