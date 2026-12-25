# mmduet.com — Neon Mini-Arcade

A lightweight, zero-build HTML + CSS + JavaScript arcade website hosted on **Cloudflare Workers with Static Assets**, featuring an animated sticker logo intro and three playable neon arcade games:

1. **Lightning Clash** — Fast-paced neon air-hockey duel (2-player local keyboard or vs. AI), first to 5 wins.
2. **Twin Dash** — Dual-lane reflex runner (Duo Sync or Solo Both mode) with rising speed and best-score tracking.
3. **Memory Sparks** — Family-friendly 4×4 glowing tile-matching puzzle with move counter, timer, and star rating.

## Project Structure

```text
mmduet/
├── wrangler.jsonc       # Cloudflare Worker + Static Assets configuration
├── package.json         # Local dev & deploy scripts (wrangler)
├── src/
│   └── worker.js        # Cloudflare Worker entrypoint (/api/* + static fallback)
└── public/              # Static assets served directly from Cloudflare's edge
    ├── index.html       # Landing page, animated SVG logo, and mini-arcade shell
    ├── styles.css       # Responsive dark neon theme and intro clash animations
    ├── app.js           # Web Audio API synth SFX, particle sparks, intro timeline, router
    ├── games.js         # Lightning Clash, Twin Dash, and Memory Sparks game engines
    └── assets/
        ├── logo.svg     # Official mmduet sticker SVG logo (favicon)
        ├── logo.jpg     # Open Graph share image
        └── splash.gif   # Full-screen intro splash animation
```

## Local Development

```bash
npm install
npm run dev
```

This starts a local Cloudflare Worker preview server via Wrangler (typically at `http://localhost:8787`).

- Static site: `http://localhost:8787/`
- Worker health endpoint: `http://localhost:8787/api/health`

## Deploy via Cloudflare Workers Git Integration

1. Push this repository to GitHub (`https://github.com/joeycn/mmduet`).
2. In the **Cloudflare Dashboard**, go to **Workers & Pages** → **Create** → **Import a repository**.
3. Select `joeycn/mmduet` and configure:
   - **Project / Worker name**: `mmduet`
   - **Build command**: *(leave blank — zero-build)*
   - **Deploy command**: `npx wrangler deploy`
   - **Production branch**: `main`
4. Click **Create and deploy**.

### Connect Custom Domain (`mmduet.com`)

1. Open the `mmduet` Worker → **Settings** → **Domains & Routes** → **Add** → **Custom Domain**.
2. Enter `mmduet.com` (and optionally `www.mmduet.com`).
3. Confirm DNS setup and wait for the SSL certificate to become **Active**.
