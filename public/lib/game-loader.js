import { initPageShell } from "./shell.js";
import { mountVersionTree } from "./version-tree.js";
import { getActiveVersionId, getVersionUrl } from "./utils.js";

function renderLoadFailure({ gameId, versionId, errorMessage }) {
  initPageShell({ navLabel: "All Games", navHref: "/" });
  const root = document.getElementById("game-root");
  if (!root) return;
  root.classList.add("arcade-section-wide");
  root.innerHTML = `
    <div class="game-workspace">
      <div class="game-main">
        <div class="game-stage">
          <div class="stage-bar">
            <div class="stage-title-group">
              <a href="/" class="btn-back">← Games</a>
              <h1>Version Load Error</h1>
            </div>
            <span class="version-badge version-badge-warn">${versionId}</span>
          </div>
          <div class="catalog-error">
            <h3>Couldn't load version <code>${versionId}</code></h3>
            <p>${errorMessage}</p>
            <a href="${getVersionUrl("head")}" class="btn-primary btn-sm">Load Head Version</a>
          </div>
        </div>
      </div>
      <aside class="version-aside" id="version-aside"></aside>
    </div>
  `;
  const aside = document.getElementById("version-aside");
  if (aside) {
    mountVersionTree(aside, { gameId, activeVersionId: versionId });
  }
}

export async function loadGameScript({ gameId, scriptName }) {
  const versionId = getActiveVersionId();
  window.__MMDUET_ACTIVE_VERSION__ = versionId;

  const moduleUrl =
    versionId === "head"
      ? `/games/${scriptName}`
      : `/r2-games/${scriptName}?gameId=${encodeURIComponent(gameId)}&v=${encodeURIComponent(versionId)}`;

  try {
    await import(moduleUrl);
  } catch (err) {
    console.error(`Failed to load ${scriptName} (${versionId}):`, err);
    renderLoadFailure({
      gameId,
      versionId,
      errorMessage:
        err?.message || "This version could not be loaded. Try selecting another version from the tree.",
    });
  }
}
