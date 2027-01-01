import { sfx } from "./lib/sfx.js";
import { getStats } from "./lib/stats.js";
import { initPageShell } from "./lib/shell.js";
import { trackEvent } from "./lib/analytics.js";

const MIN_SPLASH_MS = 900;

function renderStats() {
  const stats = getStats();
  const statCyan = document.getElementById("stat-cyan");
  const statPink = document.getElementById("stat-pink");
  const statDash = document.getElementById("stat-dash");
  if (statCyan) statCyan.textContent = String(stats.cyanWins);
  if (statPink) statPink.textContent = String(stats.pinkWins);
  if (statDash) statDash.textContent = String(stats.bestDash);
}

function renderCatalog(games) {
  const grid = document.getElementById("game-grid");
  if (!grid) return;

  grid.setAttribute("aria-busy", "false");

  if (!games.length) {
    grid.innerHTML = `
      <div class="catalog-error">
        <h3>No games found</h3>
        <p>The game catalog in Cloudflare KV is currently empty.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = games
    .map((game) => {
      const pillsHtml = (game.pills || [])
        .map((p) => `<span class="pill pill-${p.tone}">${p.label}</span>`)
        .join("");

      return `
        <article class="game-card card-${game.accent || "cyan"}" data-game="${game.id}">
          <div class="card-glow"></div>
          <div class="card-icon-wrap">${game.iconSvg || ""}</div>
          <div class="card-body">
            <div class="card-meta">${pillsHtml}</div>
            <h3>${game.title}</h3>
            <p>${game.description}</p>
          </div>
          <a href="${game.href}" class="btn-card">${game.ctaLabel || `Play ${game.title}`}</a>
        </article>
      `;
    })
    .join("");
}

function renderCatalogError(message, onRetry) {
  const grid = document.getElementById("game-grid");
  if (!grid) return;
  grid.setAttribute("aria-busy", "false");
  grid.innerHTML = `
    <div class="catalog-error">
      <h3>Couldn't load game catalog</h3>
      <p>${message}</p>
      <button type="button" class="btn-primary btn-sm" id="btn-retry-catalog">Retry</button>
    </div>
  `;
  const retryBtn = document.getElementById("btn-retry-catalog");
  if (retryBtn) retryBtn.addEventListener("click", onRetry);
}

async function fetchCatalogFromKV() {
  const res = await fetch("/api/catalog", {
    headers: { Accept: "application/json" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(data.games)) {
    throw new Error(data.error || `Catalog request failed (${res.status})`);
  }
  return data.games;
}

function initCatalogLoader() {
  const splashScreen = document.getElementById("splash-screen");
  const loadingText = document.getElementById("splash-loading-text");
  const skipHint = document.getElementById("splash-skip");

  let catalogLoaded = false;
  let skipRequested = false;
  let minTimerDone = false;

  function hideSplash() {
    if (!splashScreen) return;
    splashScreen.classList.add("splash-hidden");
  }

  function showSplash() {
    if (!splashScreen) return;
    splashScreen.classList.remove("splash-hidden");
  }

  function tryFinishSplash() {
    if (!catalogLoaded) return;
    if (skipRequested || minTimerDone) {
      hideSplash();
    }
  }

  function requestSkip() {
    sfx.unlock();
    skipRequested = true;
    if (catalogLoaded) {
      hideSplash();
    } else if (skipHint) {
      skipHint.textContent = "Finishing catalog load...";
    }
  }

  if (splashScreen) {
    splashScreen.addEventListener("click", requestSkip);
    splashScreen.addEventListener("keydown", (e) => {
      if (e.code === "Space" || e.code === "Enter" || e.code === "Escape") {
        e.preventDefault();
        requestSkip();
      }
    });
  }

  async function load() {
    catalogLoaded = false;
    skipRequested = false;
    minTimerDone = false;

    const grid = document.getElementById("game-grid");
    if (grid) grid.setAttribute("aria-busy", "true");
    if (loadingText) loadingText.textContent = "Loading game catalog...";
    if (skipHint) skipHint.textContent = "Click or tap to skip once ready";
    showSplash();

    setTimeout(() => {
      minTimerDone = true;
      tryFinishSplash();
    }, MIN_SPLASH_MS);

    try {
      const games = await fetchCatalogFromKV();
      renderCatalog(games);
      trackEvent("catalog_loaded", { game_count: games.length, source: "kv" });
      if (loadingText) loadingText.textContent = "Catalog ready!";
    } catch (err) {
      renderCatalogError(err.message || "Unexpected error loading games.", load);
    } finally {
      catalogLoaded = true;
      tryFinishSplash();
    }
  }

  load();
}

initPageShell({ navLabel: "Arcade", navHref: "/" });
renderStats();
window.addEventListener("pageshow", renderStats);
initCatalogLoader();
