# mmduet.com — Neon Mini-Arcade

A lightweight, zero-build HTML + CSS + ES Module JavaScript arcade website hosted on **Cloudflare Workers with Static Assets**.

- **Catalog (`/`):** Game directory loaded from Cloudflare KV (`mmduet_game`, key `catalog`) behind a splash loading screen, plus persisted arcade stats.
- **Dedicated Game Pages (`/games/*`):** Each game has its own standalone HTML page (with Google Tag Manager / Analytics enabled) and self-contained JS module sharing common utilities from `public/lib/`.

## Games

1. **Lightning Clash** (`/games/lightning-clash`) — Fast-paced neon air-hockey duel (2-player local keyboard or vs. AI), first to 5 wins.
2. **Twin Dash** (`/games/twin-dash`) — Dual-lane reflex runner (Duo Sync or Solo Both mode) with rising speed and best-score tracking.
3. **Memory Sparks** (`/games/memory-sparks`) — Family-friendly 4×4 glowing tile-matching puzzle with move counter, timer, and star rating.

## Project Structure

```text
mmduet/
├── wrangler.jsonc                 # Cloudflare Worker + Static Assets + KV + R2 + D1 + Workers AI config
├── package.json                   # Local dev & deploy scripts (wrangler)
├── migrations/
│   └── 0001_init.sql              # Cloudflare D1 schema (`users`, `sessions`)
├── src/
│   ├── worker.js                  # Cloudflare Worker API (auth, catalog, versioning, AI prompts)
│   ├── auth.js                    # D1 user registration, PBKDF2 hashing, sessions & role checks
│   └── agent.js                   # MMDUET AI Game Agent (Workers AI + JS-only guardrails + R2/KV versioning)
└── public/                        # Static assets served directly from Cloudflare's edge
    ├── index.html                 # Catalog page with splash loader + scoreboard
    ├── app.js                     # Fetches /api/catalog from KV & manages splash loader
    ├── styles.css                 # Shared responsive dark neon theme
    ├── account.html               # Sign In / Register / Profile (+ Admin role management)
    ├── account.js
    ├── pro.html                   # Become a Pro User page
    ├── lib/                       # Shared modules used across catalog & games
    │   ├── analytics.js           # GTM / GA4 event helper
    │   ├── auth.js                # Frontend session & auth client
    │   ├── canvas.js              # Neon theme palette, roundRect, glow & pointer mapping
    │   ├── game-loader.js         # Loads repo head or selected R2 version JS dynamically
    │   ├── input.js               # Scoped keyboard & hold-button pointer helpers
    │   ├── loop.js                # Clamped-dt rAF loop + ScreenShake helper
    │   ├── particles.js           # Reusable ParticleSystem
    │   ├── prompt-box.js          # Shared game-improvement prompt box (POST /api/game-prompt)
    │   ├── sfx.js                 # Web Audio API synth SFX (persists mute preference)
    │   ├── shell.js               # Shared ambient sparks, topbar, footer & game workspace chrome
    │   ├── stats.js               # Cross-page persisted arcade stats (localStorage)
    │   ├── utils.js               # clamp, randRange, shuffle, formatTime, version URL helpers
    │   └── version-tree.js        # Right-panel interactive R2 version tree
    ├── games/                     # One HTML + JS module pair per game
    │   ├── lightning-clash.html
    │   ├── lightning-clash.js
    │   ├── twin-dash.html
    │   ├── twin-dash.js
    │   ├── memory-sparks.html
    │   └── memory-sparks.js
    └── assets/
        ├── logo.svg               # Official mmduet sticker SVG logo (favicon)
        ├── logo.jpg               # Open Graph share image
        └── splash.gif             # Full-screen intro splash animation
```

## Local Development

```bash
npm install
npm run dev
```

This starts a local Cloudflare Worker preview server via Wrangler (typically at `http://localhost:8787`):

- Catalog: `http://127.0.0.1:8787/`
- Catalog API (Cloudflare KV): `http://127.0.0.1:8787/api/catalog`
- Game AI Agent API (Workers AI + R2 `mmduet-game` + KV version trees): `POST http://127.0.0.1:8787/api/game-prompt`
- Version tree API (stored in KV `mmduet_game` under key `<gameId>`): `GET http://127.0.0.1:8787/api/game-tree?gameId=clash`
- Versioned game JS (from R2): `GET http://127.0.0.1:8787/r2-games/lightning-clash.js?gameId=clash&v=<versionId>`
- Latest R2 snapshot pointer: `GET http://127.0.0.1:8787/api/game-versions?gameId=clash`
- Lightning Clash: `http://127.0.0.1:8787/games/lightning-clash`
- Twin Dash: `http://127.0.0.1:8787/games/twin-dash`
- Memory Sparks: `http://127.0.0.1:8787/games/memory-sparks`
- Worker health endpoint: `http://127.0.0.1:8787/api/health`

### Updating the Game Catalog in Cloudflare KV

Manage the `catalog` key directly in the `mmduet_game` KV namespace via the Cloudflare Dashboard or Wrangler CLI (`wrangler kv key put catalog --binding mmduet_game ... --remote`).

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
