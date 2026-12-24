// Runs once a day: removes saved resumes older than 2 years.
import { store, listRecords, deleteRecord, RETENTION_DAYS } from "../lib/common.mjs";

export default async () => {
  const s = store();
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const old = (await listRecords(s)).filter((r) => Date.parse(r.createdAt) < cutoff);
  for (const r of old) await deleteRecord(s, r.id);
  return new Response(JSON.stringify({ deleted: old.length }), { headers: { "content-type": "application/json" } });
};

export const config = { schedule: "@daily" };
