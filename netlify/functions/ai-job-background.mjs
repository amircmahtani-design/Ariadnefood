// Long AI jobs (the weekly plans) run here: background functions get up to 15 minutes, where a normal
// request is cut off after about 10 seconds, which is what left the plan half-written.
// The API route stores the prompt as "aijob:<id>"; this writes the answer back to the same key for the app to collect.
import { getStore } from "@netlify/blobs";
import { requestAI } from "../lib/ai.mjs";

export default async (req) => {
  const store = getStore({ name: "ari-meals", consistency: "strong" });
  let id = "";
  try { id = String((await req.json()).id || ""); } catch {}
  if (!/^[a-z0-9]{6,40}$/.test(id)) return;
  const job = await store.get("aijob:" + id, { type: "json" });
  if (!job || job.status !== "queued") return;
  await store.setJSON("aijob:" + id, { status: "running", at: job.at, started: Date.now() });
  try {
    const r = await requestAI({ system: job.system, content: job.content, maxTokens: job.maxTokens, stream: false });
    if (r.error) throw new Error(r.detail || r.error);
    const msg = await r.upstream.json();
    const text = (msg.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    if (!text) throw new Error("Empty answer (" + (msg.stop_reason || "no stop reason") + ")");
    await store.setJSON("aijob:" + id, { status: "done", at: job.at, text, model: r.model, stop: msg.stop_reason || null });
  } catch (e) {
    console.log("AI job failed", id, String(e?.message || e).slice(0, 300));
    await store.setJSON("aijob:" + id, { status: "failed", at: job.at, error: String(e?.message || e).slice(0, 300) });
  }
};
