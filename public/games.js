(function () {
  "use strict";

  /* ==================== 1. LIGHTNING CLASH (Neon Air-Hockey / Duel) ==================== */
  function createLightningClash(opts) {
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
    let running = false;
    let rafId = 0;
    let lastTime = 0;
    let shakeTimer = 0;

    const p1 = { x: 42, y: H / 2 - 48, w: 16, h: 96, score: 0, vy: 0 };
    const p2 = { x: W - 58, y: H / 2 - 48, w: 16, h: 96, score: 0, vy: 0 };
    const puck = { x: W / 2, y: H / 2, r: 12, vx: 380, vy: 180, trail: [] };
    const sparks = [];
    const keys = {};
    const touchState = { p1Up: false, p1Down: false, p2Up: false, p2Down: false };

    function spawnSparks(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 80 + Math.random() * 290;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.25 + Math.random() * 0.35,
          maxLife: 0.6,
          size: 2 + Math.random() * 3.5,
          color,
        });
      }
    }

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
      sparks.length = 0;
      resetPuck(Math.random() > 0.5 ? 1 : -1);
      statusEl.textContent = "First to 5 wins!";
    }

    function startMatch() {
      opts.sfx.unlock();
      if (p1.score >= WIN_SCORE || p2.score >= WIN_SCORE) {
        resetMatch();
      } else if (!running) {
        resetMatch();
      }
      running = true;
      overlay.classList.add("hidden");
      lastTime = performance.now();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    }

    function endMatch(winner) {
      running = false;
      cancelAnimationFrame(rafId);
      opts.sfx.playWin();
      opts.onWin(winner);
      const label = winner === "cyan" ? "Cyan Wins! ⚡" : "Magenta Wins! ⚡";
      overlayTitle.textContent = label;
      overlaySub.textContent = `Final Score: ${p1.score} – ${p2.score}`;
      startBtn.textContent = "Rematch";
      overlay.classList.remove("hidden");
      statusEl.textContent = label;
    }

    function update(dt) {
      const paddleSpeed = 470;
      p1.vy = 0;
      if (keys.KeyW || touchState.p1Up) p1.vy -= paddleSpeed;
      if (keys.KeyS || touchState.p1Down) p1.vy += paddleSpeed;
      p1.y = Math.max(12, Math.min(H - p1.h - 12, p1.y + p1.vy * dt));

      p2.vy = 0;
      if (vsAI) {
        const target = puck.y - p2.h / 2;
        const diff = target - p2.y;
        const aiMax = puck.vx > 0 ? 355 : 210;
        p2.vy = Math.max(-aiMax, Math.min(aiMax, diff * 6.5));
      } else {
        if (keys.ArrowUp || touchState.p2Up) p2.vy -= paddleSpeed;
        if (keys.ArrowDown || touchState.p2Down) p2.vy += paddleSpeed;
      }
      p2.y = Math.max(12, Math.min(H - p2.h - 12, p2.y + p2.vy * dt));

      // Move puck
      puck.trail.unshift({ x: puck.x, y: puck.y });
      if (puck.trail.length > 14) puck.trail.pop();
      puck.x += puck.vx * dt;
      puck.y += puck.vy * dt;

      // Top/bottom bounce
      if (puck.y - puck.r < 10) {
        puck.y = 10 + puck.r;
        puck.vy = Math.abs(puck.vy);
        spawnSparks(puck.x, puck.y, "#ffbe0b", 8);
        opts.sfx.playBounce(420);
      } else if (puck.y + puck.r > H - 10) {
        puck.y = H - 10 - puck.r;
        puck.vy = -Math.abs(puck.vy);
        spawnSparks(puck.x, puck.y, "#ffbe0b", 8);
        opts.sfx.playBounce(420);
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
        spawnSparks(puck.x, puck.y, "#00d4ff", 16);
        opts.sfx.playHit(0.95);
        shakeTimer = 0.08;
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
        spawnSparks(puck.x, puck.y, "#ff2a85", 16);
        opts.sfx.playHit(1.18);
        shakeTimer = 0.08;
      }

      // Scoring
      if (puck.x < -14) {
        p2.score += 1;
        scoreP2El.textContent = String(p2.score);
        spawnSparks(18, puck.y, "#ff2a85", 32);
        opts.sfx.playGoal();
        shakeTimer = 0.24;
        if (p2.score >= WIN_SCORE) {
          endMatch("pink");
          return;
        }
        resetPuck(1);
      } else if (puck.x > W + 14) {
        p1.score += 1;
        scoreP1El.textContent = String(p1.score);
        spawnSparks(W - 18, puck.y, "#00d4ff", 32);
        opts.sfx.playGoal();
        shakeTimer = 0.24;
        if (p1.score >= WIN_SCORE) {
          endMatch("cyan");
          return;
        }
        resetPuck(-1);
      }

      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.95;
        s.vy *= 0.95;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }
    }

    function draw() {
      ctx.save();
      if (shakeTimer > 0) {
        const mag = shakeTimer * 28;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Background arena
      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, W, H);

      // Subtle arena glow halves
      const lg = ctx.createLinearGradient(0, 0, W, 0);
      lg.addColorStop(0, "rgba(0, 212, 255, 0.09)");
      lg.addColorStop(0.5, "rgba(255, 190, 11, 0.03)");
      lg.addColorStop(1, "rgba(255, 42, 133, 0.09)");
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, W, H);

      // Border frame
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, W - 8, H - 8);

      // Center line & circle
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
      ctx.save();
      ctx.shadowColor = "#00d4ff";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#00d4ff";
      roundRect(ctx, p1.x, p1.y, p1.w, p1.h, 8);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#ff2a85";
      roundRect(ctx, p2.x, p2.y, p2.w, p2.h, 8);
      ctx.fill();
      ctx.restore();

      // Glowing lightning puck
      ctx.save();
      ctx.shadowColor = "#ffbe0b";
      ctx.shadowBlur = 22;
      ctx.fillStyle = "#fff6b3";
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puck.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffbe0b";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // Sparks
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function loop(now) {
      if (!running) return;
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      update(dt);
      draw();
      if (running) rafId = requestAnimationFrame(loop);
    }

    // Direct canvas drag/touch steering
    function handlePointer(e) {
      if (!running) return;
      const rect = canvas.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const relY = ((e.clientY - rect.top) / rect.height) * H;
      if (relX < W / 2) {
        p1.y = Math.max(12, Math.min(H - p1.h - 12, relY - p1.h / 2));
      } else if (!vsAI) {
        p2.y = Math.max(12, Math.min(H - p2.h - 12, relY - p2.h / 2));
      }
    }

    let dragging = false;
    canvas.addEventListener("pointerdown", (e) => { dragging = true; handlePointer(e); });
    canvas.addEventListener("pointermove", (e) => { if (dragging) handlePointer(e); });
    window.addEventListener("pointerup", () => { dragging = false; });

    startBtn.addEventListener("click", startMatch);
    modeBtn.addEventListener("click", () => {
      vsAI = !vsAI;
      modeBtn.textContent = vsAI ? "Mode: vs AI" : "Mode: 2P Local";
      opts.sfx.playClick();
    });

    // Touch buttons
    document.querySelectorAll("[data-clash]").forEach((btn) => {
      const action = btn.getAttribute("data-clash");
      const setVal = (v) => {
        if (action === "p1-up") touchState.p1Up = v;
        if (action === "p1-down") touchState.p1Down = v;
        if (action === "p2-up") touchState.p2Up = v;
        if (action === "p2-down") touchState.p2Down = v;
      };
      btn.addEventListener("pointerdown", (e) => { e.preventDefault(); setVal(true); });
      btn.addEventListener("pointerup", () => setVal(false));
      btn.addEventListener("pointerleave", () => setVal(false));
      btn.addEventListener("pointercancel", () => setVal(false));
    });

    function onKeyDown(e) {
      if (["KeyW", "KeyS", "ArrowUp", "ArrowDown"].includes(e.code)) {
        keys[e.code] = true;
        if (opts.isActive()) e.preventDefault();
      }
      if (e.code === "Space" && opts.isActive()) {
        e.preventDefault();
        if (!running) startMatch();
      }
    }

    function onKeyUp(e) {
      keys[e.code] = false;
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    draw();

    return {
      open() {
        draw();
      },
      stop() {
        running = false;
        cancelAnimationFrame(rafId);
      },
    };
  }

  /* ==================== 2. TWIN DASH (Co-op / Duo Reflex Runner) ==================== */
  function createTwinDash(opts) {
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
    let running = false;
    let rafId = 0;
    let lastTime = 0;
    let spawnTimer = 0;
    let score = 0;
    let best = 0;
    let speed = 290;
    let scrollX = 0;

    const cyan = { lane: 0, x: 130, y: cyanY[0], r: 16 };
    const pink = { lane: 1, x: 130, y: pinkY[1], r: 16 };
    const obstacles = [];
    const sparks = [];

    function spawnSparks(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 220;
        sparks.push({
          x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0.35 + Math.random() * 0.25, maxLife: 0.6, color, size: 2 + Math.random() * 3,
        });
      }
    }

    function swapCyan() {
      if (!running) return;
      cyan.lane = cyan.lane === 0 ? 1 : 0;
      spawnSparks(cyan.x, cyan.y, "#00d4ff", 7);
      opts.sfx.playHit(1.0);
    }

    function swapPink() {
      if (!running) return;
      pink.lane = pink.lane === 0 ? 1 : 0;
      spawnSparks(pink.x, pink.y, "#ff2a85", 7);
      opts.sfx.playHit(1.22);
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
      sparks.length = 0;
      scoreEl.textContent = "0";
      speedEl.textContent = "Speed 1.0x";
    }

    function startRun() {
      opts.sfx.unlock();
      resetGame();
      running = true;
      overlay.classList.add("hidden");
      lastTime = performance.now();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    }

    function gameOver() {
      running = false;
      cancelAnimationFrame(rafId);
      opts.sfx.playGoal();
      const finalScore = Math.floor(score);
      if (finalScore > best) {
        best = finalScore;
        bestEl.textContent = String(best);
        opts.onBestDash(best);
      }
      overlayTitle.textContent = "Clash Crash! ⚡";
      overlaySub.textContent = `Score: ${finalScore} · Best: ${best}`;
      startBtn.textContent = "Run Again";
      overlay.classList.remove("hidden");
    }

    function spawnObstacle() {
      const cLane = Math.random() > 0.5 ? 0 : 1;
      const pLane = Math.random() > 0.5 ? 0 : 1;
      obstacles.push({ x: W + 40, w: 30, h: 48, half: "cyan", lane: cLane });
      // Stagger or pair slightly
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

      // Smooth lane easing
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
          spawnSparks(player.x, player.y, ob.half === "cyan" ? "#00d4ff" : "#ff2a85", 28);
          draw();
          gameOver();
          return;
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }
    }

    function draw() {
      ctx.fillStyle = "#060b16";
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
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      });

      ctx.strokeStyle = "rgba(255, 42, 133, 0.2)";
      pinkY.forEach((y) => {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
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
        const color = ob.half === "cyan" ? "#ff2a85" : "#00d4ff";
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = color;
        roundRect(ctx, ob.x, oy - ob.h / 2, ob.w, ob.h, 8);
        ctx.fill();
        ctx.restore();
      }

      // Cyan runner
      ctx.save();
      ctx.shadowColor = "#00d4ff";
      ctx.shadowBlur = 20;
      ctx.fillStyle = "#00d4ff";
      ctx.beginPath();
      ctx.arc(cyan.x, cyan.y, cyan.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e6fcff";
      ctx.beginPath();
      ctx.arc(cyan.x + 4, cyan.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Magenta runner
      ctx.save();
      ctx.shadowColor = "#ff2a85";
      ctx.shadowBlur = 20;
      ctx.fillStyle = "#ff2a85";
      ctx.beginPath();
      ctx.arc(pink.x, pink.y, pink.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe6f1";
      ctx.beginPath();
      ctx.arc(pink.x + 4, pink.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sparks
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      if (!running) return;
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      update(dt);
      if (running) {
        draw();
        rafId = requestAnimationFrame(loop);
      }
    }

    startBtn.addEventListener("click", startRun);
    modeBtn.addEventListener("click", () => {
      soloSync = !soloSync;
      modeBtn.textContent = soloSync ? "Control: Solo Both" : "Control: Duo Sync";
      opts.sfx.playClick();
    });

    btnCyan.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (soloSync) swapBoth(); else swapCyan();
    });
    btnPink.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (soloSync) swapBoth(); else swapPink();
    });

    window.addEventListener("keydown", (e) => {
      if (!opts.isActive()) return;
      if (["KeyW", "KeyS", "KeyA", "KeyD"].includes(e.code)) {
        e.preventDefault();
        if (running) { if (soloSync) swapBoth(); else swapCyan(); }
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
        if (running) { if (soloSync) swapBoth(); else swapPink(); }
      } else if (e.code === "Space") {
        e.preventDefault();
        if (!running) startRun();
        else if (soloSync) swapBoth();
      }
    });

    draw();

    return {
      open() { draw(); },
      stop() { running = false; cancelAnimationFrame(rafId); },
    };
  }

  /* ==================== 3. MEMORY SPARKS (Family Matching Puzzle) ==================== */
  function createMemorySparks(opts) {
    const board = document.getElementById("memory-board");
    const movesEl = document.getElementById("mem-moves");
    const pairsEl = document.getElementById("mem-pairs");
    const timeEl = document.getElementById("mem-time");
    const msgEl = document.getElementById("mem-message");
    const restartBtn = document.getElementById("mem-restart-btn");

    const icons = [
      { id: "bolt", glyph: "⚡", tone: "gold" },
      { id: "star", glyph: "✦", tone: "gold" },
      { id: "diamond", glyph: "◆", tone: "cyan" },
      { id: "wave", glyph: "◈", tone: "cyan" },
      { id: "heart", glyph: "♥", tone: "pink" },
      { id: "crown", glyph: "♛", tone: "pink" },
      { id: "comet", glyph: "★", tone: "cyan" },
      { id: "moon", glyph: "☾", tone: "pink" },
    ];

    let flipped = [];
    let matchedCount = 0;
    let moves = 0;
    let lock = false;
    let seconds = 0;
    let timerId = null;
    let started = false;

    function formatTime(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, "0");
      const s = String(sec % 60).padStart(2, "0");
      return `${m}:${s}`;
    }

    function stopTimer() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      if (started) return;
      started = true;
      timerId = setInterval(() => {
        seconds += 1;
        timeEl.textContent = formatTime(seconds);
      }, 1000);
    }

    function shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function buildBoard() {
      stopTimer();
      flipped = [];
      matchedCount = 0;
      moves = 0;
      seconds = 0;
      lock = false;
      started = false;
      movesEl.textContent = "0";
      pairsEl.textContent = "0";
      timeEl.textContent = "00:00";
      msgEl.textContent = "Find all 8 glowing duet pairs!";
      board.innerHTML = "";

      const deck = shuffle([...icons, ...icons]);
      deck.forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `mem-card tone-${item.tone}`;
        btn.setAttribute("aria-label", "Hidden card");
        btn.dataset.icon = item.id;
        btn.innerHTML = `
          <div class="mem-inner">
            <div class="mem-face mem-front">M</div>
            <div class="mem-face mem-back" aria-hidden="true">${item.glyph}</div>
          </div>
        `;
        btn.addEventListener("click", () => handleFlip(btn, item));
        board.appendChild(btn);
      });
    }

    function handleFlip(card, item) {
      opts.sfx.unlock();
      if (lock || card.classList.contains("flipped") || card.classList.contains("matched")) return;
      startTimer();
      card.classList.add("flipped");
      card.setAttribute("aria-label", item.id);
      opts.sfx.playClick();
      flipped.push(card);

      if (flipped.length === 2) {
        moves += 1;
        movesEl.textContent = String(moves);
        const [a, b] = flipped;
        if (a.dataset.icon === b.dataset.icon) {
          a.classList.add("matched");
          b.classList.add("matched");
          flipped = [];
          matchedCount += 1;
          pairsEl.textContent = String(matchedCount);
          opts.sfx.playMatch();
          if (matchedCount === icons.length) {
            stopTimer();
            const stars = moves <= 12 ? "⭐⭐⭐" : moves <= 17 ? "⭐⭐" : "⭐";
            msgEl.textContent = `Cleared in ${moves} moves & ${formatTime(seconds)}! ${stars}`;
            opts.sfx.playWin();
          }
        } else {
          lock = true;
          setTimeout(() => {
            a.classList.remove("flipped");
            b.classList.remove("flipped");
            a.setAttribute("aria-label", "Hidden card");
            b.setAttribute("aria-label", "Hidden card");
            flipped = [];
            lock = false;
          }, 680);
        }
      }
    }

    restartBtn.addEventListener("click", () => {
      opts.sfx.playClick();
      buildBoard();
    });

    buildBoard();

    return {
      open() {},
      stop() { stopTimer(); },
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  window.MMDuetGames = {
    createLightningClash,
    createTwinDash,
    createMemorySparks,
  };
})();
