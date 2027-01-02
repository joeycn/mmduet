import { sfx } from "./sfx.js";
import { THEME } from "./canvas.js";
import { fetchCurrentUser } from "./auth.js";
import { mountPromptBox } from "./prompt-box.js";
import { mountVersionTree } from "./version-tree.js";
import { getActiveVersionId } from "./utils.js";

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function initAmbientSparks(canvas) {
  const ctx = canvas.getContext("2d");
  const ambient = [];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  const colors = [THEME.cyan, THEME.pink, THEME.gold];
  for (let i = 0; i < 42; i++) {
    ambient.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 18,
      r: 1 + Math.random() * 2.2,
      c: colors[i % 3],
      a: 0.18 + Math.random() * 0.45,
    });
  }

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < ambient.length; i++) {
      const p = ambient[i];
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      if (p.y < -10) {
        p.y = canvas.height + 10;
        p.x = Math.random() * canvas.width;
      }
      if (p.x < -10) p.x = canvas.width + 10;
      if (p.x > canvas.width + 10) p.x = -10;
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }
  tick();
}

export function initPageShell({ navLabel = "Arcade", navHref = "/" } = {}) {
  const bgCanvas = document.getElementById("bg-sparks");
  if (bgCanvas) initAmbientSparks(bgCanvas);

  const currentNext = encodeURIComponent(window.location.pathname + window.location.search);

  const headerMount = document.getElementById("site-header");
  if (headerMount) {
    headerMount.innerHTML = `
      <header class="topbar" id="topbar">
        <a href="/" class="brand-mini" id="brand-home-link" aria-label="mmduet.com Home">
          <img src="/assets/logo.svg" alt="" width="34" height="22" />
          <span>mmduet<span class="dot">.</span>com</span>
        </a>
        <div class="topbar-actions">
          <a href="${navHref}" class="nav-pill" id="btn-nav-arcade">${navLabel}</a>
          <a href="/account?next=${currentNext}" class="nav-pill nav-auth-pill" id="nav-auth-link">Sign In</a>
          <button type="button" class="icon-btn" id="btn-sound-toggle" aria-pressed="true" aria-label="Toggle sound effects">
            <svg class="icon-sound-on" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
            </svg>
            <svg class="icon-sound-off" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <line x1="23" y1="9" x2="17" y2="15"></line>
              <line x1="17" y1="9" x2="23" y2="15"></line>
            </svg>
            <span class="sound-label">SFX On</span>
          </button>
        </div>
      </header>
    `;

    const authLink = headerMount.querySelector("#nav-auth-link");
    if (authLink) {
      fetchCurrentUser().then((user) => {
        if (!user) return;
        authLink.href = "/account";
        authLink.classList.add("nav-user-pill");
        authLink.innerHTML = `
          <span>${escapeHtml(user.username)}</span>
          <span class="role-tag role-${escapeHtml(user.role)}">${escapeHtml(user.role)}</span>
        `;
      });
    }
  }

  const footerMount = document.getElementById("site-footer");
  if (footerMount) {
    footerMount.innerHTML = `
      <footer class="site-footer">
        <p><strong>mmduet.com</strong> · Have fun with your friends</p>
      </footer>
    `;
  }

  const soundBtn = document.getElementById("btn-sound-toggle");
  if (soundBtn) {
    const soundLabel = soundBtn.querySelector(".sound-label");
    const updateSoundUI = () => {
      soundBtn.classList.toggle("muted", !sfx.enabled);
      soundBtn.setAttribute("aria-pressed", String(sfx.enabled));
      if (soundLabel) soundLabel.textContent = sfx.enabled ? "SFX On" : "Muted";
    };

    updateSoundUI();
    soundBtn.addEventListener("click", () => {
      sfx.toggle();
      updateSoundUI();
      if (sfx.enabled) sfx.playClick();
    });
  }

  window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });
}

export function mountGameStage(container, { gameId, title, bodyHtml }) {
  const activeVersionId =
    window.__MMDUET_ACTIVE_VERSION__ || getActiveVersionId();
  const shortBadge =
    activeVersionId === "head"
      ? "head"
      : activeVersionId.includes("-")
        ? activeVersionId.split("-").pop()
        : activeVersionId.slice(-8);

  if (gameId) {
    container.classList.add("arcade-section-wide");
    container.innerHTML = `
      <div class="game-workspace">
        <div class="game-main" id="game-main">
          <div class="game-stage">
            <div class="stage-bar">
              <div class="stage-title-group">
                <a href="/" class="btn-back">← Games</a>
                <h1 id="stage-game-title">${title}</h1>
              </div>
              <span class="version-badge${activeVersionId === "head" ? " version-badge-head" : ""}" title="Currently loaded version: ${activeVersionId}">
                Version: <code>${shortBadge}</code>
              </span>
            </div>
            <div class="game-panel">
              ${bodyHtml}
            </div>
          </div>
        </div>
        <aside class="version-aside" id="version-aside" aria-label="Game version tree"></aside>
      </div>
    `;

    const gameMain = container.querySelector("#game-main");
    const versionAside = container.querySelector("#version-aside");

    let promptCtrl = null;
    const treeCtrl = mountVersionTree(versionAside, {
      gameId,
      activeVersionId,
      onTreeUpdated(tree) {
        if (promptCtrl) promptCtrl.setTree(tree);
      },
    });

    promptCtrl = mountPromptBox(gameMain, {
      gameId,
      title,
      activeVersionId,
      onVersionCreated(tree) {
        if (tree) treeCtrl.renderTree(tree);
        else treeCtrl.refresh();
      },
    });
    return;
  }

  container.innerHTML = `
    <div class="game-stage">
      <div class="stage-bar">
        <div class="stage-title-group">
          <a href="/" class="btn-back">← Games</a>
          <h1 id="stage-game-title">${title}</h1>
        </div>
      </div>
      <div class="game-panel">
        ${bodyHtml}
      </div>
    </div>
  `;
}
