import { sfx } from "./lib/sfx.js";
import { getStats } from "./lib/stats.js";
import { initPageShell } from "./lib/shell.js";
import { GAMES_CATALOG } from "./games/catalog.js";

const SPLASH_SESSION_KEY = "mmduet_splash_seen";

function initSplash() {
  const splashScreen = document.getElementById("splash-screen");
  if (!splashScreen) return;

  let alreadySeen = false;
  try {
    alreadySeen = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
  } catch {
    alreadySeen = false;
  }

  if (alreadySeen) return;

  let splashTimer = null;

  function hideSplash() {
    clearTimeout(splashTimer);
    splashTimer = null;
    splashScreen.classList.add("splash-hidden");
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }

  splashScreen.classList.remove("splash-hidden");
  splashTimer = setTimeout(hideSplash, 3200);

  splashScreen.addEventListener("click", () => {
    sfx.unlock();
    hideSplash();
  });

  splashScreen.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.code === "Enter" || e.code === "Escape") {
      e.preventDefault();
      hideSplash();
    }
  });
}

function renderCatalog() {
  const grid = document.getElementById("game-grid");
  if (!grid) return;

  grid.innerHTML = GAMES_CATALOG.map((game) => {
    const pillsHtml = game.pills
      .map((p) => `<span class="pill pill-${p.tone}">${p.label}</span>`)
      .join("");

    return `
      <article class="game-card card-${game.accent}" data-game="${game.id}">
        <div class="card-glow"></div>
        <div class="card-icon-wrap">${game.iconSvg}</div>
        <div class="card-body">
          <div class="card-meta">${pillsHtml}</div>
          <h3>${game.title}</h3>
          <p>${game.description}</p>
        </div>
        <a href="${game.href}" class="btn-card">${game.ctaLabel}</a>
      </article>
    `;
  }).join("");
}

function renderStats() {
  const stats = getStats();
  const statCyan = document.getElementById("stat-cyan");
  const statPink = document.getElementById("stat-pink");
  const statDash = document.getElementById("stat-dash");
  if (statCyan) statCyan.textContent = String(stats.cyanWins);
  if (statPink) statPink.textContent = String(stats.pinkWins);
  if (statDash) statDash.textContent = String(stats.bestDash);
}

initPageShell({ navLabel: "Arcade", navHref: "/" });
renderCatalog();
renderStats();
window.addEventListener("pageshow", renderStats);
window.addEventListener("load", initSplash);
