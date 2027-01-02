import { sfx } from "../lib/sfx.js";
import { recordClashWin } from "../lib/stats.js";
import { trackEvent } from "../lib/analytics.js";
import { THEME, roundRect, withGlow, clientToCanvas } from "../lib/canvas.js";
import { ParticleSystem } from "../lib/particles.js";
import { createGameLoop, ScreenShake } from "../lib/loop.js";
import { createKeyTracker, bindHoldButton } from "../lib/input.js";
import { clamp } from "../lib/utils.js";
import { initPageShell, mountGameStage } from "../lib/shell.js";

const PANEL_HTML = `
  <div class="hud-row">
    <div class="score-box cyan-text">CYAN <span id="clash-score-p1">0</span></div>
    <div class="clash-center-hud">
      <button type="button" class="mode-toggle" id="clash-mode-btn">Mode: vs AI</button>
      <span class="hud-sub" id="clash-status">Tap Start or press Space</span>
    </div>
    <div class="score-box pink-text"><span id="clash-score-p2">0</span> MAGENTA</div>
  </div>
  <div class="canvas-wrap clash-wrap">
    <canvas id="canvas-clash" width="800" height="460"></canvas>
    <div class="canvas-overlay" id="clash-overlay">
      <div class="overlay-card">
        <h4 id="clash-overlay-title">Lightning Clash</h4>
        <p id="clash-overlay-sub">First to 5 points wins. Cyan: W / S · Magenta: ↑ / ↓</p>
        <button type="button" class="btn-primary btn-sm" id="clash-start-btn">Start Match</button>
      </div>
    </div>
  </div>
  <div class="touch-controls clash-touch">
    <div class="touch-pad">
      <button type="button" class="touch-btn cyan-touch" data-clash="p1-up" aria-label="Cyan Up">▲ Cyan</button>
      <button type="button" class="touch-btn cyan-touch" data-clash="p1-down" aria-label="Cyan Down">▼ Cyan</button>
    </div>
    <div class="touch-pad">
      <button type="button" class="touch-btn pink-touch" data-clash="p2-up" aria-label="Magenta Up">▲ Mag</button>
      <button type="button" class="touch-btn pink-touch" data-clash="p2-down" aria-label="Magenta Down">▼ Mag</button>
    </div>
  </div>
  <p class="controls-hint">Keyboard: Cyan <strong>W/S</strong> (or drag left half) · Magenta <strong>↑/↓</strong> (or drag right half) · <strong>Space</strong> start/rematch</p>
`;

export function mountLightningClash(container) {
  mountGameStage(container, { gameId: "clash", title: "Lightning Clash", bodyHtml: PANEL_HTML });

  const canvas = document.getElementById("canvas-clash");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("clash-overlay");
  const overlayTitle = document.getElementById("clash-overlay-title");
  const overlaySub = document.getElementById("clash-overlay-sub");
  const startBtn = document.getElementById("clash-start-btn");
  const modeBtn = document.getElementById("clash-mode-btn");
  const scoreP1El = document.getElementById("clash-score-p1");
  const scoreP2El = document.getElementById("clash-score-p2");
  const statusEl = document.getElementById("clash-status");

  const W = 800;
  const H = 460;
  const WIN_SCORE = 5;

  let vsAI = true;
  const particles = new ParticleSystem();
  const shake = new ScreenShake();
  const touchState = { p1Up: false, p1Down: false, p2Up: false, p2Down: false };

  const p1 = { x: 42, y: H / 2 - 48, w: 16, h: 96, score: 0, vy: 0 };
  const p2 = { x: W - 58, y: H / 2 - 48, w: 16, h: 96, score: 0, vy: 0 };
  const puck = { x: W / 2, y: H / 2, r: 12, vx: 380, vy: 180, trail: [] };

  function resetPuck(dir) {
    puck.x = W / 2;
    puck.y = H / 2;
    puck.trail = [];
    const angle = (Math.random() - 0.5) * 0.7;
    const speed = 410;
    puck.vx = Math.cos(angle) * speed * (dir || (Math.random() > 0.5 ? 1 : -1));
    puck.vy = Math.sin(angle) * speed;
  }

  function resetMatch() {
    p1.score = 0;
    p2.score = 0;
    p1.y = H / 2 - p1.h / 2;
    p2.y = H / 2 - p2.h / 2;
    scoreP1El.textContent = "0";
    scoreP2El.textContent = "0";
    particles.clear();
    shake.reset();
    resetPuck(Math.random() > 0.5 ? 1 : -1);
    statusEl.textContent = "First to 5 wins!";
  }

  function startMatch() {
    sfx.unlock();
    resetMatch();
    overlay.classList.add("hidden");
    trackEvent("game_start", { game_id: "clash", mode: vsAI ? "vs_ai" : "2p_local" });
    loop.start();
  }

  function endMatch(winner) {
    loop.stop();
    sfx.playWin();
    recordClashWin(winner);
    trackEvent("game_complete", {
      game_id: "clash",
      winner,
      score_p1: p1.score,
      score_p2: p2.score,
      mode: vsAI ? "vs_ai" : "2p_local",
    });
    const label = winner === "cyan" ? "Cyan Wins! ⚡" : "Magenta Wins! ⚡";
    overlayTitle.textContent = label;
    overlaySub.textContent = `Final Score: ${p1.score} – ${p2.score}`;
    startBtn.textContent = "Rematch";
    overlay.classList.remove("hidden");
    statusEl.textContent = label;
  }

  const input = createKeyTracker(["KeyW", "KeyS", "ArrowUp", "ArrowDown", "Space"], (e) => {
    if (e.code === "Space" && !loop.running) {
      startMatch();
    }
  });

  function update(dt) {
    const paddleSpeed = 470;
    p1.vy = 0;
    if (input.isDown("KeyW") || touchState.p1Up) p1.vy -= paddleSpeed;
    if (input.isDown("KeyS") || touchState.p1Down) p1.vy += paddleSpeed;
    p1.y = clamp(p1.y + p1.vy * dt, 12, H - p1.h - 12);

    p2.vy = 0;
    if (vsAI) {
      const target = puck.y - p2.h / 2;
      const diff = target - p2.y;
      const aiMax = puck.vx > 0 ? 355 : 210;
      p2.vy = clamp(diff * 6.5, -aiMax, aiMax);
    } else {
      if (input.isDown("ArrowUp") || touchState.p2Up) p2.vy -= paddleSpeed;
      if (input.isDown("ArrowDown") || touchState.p2Down) p2.vy += paddleSpeed;
    }
    p2.y = clamp(p2.y + p2.vy * dt, 12, H - p2.h - 12);

    // Move puck
    puck.trail.unshift({ x: puck.x, y: puck.y });
    if (puck.trail.length > 14) puck.trail.pop();
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;

    // Top/bottom bounce
    if (puck.y - puck.r < 10) {
      puck.y = 10 + puck.r;
      puck.vy = Math.abs(puck.vy);
      particles.spawn(puck.x, puck.y, THEME.gold, 8);
      sfx.playBounce(420);
    } else if (puck.y + puck.r > H - 10) {
      puck.y = H - 10 - puck.r;
      puck.vy = -Math.abs(puck.vy);
      particles.spawn(puck.x, puck.y, THEME.gold, 8);
      sfx.playBounce(420);
    }

    // Paddle collisions
    if (
      puck.vx < 0 &&
      puck.x - puck.r <= p1.x + p1.w &&
      puck.x + puck.r >= p1.x &&
      puck.y >= p1.y - 6 &&
      puck.y <= p1.y + p1.h + 6
    ) {
      puck.x = p1.x + p1.w + puck.r;
      const rel = (puck.y - (p1.y + p1.h / 2)) / (p1.h / 2);
      const speed = Math.min(760, Math.hypot(puck.vx, puck.vy) * 1.07);
      const ang = rel * 0.95;
      puck.vx = Math.cos(ang) * speed;
      puck.vy = Math.sin(ang) * speed;
      particles.spawn(puck.x, puck.y, THEME.cyan, 16);
      sfx.playHit(0.95);
      shake.trigger(0.08);
    }

    if (
      puck.vx > 0 &&
      puck.x + puck.r >= p2.x &&
      puck.x - puck.r <= p2.x + p2.w &&
      puck.y >= p2.y - 6 &&
      puck.y <= p2.y + p2.h + 6
    ) {
      puck.x = p2.x - puck.r;
      const rel = (puck.y - (p2.y + p2.h / 2)) / (p2.h / 2);
      const speed = Math.min(760, Math.hypot(puck.vx, puck.vy) * 1.07);
      const ang = rel * 0.95;
      puck.vx = -Math.cos(ang) * speed;
      puck.vy = Math.sin(ang) * speed;
      particles.spawn(puck.x, puck.y, THEME.pink, 16);
      sfx.playHit(1.18);
      shake.trigger(0.08);
    }

    // Scoring
    if (puck.x < -14) {
      p2.score += 1;
      scoreP2El.textContent = String(p2.score);
      particles.spawn(18, puck.y, THEME.pink, 32);
      sfx.playGoal();
      shake.trigger(0.24);
      if (p2.score >= WIN_SCORE) {
        draw();
        endMatch("pink");
        return;
      }
      resetPuck(1);
    } else if (puck.x > W + 14) {
      p1.score += 1;
      scoreP1El.textContent = String(p1.score);
      particles.spawn(W - 18, puck.y, THEME.cyan, 32);
      sfx.playGoal();
      shake.trigger(0.24);
      if (p1.score >= WIN_SCORE) {
        draw();
        endMatch("cyan");
        return;
      }
      resetPuck(-1);
    }

    shake.update(dt);
    particles.update(dt, 0.95);
  }

  function draw() {
    ctx.save();
    shake.apply(ctx, 28);

    ctx.fillStyle = THEME.bg;
    ctx.fillRect(0, 0, W, H);

    const lg = ctx.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, "rgba(0, 212, 255, 0.09)");
    lg.addColorStop(0.5, "rgba(255, 190, 11, 0.03)");
    lg.addColorStop(1, "rgba(255, 42, 133, 0.09)");
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    ctx.save();
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = "rgba(255, 190, 11, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 10);
    ctx.lineTo(W / 2, H - 10);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 190, 11, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 62, 0, Math.PI * 2);
    ctx.stroke();

    // Puck trail
    for (let i = 0; i < puck.trail.length; i++) {
      const pt = puck.trail[i];
      const alpha = (1 - i / puck.trail.length) * 0.42;
      ctx.fillStyle = `rgba(255, 190, 11, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, puck.r * (1 - i / (puck.trail.length + 2)), 0, Math.PI * 2);
      ctx.fill();
    }

    // Paddles
    withGlow(ctx, THEME.cyan, 18, () => {
      ctx.fillStyle = THEME.cyan;
      roundRect(ctx, p1.x, p1.y, p1.w, p1.h, 8);
      ctx.fill();
    });

    withGlow(ctx, THEME.pink, 18, () => {
      ctx.fillStyle = THEME.pink;
      roundRect(ctx, p2.x, p2.y, p2.w, p2.h, 8);
      ctx.fill();
    });

    // Puck
    withGlow(ctx, THEME.gold, 22, () => {
      ctx.fillStyle = THEME.goldBright;
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puck.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = THEME.gold;
      ctx.lineWidth = 3;
      ctx.stroke();
    });

    particles.draw(ctx);
    ctx.restore();
  }

  const loop = createGameLoop({ update, draw });

  // Direct canvas drag/touch steering
  function handlePointer(e) {
    if (!loop.running) return;
    const { x, y } = clientToCanvas(canvas, e.clientX, e.clientY, W, H);
    if (x < W / 2) {
      p1.y = clamp(y - p1.h / 2, 12, H - p1.h - 12);
    } else if (!vsAI) {
      p2.y = clamp(y - p2.h / 2, 12, H - p2.h - 12);
    }
  }

  let dragging = false;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    handlePointer(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (dragging) handlePointer(e);
  });
  window.addEventListener("pointerup", () => {
    dragging = false;
  });

  startBtn.addEventListener("click", startMatch);
  modeBtn.addEventListener("click", () => {
    vsAI = !vsAI;
    modeBtn.textContent = vsAI ? "Mode: vs AI" : "Mode: 2P Local";
    sfx.playClick();
  });

  container.querySelectorAll("[data-clash]").forEach((btn) => {
    const action = btn.getAttribute("data-clash");
    bindHoldButton(btn, (active) => {
      if (action === "p1-up") touchState.p1Up = active;
      if (action === "p1-down") touchState.p1Down = active;
      if (action === "p2-up") touchState.p2Up = active;
      if (action === "p2-down") touchState.p2Down = active;
    });
  });

  draw();
}

initPageShell({ navLabel: "All Games", navHref: "/" });
mountLightningClash(document.getElementById("game-root"));
