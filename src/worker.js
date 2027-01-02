import {
  runGameImprovementAgent,
  getGameVersionTree,
  getVersionJsFromR2,
} from "./agent.js";

const CATALOG_KV_KEY = "catalog";
const MAX_PROMPT_LENGTH = 2000;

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

    // Serve versioned game JS directly from R2 at /r2-games/<file>.js?gameId=<id>&v=<versionId>
    // (same depth as /games/<file>.js so relative imports like ../lib/sfx.js resolve cleanly)
    if (url.pathname.startsWith("/r2-games/") && request.method === "GET") {
      const fileName = url.pathname.slice("/r2-games/".length);
      const gameId = (url.searchParams.get("gameId") || "").trim();
      const versionId = (url.searchParams.get("v") || "").trim();

      if (!/^[a-z0-9-]+\.js$/.test(fileName) || !/^[a-z0-9-]+$/.test(gameId) || !versionId) {
        return new Response("// Invalid versioned game script request\n", {
          status: 400,
          headers: { "Content-Type": "application/javascript; charset=utf-8" },
        });
      }

      try {
        const source = await getVersionJsFromR2({ gameId, versionId, fileName, env });
        if (source === null) {
          return new Response("// Game version not found in R2\n", {
            status: 404,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });
        }

        return new Response(source, {
          status: 200,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        });
      } catch (err) {
        return new Response(`// Error loading version from R2: ${String(err?.message || err)}\n`, {
          status: 500,
          headers: { "Content-Type": "application/javascript; charset=utf-8" },
        });
      }
    }

    if (url.pathname === "/api/game-tree" && request.method === "GET") {
      const gameId = (url.searchParams.get("gameId") || "").trim();
      if (!/^[a-z0-9-]+$/.test(gameId)) {
        return Response.json(
          { error: "Missing or invalid 'gameId' query parameter." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      try {
        const tree = await getGameVersionTree(gameId, env);
        if (!tree) {
          return Response.json(
            { error: `Game "${gameId}" is not registered.` },
            { status: 404, headers: { "Cache-Control": "no-store" } }
          );
        }
        return Response.json(
          { ok: true, tree },
          { headers: { "Cache-Control": "no-store" } }
        );
      } catch (err) {
        return Response.json(
          { error: "Failed to load version tree from R2.", detail: String(err?.message || err) },
          { status: 500, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    if (url.pathname === "/api/game-versions" && request.method === "GET") {
      const gameId = (url.searchParams.get("gameId") || "").trim();
      if (!/^[a-z0-9-]+$/.test(gameId)) {
        return Response.json(
          { error: "Missing or invalid 'gameId' query parameter." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      try {
        const latestObj = await env.GAME_BUCKET.get(`games/${gameId}/latest.json`);
        if (!latestObj) {
          return Response.json(
            { ok: true, gameId, latest: null },
            { headers: { "Cache-Control": "no-store" } }
          );
        }
        const latest = await latestObj.json();
        return Response.json(
          { ok: true, gameId, latest },
          { headers: { "Cache-Control": "no-store" } }
        );
      } catch (err) {
        return Response.json(
          { error: "Failed to read game versions from R2.", detail: String(err?.message || err) },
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
      const baseVersionId =
        typeof body?.baseVersionId === "string" && body.baseVersionId.trim()
          ? body.baseVersionId.trim()
          : "head";
      const targetVersionId =
        typeof body?.targetVersionId === "string" && body.targetVersionId.trim()
          ? body.targetVersionId.trim()
          : null;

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
        const result = await runGameImprovementAgent({
          gameId,
          prompt,
          baseVersionId,
          targetVersionId,
          history,
          requestUrl: request.url,
          env,
        });
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (err) {
        return Response.json(
          { error: "Failed to process game improvement request.", detail: String(err?.message || err) },
          { status: 502, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // Fallback to static assets in ./public
    return env.ASSETS.fetch(request);
  },
};
