import { sfx } from "../lib/sfx.js";
import { getStats, recordBestDash } from "../lib/stats.js";
import { trackEvent } from "../lib/analytics.js";
import { THEME, roundRect, withGlow } from "../lib/canvas.js";
import { ParticleSystem } from "../lib/particles.js";
import { createGameLoop } from "../lib/loop.js";
import { createKeyTracker } from "../lib/input.js";
import { initPageShell, mountGameStage } from "../lib/shell.js";

const PANEL_HTML = `
  <div class="hud-row">
    <div class="score-box gold-text">SCORE <span id="dash-score">0</span></div>
    <div class="clash-center-hud">
      <button type="button" class="mode-toggle" id="dash-mode-btn">Control: Duo Sync</button>
      <span class="hud-sub" id="dash-speed">Speed 1.0x</span>
    </div>
    <div class="score-box cyan-text">BEST <span id="dash-best">0</span></div>
  </div>
  <div class="canvas-wrap dash-wrap">
    <canvas id="canvas-dash" width="800" height="420"></canvas>
    <div class="canvas-overlay" id="dash-overlay">
      <div class="overlay-card">
        <h4 id="dash-overlay-title">Twin Dash</h4>
        <p id="dash-overlay-sub">Swap lanes to dodge glowing barriers with both runners! Tap left/right buttons or press W/S &amp; ↑/↓.</p>
        <button type="button" class="btn-primary btn-sm" id="dash-start-btn">Start Run</button>
      </div>
    </div>
  </div>
  <div class="touch-controls dash-touch">
    <button type="button" class="touch-btn cyan-touch" id="dash-btn-cyan">⚡ Swap Cyan (W / A)</button>
    <button type="button" class="touch-btn pink-touch" id="dash-btn-pink">⚡ Swap Magenta (↑ / →)</button>
  </div>
  <p class="controls-hint">Duo mode: <strong>W/S/A/D</strong> swaps Cyan · <strong>↑/↓/←/→</strong> swaps Magenta · Switch to <strong>Solo Both</strong> to flip both together with <strong>Space</strong>.</p>
`;

export function mountTwinDash(container) {
  mountGameStage(container, { gameId: "dash", title: "Twin Dash", bodyHtml: PANEL_HTML });

  const canvas = document.getElementById("canvas-dash");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("dash-overlay");
  const overlayTitle = document.getElementById("dash-overlay-title");
  const overlaySub = document.getElementById("dash-overlay-sub");
  const startBtn = document.getElementById("dash-start-btn");
  const modeBtn = document.getElementById("dash-mode-btn");
  const scoreEl = document.getElementById("dash-score");
  const bestEl = document.getElementById("dash-best");
  const speedEl = document.getElementById("dash-speed");
  const btnCyan = document.getElementById("dash-btn-cyan");
  const btnPink = document.getElementById("dash-btn-pink");

  const W = 800;
  const H = 420;
  const cyanY = [88, 162];
  const pinkY = [258, 332];

  let soloSync = false;
  let spawnTimer = 0;
  let score = 0;
  let best = getStats().bestDash;
  let speed = 290;
  let scrollX = 0;

  bestEl.textContent = String(best);

  const cyan = { lane: 0, x: 130, y: cyanY[0], r: 16 };
  const pink = { lane: 1, x: 130, y: pinkY[1], r: 16 };
  const obstacles = [];
  const particles = new ParticleSystem();

  function swapCyan() {
    if (!loop.running) return;
    cyan.lane = cyan.lane === 0 ? 1 : 0;
    particles.spawn(cyan.x, cyan.y, THEME.cyan, 7, { minSpeed: 60, maxSpeed: 280, minLife: 0.35, maxLife: 0.6 });
    sfx.playHit(1.0);
  }

  function swapPink() {
    if (!loop.running) return;
    pink.lane = pink.lane === 0 ? 1 : 0;
    particles.spawn(pink.x, pink.y, THEME.pink, 7, { minSpeed: 60, maxSpeed: 280, minLife: 0.35, maxLife: 0.6 });
    sfx.playHit(1.22);
  }

  function swapBoth() {
    swapCyan();
    swapPink();
  }

  function resetGame() {
    score = 0;
    speed = 295;
    spawnTimer = 0.6;
    cyan.lane = 0;
    cyan.y = cyanY[0];
    pink.lane = 1;
    pink.y = pinkY[1];
    obstacles.length = 0;
    particles.clear();
    scoreEl.textContent = "0";
    speedEl.textContent = "Speed 1.0x";
  }

  function startRun() {
    sfx.unlock();
    resetGame();
    overlay.classList.add("hidden");
    trackEvent("game_start", { game_id: "dash", mode: soloSync ? "solo_both" : "duo_sync" });
    loop.start();
  }

  function gameOver() {
    loop.stop();
    sfx.playGoal();
    const finalScore = Math.floor(score);
    if (finalScore > best) {
      best = finalScore;
      bestEl.textContent = String(best);
      recordBestDash(best);
    }
    trackEvent("game_complete", {
      game_id: "dash",
      score: finalScore,
      best_score: best,
      mode: soloSync ? "solo_both" : "duo_sync",
    });
    overlayTitle.textContent = "Clash Crash! ⚡";
    overlaySub.textContent = `Score: ${finalScore} · Best: ${best}`;
    startBtn.textContent = "Run Again";
    overlay.classList.remove("hidden");
  }

  function spawnObstacle() {
    const cLane = Math.random() > 0.5 ? 0 : 1;
    const pLane = Math.random() > 0.5 ? 0 : 1;
    obstacles.push({ x: W + 40, w: 30, h: 48, half: "cyan", lane: cLane });
    if (Math.random() > 0.25) {
      const offset = Math.random() > 0.5 ? 0 : 165;
      obstacles.push({ x: W + 40 + offset, w: 30, h: 48, half: "pink", lane: pLane });
    }
  }

  function update(dt) {
    speed = Math.min(620, 295 + score * 1.15);
    scrollX = (scrollX + speed * dt) % 60;
    score += dt * 12;
    scoreEl.textContent = String(Math.floor(score));
    speedEl.textContent = `Speed ${(speed / 295).toFixed(1)}x`;

    cyan.y += (cyanY[cyan.lane] - cyan.y) * Math.min(1, dt * 18);
    pink.y += (pinkY[pink.lane] - pink.y) * Math.min(1, dt * 18);

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = Math.max(0.68, 1.38 - score * 0.0028);
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const ob = obstacles[i];
      ob.x -= speed * dt;
      if (ob.x + ob.w < -20) {
        obstacles.splice(i, 1);
        continue;
      }
      const player = ob.half === "cyan" ? cyan : pink;
      const oy = ob.half === "cyan" ? cyanY[ob.lane] : pinkY[ob.lane];
      if (
        player.x + player.r - 4 > ob.x &&
        player.x - player.r + 4 < ob.x + ob.w &&
        Math.abs(player.y - oy) < ob.h / 2 + player.r - 6
      ) {
        particles.spawn(player.x, player.y, ob.half === "cyan" ? THEME.cyan : THEME.pink, 28, {
          minSpeed: 60,
          maxSpeed: 280,
        });
        draw();
        gameOver();
        return;
      }
    }

    particles.update(dt);
  }

  function draw() {
    ctx.fillStyle = THEME.bg;
    ctx.fillRect(0, 0, W, H);

    // Moving grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.045)";
    ctx.lineWidth = 1;
    for (let x = -scrollX; x < W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // Lane guide tracks
    ctx.strokeStyle = "rgba(0, 212, 255, 0.2)";
    ctx.lineWidth = 2;
    cyanY.forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    });

    ctx.strokeStyle = "rgba(255, 42, 133, 0.2)";
    pinkY.forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    });

    // Divider bolt rail
    ctx.fillStyle = "rgba(255, 190, 11, 0.35)";
    ctx.fillRect(0, H / 2 - 2, W, 4);

    // Labels
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillStyle = "rgba(0, 212, 255, 0.65)";
    ctx.fillText("CYAN LANES", 14, 24);
    ctx.fillStyle = "rgba(255, 42, 133, 0.65)";
    ctx.fillText("MAGENTA LANES", 14, H / 2 + 22);

    // Obstacles
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      const oy = ob.half === "cyan" ? cyanY[ob.lane] : pinkY[ob.lane];
      const color = ob.half === "cyan" ? THEME.pink : THEME.cyan;
      withGlow(ctx, color, 14, () => {
        ctx.fillStyle = color;
        roundRect(ctx, ob.x, oy - ob.h / 2, ob.w, ob.h, 8);
        ctx.fill();
      });
    }

    // Cyan runner
    withGlow(ctx, THEME.cyan, 20, () => {
      ctx.fillStyle = THEME.cyan;
      ctx.beginPath();
      ctx.arc(cyan.x, cyan.y, cyan.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e6fcff";
      ctx.beginPath();
      ctx.arc(cyan.x + 4, cyan.y, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Magenta runner
    withGlow(ctx, THEME.pink, 20, () => {
      ctx.fillStyle = THEME.pink;
      ctx.beginPath();
      ctx.arc(pink.x, pink.y, pink.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe6f1";
      ctx.beginPath();
      ctx.arc(pink.x + 4, pink.y, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    particles.draw(ctx);
  }

  const loop = createGameLoop({ update, draw });

  startBtn.addEventListener("click", startRun);
  modeBtn.addEventListener("click", () => {
    soloSync = !soloSync;
    modeBtn.textContent = soloSync ? "Control: Solo Both" : "Control: Duo Sync";
    sfx.playClick();
  });

  btnCyan.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (soloSync) swapBoth();
    else swapCyan();
  });
  btnPink.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (soloSync) swapBoth();
    else swapPink();
  });

  const cyanKeys = ["KeyW", "KeyS", "KeyA", "KeyD"];
  const pinkKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  createKeyTracker([...cyanKeys, ...pinkKeys, "Space"], (e) => {
    if (cyanKeys.includes(e.code)) {
      if (loop.running) {
        if (soloSync) swapBoth();
        else swapCyan();
      }
    } else if (pinkKeys.includes(e.code)) {
      if (loop.running) {
        if (soloSync) swapBoth();
        else swapPink();
      }
    } else if (e.code === "Space") {
      if (!loop.running) startRun();
      else if (soloSync) swapBoth();
    }
  });

  draw();
}

initPageShell({ navLabel: "All Games", navHref: "/" });
mountTwinDash(document.getElementById("game-root"));
