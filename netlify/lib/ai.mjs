// One place that talks to the AI model, used by the live (streaming) route and the background job.
// Models get retired over time: try the configured one, then current ones, so the weekly plan never stalls on a model change.
// Newer models think before answering and can spend every token on it: ask for no thinking. Models spell that
// differently (Sonnet 5.5 wants "between_tools", older ones "disabled"), so try each, and only as a last resort
// ask with the model's default thinking, with more room.
export async function requestAI({ system, content, maxTokens, stream }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { error: "AI isn't switched on for this site yet.", status: 503 };
  const base = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
  const models = [...new Set([process.env.AI_MODEL, "claude-sonnet-5-5", "claude-sonnet-5", "claude-opus-4-8", "claude-sonnet-4-5"].filter(Boolean))];
  let last = "no response";
  for (const model of models) {
    for (const think of [{ type: "disabled" }, { type: "between_tools" }, null]) {
      const req = { model, max_tokens: think ? maxTokens : maxTokens * 3, stream: !!stream, system, messages: [{ role: "user", content }] };
      if (think) req.thinking = think;
      const upstream = await fetch(`${base}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(req),
      }).catch(() => null);
      if (upstream?.ok && (!stream || upstream.body)) return { upstream, model };
      const t = upstream ? await upstream.text().catch(() => "") : "no response";
      last = `${model} ${upstream?.status || ""} ${t.slice(0, 200)}`;
      console.log("AI error", model, think ? "thinking:" + think.type : "default", upstream?.status, t.slice(0, 300));
      if (upstream?.status !== 400) break; // only a rejected setting is worth retrying on the same model
    }
  }
  return { error: "The AI didn't answer. Try again in a minute.", status: 502, detail: last };
}
