const CATALOG_KV_KEY = "catalog";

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

    // Fallback to static assets in ./public
    return env.ASSETS.fetch(request);
  },
};
