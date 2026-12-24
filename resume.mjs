// Called by the resume builder when a student downloads or emails their finished resume.
// POST /api/resume  { action: "download"|"email", code, id, consent, name, email, position, industry, template, format, pdf }
import { store, env, json, programForCode, clip } from "../lib/common.mjs";

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const MAX_PDF_BASE64 = 4_000_000; // ~3 MB PDF
const MAX_EMAILS_PER_RESUME = 5;

export default async (req) => {
  if (req.method === "GET") return json({ ok: true, email: !!env("RESEND_API_KEY") });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }

  const program = programForCode(body.code);
  if (!program) return json({ error: "bad_code" }, 403);

  const id = String(body.id || "");
  if (!/^[a-z0-9-]{8,64}$/i.test(id)) return json({ error: "bad_id" }, 400);
  const action = body.action;
  if (action !== "download" && action !== "email") return json({ error: "bad_action" }, 400);

  // Decode and sanity-check the PDF (only needed to save a copy or to email it).
  let pdfB64 = String(body.pdf || "");
  if (pdfB64.length > MAX_PDF_BASE64) return json({ error: "too_large" }, 413);
  let pdfBytes = null;
  if (pdfB64) {
    pdfBytes = Buffer.from(pdfB64, "base64");
    if (pdfBytes.subarray(0, 5).toString() !== "%PDF-") return json({ error: "bad_pdf" }, 400);
  }

  const consent = body.consent === true;
  const email = clip(body.email, 200);
  if (action === "email") {
    if (!EMAIL_RE.test(email)) return json({ error: "bad_email" }, 400);
    if (!pdfBytes) return json({ error: "bad_pdf" }, 400);
  }

  const s = store();
  const key = `meta/${id}.json`;
  const prev = (await s.get(key, { type: "json" })) || null;
  const now = new Date().toISOString();

  if (action === "email" && (prev?.emailCount || 0) >= MAX_EMAILS_PER_RESUME)
    return json({ error: "email_limit" }, 429);

  const rec = {
    id,
    program,
    consent,
    createdAt: prev?.createdAt || now,
    updatedAt: now,
    position: clip(body.position, 120),
    industry: clip(body.industry, 80),
    template: clip(body.template, 30),
    downloads: (prev?.downloads || 0) + (action === "download" ? 1 : 0),
    formats: Array.from(new Set([...(prev?.formats || []), ...(action === "download" ? [clip(body.format, 10)] : [])])),
    emailCount: prev?.emailCount || 0,
    emailedAt: prev?.emailedAt || null,
    lastEmailError: null,
    // Personal details and the PDF are kept only when the student agreed.
    name: consent ? clip(body.name, 100) : "",
    email: consent ? email || prev?.email || clip(body.contactEmail, 200) : "",
    hasPdf: consent ? !!pdfBytes || !!prev?.hasPdf : false,
  };
  if (consent && pdfBytes) await s.set(`pdf/${id}.pdf`, pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength));
  if (!consent && prev?.hasPdf) await s.delete(`pdf/${id}.pdf`);

  let result = { ok: true };
  if (action === "email") {
    const sent = await sendEmail({ to: email, name: clip(body.name, 100), position: rec.position, pdfB64, filename: clip(body.filename, 80) || "Resume.pdf" });
    if (sent.ok) { rec.emailCount += 1; rec.emailedAt = now; result.emailed = true; }
    else { rec.lastEmailError = sent.error; result = { error: sent.error }; }
  }
  await s.setJSON(key, rec);
  return json(result, result.error ? (result.error === "email_busy" ? 429 : 502) : 200);
};

async function sendEmail({ to, name, position, pdfB64, filename }) {
  const apiKey = env("RESEND_API_KEY");
  if (!apiKey) return { ok: false, error: "email_not_configured" };
  const from = env("FROM_EMAIL", "GLS Employment Solutions <resumes@glsempsolutions.com>");
  const replyTo = env("REPLY_TO", "");
  const first = (name || "").split(" ")[0] || "there";
  const safe = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#2E3327;line-height:1.5">
    <p>Hi ${safe(first)},</p>
    <p>Congratulations on finishing your resume${position ? ` for <b>${safe(position)}</b>` : ""}! Your resume is attached as a PDF.</p>
    <p><b>Next steps:</b> save the attachment, tailor it for each job you apply to, and keep it updated as you grow.</p>
    <p>Good luck with your job search!<br>GLS Employment Solutions<br><i>Educate. Empower. Employ.</i></p></div>`;
  const text = `Hi ${first},\n\nCongratulations on finishing your resume${position ? ` for ${position}` : ""}! Your resume is attached as a PDF.\n\nGood luck with your job search!\nGLS Employment Solutions`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [to], subject: "Your resume from GLS Employment Solutions", html, text,
        ...(replyTo ? { reply_to: replyTo } : {}),
        attachments: [{ filename: filename.endsWith(".pdf") ? filename : filename + ".pdf", content: pdfB64 }],
      }),
    });
    if (r.ok) return { ok: true };
    return { ok: false, error: r.status === 429 ? "email_busy" : "email_failed" };
  } catch {
    return { ok: false, error: "email_failed" };
  }
}

export const config = { path: "/api/resume" };
