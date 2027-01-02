import {
  runGameImprovementAgent,
  getGameVersionTree,
  getVersionJsFromR2,
} from "./agent.js";
import {
  canUseAI,
  getSessionUser,
  registerUser,
  loginUser,
  logoutUser,
  listUsers,
  updateUserRole,
} from "./auth.js";

const CATALOG_KV_KEY = "catalog";
const MAX_PROMPT_LENGTH = 2000;

function jsonNoStore(data, status = 200, extraHeaders = {}) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });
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

    /* ==================== AUTH ENDPOINTS (D1) ==================== */
    if (url.pathname === "/api/auth/me" && request.method === "GET") {
      try {
        const user = await getSessionUser(request, env);
        return jsonNoStore({ ok: true, user });
      } catch (err) {
        return jsonNoStore({ error: "Failed to check session.", detail: String(err?.message || err) }, 500);
      }
    }

    if (url.pathname === "/api/auth/register" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonNoStore({ error: "Invalid JSON body." }, 400);
      }

      try {
        const result = await registerUser({
          username: body?.username,
          email: body?.email,
          password: body?.password,
          requestUrl: request.url,
          env,
        });
        if (!result.ok) {
          return jsonNoStore({ error: result.error }, result.status);
        }
        return jsonNoStore({ ok: true, user: result.user }, result.status, {
          "Set-Cookie": result.setCookie,
        });
      } catch (err) {
        return jsonNoStore({ error: "Registration failed.", detail: String(err?.message || err) }, 500);
      }
    }

    if (url.pathname === "/api/auth/login" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonNoStore({ error: "Invalid JSON body." }, 400);
      }

      try {
        const result = await loginUser({
          username: body?.username,
          password: body?.password,
          requestUrl: request.url,
          env,
        });
        if (!result.ok) {
          return jsonNoStore({ error: result.error }, result.status);
        }
        return jsonNoStore({ ok: true, user: result.user }, 200, {
          "Set-Cookie": result.setCookie,
        });
      } catch (err) {
        return jsonNoStore({ error: "Sign in failed.", detail: String(err?.message || err) }, 500);
      }
    }

    if (url.pathname === "/api/auth/logout" && request.method === "POST") {
      try {
        const clearCookie = await logoutUser(request, env);
        return jsonNoStore({ ok: true }, 200, { "Set-Cookie": clearCookie });
      } catch (err) {
        return jsonNoStore({ error: "Logout failed.", detail: String(err?.message || err) }, 500);
      }
    }

    /* ==================== ADMIN USER MANAGEMENT ==================== */
    if (url.pathname === "/api/admin/users" && request.method === "GET") {
      const user = await getSessionUser(request, env);
      if (!user || user.role !== "admin") {
        return jsonNoStore({ error: "Admin access required." }, user ? 403 : 401);
      }
      try {
        const users = await listUsers(env);
        return jsonNoStore({ ok: true, users });
      } catch (err) {
        return jsonNoStore({ error: "Failed to list users.", detail: String(err?.message || err) }, 500);
      }
    }

    if (url.pathname === "/api/admin/users/role" && request.method === "POST") {
      const user = await getSessionUser(request, env);
      if (!user || user.role !== "admin") {
        return jsonNoStore({ error: "Admin access required." }, user ? 403 : 401);
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonNoStore({ error: "Invalid JSON body." }, 400);
      }
      try {
        const result = await updateUserRole({
          username: body?.username,
          role: body?.role,
          env,
        });
        if (!result.ok) return jsonNoStore({ error: result.error }, result.status);
        return jsonNoStore({ ok: true, user: result.user });
      } catch (err) {
        return jsonNoStore({ error: "Failed to update user role.", detail: String(err?.message || err) }, 500);
      }
    }

    /* ==================== CATALOG & VERSIONING ==================== */
    if (url.pathname === "/api/catalog" && request.method === "GET") {
      try {
        const raw = await env.mmduet_game.get(CATALOG_KV_KEY, "json");
        const games = Array.isArray(raw) ? raw : Array.isArray(raw?.games) ? raw.games : null;

        if (!games) {
          return jsonNoStore(
            { error: "Game catalog not found in KV namespace 'mmduet_game' (key: 'catalog')." },
            404
          );
        }

        return Response.json(
          { games, source: "kv" },
          { headers: { "Cache-Control": "no-cache" } }
        );
      } catch (err) {
        return jsonNoStore(
          { error: "Failed to load game catalog from KV.", detail: String(err?.message || err) },
          500
        );
      }
    }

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
        return jsonNoStore({ error: "Missing or invalid 'gameId' query parameter." }, 400);
      }

      try {
        const tree = await getGameVersionTree(gameId, env);
        if (!tree) {
          return jsonNoStore({ error: `Game "${gameId}" is not registered.` }, 404);
        }
        return jsonNoStore({ ok: true, tree });
      } catch (err) {
        return jsonNoStore(
          { error: "Failed to load version tree from KV.", detail: String(err?.message || err) },
          500
        );
      }
    }

    if (url.pathname === "/api/game-versions" && request.method === "GET") {
      const gameId = (url.searchParams.get("gameId") || "").trim();
      if (!/^[a-z0-9-]+$/.test(gameId)) {
        return jsonNoStore({ error: "Missing or invalid 'gameId' query parameter." }, 400);
      }

      try {
        const latestObj = await env.GAME_BUCKET.get(`games/${gameId}/latest.json`);
        if (!latestObj) {
          return jsonNoStore({ ok: true, gameId, latest: null });
        }
        const latest = await latestObj.json();
        return jsonNoStore({ ok: true, gameId, latest });
      } catch (err) {
        return jsonNoStore(
          { error: "Failed to read game versions from R2.", detail: String(err?.message || err) },
          500
        );
      }
    }

    /* ==================== AI GAME IMPROVEMENT (PRO / ADMIN ONLY) ==================== */
    if (url.pathname === "/api/game-prompt") {
      if (request.method !== "POST") {
        return jsonNoStore({ error: "Method not allowed. Use POST." }, 405, { Allow: "POST" });
      }

      const user = await getSessionUser(request, env);
      if (!user) {
        return jsonNoStore(
          {
            error: "Sign in with a Pro or Admin account to use AI game improvements.",
            code: "AUTH_REQUIRED",
          },
          401
        );
      }

      if (!canUseAI(user)) {
        return jsonNoStore(
          {
            error: "Only Pro or Admin users can use AI prompts for game improvements.",
            code: "PRO_REQUIRED",
          },
          403
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonNoStore({ error: "Invalid JSON body." }, 400);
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
      const editMode = body?.editMode === "modify_existing" ? "modify_existing" : "create_new";
      const expectedRevision =
        body?.expectedRevision !== null && body?.expectedRevision !== undefined
          ? Number(body.expectedRevision)
          : null;

      if (!gameId) return jsonNoStore({ error: "Missing 'gameId'." }, 400);
      if (!prompt) return jsonNoStore({ error: "Please enter a prompt." }, 400);
      if (prompt.length > MAX_PROMPT_LENGTH) {
        return jsonNoStore({ error: `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer.` }, 400);
      }

      const history = Array.isArray(body?.history) ? body.history : [];

      try {
        const result = await runGameImprovementAgent({
          gameId,
          prompt,
          user,
          baseVersionId,
          targetVersionId,
          editMode,
          expectedRevision: Number.isFinite(expectedRevision) ? expectedRevision : null,
          history,
          requestUrl: request.url,
          env,
        });
        return jsonNoStore(result, result.ok === false ? 403 : 200);
      } catch (err) {
        return jsonNoStore(
          { error: "Failed to process game improvement request.", detail: String(err?.message || err) },
          502
        );
      }
    }

    // Fallback to static assets in ./public
    return env.ASSETS.fetch(request);
  },
};
