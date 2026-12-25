export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Health check / future API routes
    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        site: "mmduet.com",
        timestamp: new Date().toISOString(),
      });
    }

    // Fallback to static assets in ./public
    return env.ASSETS.fetch(request);
  },
};
