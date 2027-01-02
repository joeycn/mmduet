const CATALOG_KV_KEY = "catalog";
const MAX_PROMPT_LENGTH = 2000;

/**
 * Relay a user's game-improvement prompt to the backend agent and return its reply.
 * Currently returns "OK" as a placeholder until the agent backend is connected.
 */
async function relayPromptToAgent({ gameId, prompt, history }, env) {
  // TODO: Replace stub with real agent call, e.g.:
  // const res = await fetch(env.AGENT_URL, {
  //   method: "POST",
  //   headers: { "Content-Type": "application/json" },
  //   body: JSON.stringify({ gameId, prompt, history }),
  // });
  // const data = await res.json();
  // return data.reply;
  void gameId;
  void prompt;
  void history;
  void env;
  return "OK";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        site: "mmduet.com",
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === "/api/catalog" && request.method === "GET") {
      try {
        const raw = await env.mmduet_game.get(CATALOG_KV_KEY, "json");
        const games = Array.isArray(raw) ? raw : Array.isArray(raw?.games) ? raw.games : null;

        if (!games) {
          return Response.json(
            { error: "Game catalog not found in KV namespace 'mmduet_game' (key: 'catalog')." },
            { status: 404, headers: { "Cache-Control": "no-store" } }
          );
        }

        return Response.json(
          { games, source: "kv" },
          { headers: { "Cache-Control": "no-cache" } }
        );
      } catch (err) {
        return Response.json(
          { error: "Failed to load game catalog from KV.", detail: String(err?.message || err) },
          { status: 500, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    if (url.pathname === "/api/game-prompt") {
      if (request.method !== "POST") {
        return Response.json(
          { error: "Method not allowed. Use POST." },
          { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } }
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json(
          { error: "Invalid JSON body." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
      const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";

      if (!gameId) {
        return Response.json(
          { error: "Missing 'gameId'." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (!prompt) {
        return Response.json(
          { error: "Please enter a prompt." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (prompt.length > MAX_PROMPT_LENGTH) {
        return Response.json(
          { error: `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer.` },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const history = Array.isArray(body?.history) ? body.history : [];

      try {
        const reply = await relayPromptToAgent({ gameId, prompt, history }, env);
        return Response.json(
          { ok: true, gameId, reply },
          { headers: { "Cache-Control": "no-store" } }
        );
      } catch (err) {
        return Response.json(
          { error: "Failed to relay prompt to agent.", detail: String(err?.message || err) },
          { status: 502, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // Fallback to static assets in ./public
    return env.ASSETS.fetch(request);
  },
};
