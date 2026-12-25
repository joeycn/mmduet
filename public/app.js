(function () {
  "use strict";

  /* ==================== WEB AUDIO API SYNTH SFX ==================== */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) this.unlock();
      return this.enabled;
    }

    ready() {
      return this.enabled && this.ctx && this.ctx.state === "running";
    }

    tone(freq, dur, type = "triangle", gainPeak = 0.08, endFreq = null) {
      if (!this.ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    noiseBurst(dur = 0.25, gainPeak = 0.1) {
      if (!this.ready()) return;
      const now = this.ctx.currentTime;
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainPeak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    }

    playClash() {
      this.tone(180, 0.42, "sawtooth", 0.09, 42);
      this.tone(620, 0.18, "triangle", 0.06, 120);
      this.noiseBurst(0.28, 0.12);
    }

    playClick() {
      this.tone(520, 0.06, "sine", 0.045, 720);
    }

    playBounce(freq = 380) {
      this.tone(freq, 0.07, "triangle", 0.05, freq * 0.72);
    }

    playHit(pitch = 1) {
      this.tone(320 * pitch, 0.09, "square", 0.045, 520 * pitch);
    }

    playGoal() {
      this.tone(190, 0.28, "sawtooth", 0.08, 65);
      this.noiseBurst(0.18, 0.08);
    }

    playMatch() {
      this.tone(523.25, 0.12, "triangle", 0.06, 659.25);
      setTimeout(() => this.tone(783.99, 0.18, "triangle", 0.06, 1046.5), 75);
    }

    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        setTimeout(() => this.tone(n, 0.22, "triangle", 0.065), idx * 90);
      });
    }
  }

  const sfx = new SoundEngine();

  /* ==================== AMBIENT BACKGROUND SPARKS ==================== */
  const bgCanvas = document.getElementById("bg-sparks");
  const bgCtx = bgCanvas.getContext("2d");
  const ambient = [];

  function resizeBg() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
  }
  resizeBg();
  window.addEventListener("resize", resizeBg);

  const colors = ["#00d4ff", "#ff2a85", "#ffbe0b"];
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

  function tickBg() {
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    for (let i = 0; i < ambient.length; i++) {
      const p = ambient[i];
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      if (p.y < -10) {
        p.y = bgCanvas.height + 10;
        p.x = Math.random() * bgCanvas.width;
      }
      if (p.x < -10) p.x = bgCanvas.width + 10;
      if (p.x > bgCanvas.width + 10) p.x = -10;
      bgCtx.globalAlpha = p.a;
      bgCtx.fillStyle = p.c;
      bgCtx.beginPath();
      bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      bgCtx.fill();
    }
    bgCtx.globalAlpha = 1;
    requestAnimationFrame(tickBg);
  }
  tickBg();

  /* ==================== CLASH SPARK PARTICLE BURST ==================== */
  const clashCanvas = document.getElementById("clash-canvas");
  const clashCtx = clashCanvas.getContext("2d");
  const burstParticles = [];
  let burstActive = false;

  function resizeClashCanvas() {
    const rect = clashCanvas.parentElement.getBoundingClientRect();
    clashCanvas.width = Math.max(300, Math.floor(rect.width + 40));
    clashCanvas.height = Math.max(300, Math.floor(rect.height + 80));
  }
  window.addEventListener("resize", resizeClashCanvas);

  function fireClashSparks() {
    resizeClashCanvas();
    const cx = clashCanvas.width / 2;
    const cy = Math.min(clashCanvas.height * 0.38, 250);
    burstParticles.length = 0;

    for (let i = 0; i < 68; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 130 + Math.random() * 520;
      const palette = i % 3 === 0 ? "#00e5ff" : i % 3 === 1 ? "#ff2a85" : "#fff6b3";
      burstParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.55,
        maxLife: 1.0,
        size: 1.8 + Math.random() * 3.8,
        color: palette,
      });
    }

    if (!burstActive) {
      burstActive = true;
      let prev = performance.now();
      function step(now) {
        const dt = Math.min(0.032, (now - prev) / 1000);
        prev = now;
        clashCtx.clearRect(0, 0, clashCanvas.width, clashCanvas.height);

        for (let i = burstParticles.length - 1; i >= 0; i--) {
          const p = burstParticles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy = p.vy * 0.94 + 260 * dt;
          p.life -= dt;
          if (p.life <= 0) {
            burstParticles.splice(i, 1);
            continue;
          }
          const alpha = Math.max(0, p.life / p.maxLife);
          clashCtx.save();
          clashCtx.globalAlpha = alpha;
          clashCtx.fillStyle = p.color;
          clashCtx.shadowColor = p.color;
          clashCtx.shadowBlur = 10;
          clashCtx.beginPath();
          clashCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          clashCtx.fill();
          clashCtx.restore();
        }

        if (burstParticles.length > 0) {
          requestAnimationFrame(step);
        } else {
          burstActive = false;
          clashCtx.clearRect(0, 0, clashCanvas.width, clashCanvas.height);
        }
      }
      requestAnimationFrame(step);
    }
  }

  /* ==================== INTRO ANIMATION TIMELINE ==================== */
  const heroStage = document.getElementById("hero-stage");
  const flashEl = document.getElementById("clash-flash");
  let introTimers = [];

  function clearIntroTimers() {
    introTimers.forEach((id) => clearTimeout(id));
    introTimers = [];
  }

  function playIntro(withSound = false) {
    clearIntroTimers();
    if (withSound) sfx.unlock();

    heroStage.classList.remove("intro-fly", "intro-bolt", "intro-done", "shake");
    flashEl.classList.remove("flash-active");
    heroStage.classList.add("intro-ready");

    // Force reflow so restart replays cleanly
    void heroStage.offsetWidth;

    introTimers.push(
      setTimeout(() => {
        heroStage.classList.add("intro-fly");
      }, 60)
    );

    // Impact moment: flash + shake + sparks + bolt cracks down
    introTimers.push(
      setTimeout(() => {
        heroStage.classList.add("intro-bolt", "shake");
        flashEl.classList.add("flash-active");
        fireClashSparks();
        sfx.playClash();
        setTimeout(() => flashEl.classList.remove("flash-active"), 130);
      }, 500)
    );

    // Lock-in & wordmark reveal
    introTimers.push(
      setTimeout(() => {
        heroStage.classList.add("intro-done");
      }, 760)
    );
  }


  /* ==================== SPLASH SCREEN CONTROLLER ==================== */
  const splashScreen = document.getElementById("splash-screen");
  const splashGif = document.getElementById("splash-gif");
  const splashBaseSrc = splashGif ? splashGif.getAttribute("src") : "";
  let splashTimer = null;

  function hideSplash() {
    if (!splashScreen) return;
    clearTimeout(splashTimer);
    splashTimer = null;
    splashScreen.classList.add("splash-hidden");
  }

  function showSplash(restartGif = false) {
    if (!splashScreen) return;
    clearTimeout(splashTimer);
    if (restartGif && splashGif && splashBaseSrc && !splashBaseSrc.startsWith("data:")) {
      splashGif.setAttribute("src", splashBaseSrc + "?t=" + Date.now());
    } else if (restartGif && splashGif && splashBaseSrc.startsWith("data:")) {
      // Force GIF animation restart in browsers when inlined as data URI
      splashGif.setAttribute("src", "");
      requestAnimationFrame(() => splashGif.setAttribute("src", splashBaseSrc));
    }
    splashScreen.classList.remove("splash-hidden");
    splashTimer = setTimeout(hideSplash, 3200);
  }

  if (splashScreen) {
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

  /* ==================== SOUND TOGGLE & NAVIGATION ==================== */
  const soundBtn = document.getElementById("btn-sound-toggle");
  const soundLabel = soundBtn.querySelector(".sound-label");

  function updateSoundUI() {
    soundBtn.classList.toggle("muted", !sfx.enabled);
    soundBtn.setAttribute("aria-pressed", String(sfx.enabled));
    if (soundLabel) soundLabel.textContent = sfx.enabled ? "SFX On" : "Muted";
  }

  soundBtn.addEventListener("click", () => {
    sfx.toggle();
    updateSoundUI();
    if (sfx.enabled) sfx.playClick();
  });

  // Unlock Web Audio cleanly on first interaction anywhere
  window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });

  document.getElementById("btn-replay-intro").addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    showSplash(true); playIntro(true);
  });

  document.getElementById("btn-enter-arcade").addEventListener("click", () => {
    sfx.unlock();
    sfx.playClick();
    document.getElementById("arcade").scrollIntoView({ behavior: "smooth" });
  });

  document.getElementById("btn-nav-arcade").addEventListener("click", () => {
    sfx.unlock();
    sfx.playClick();
    document.getElementById("arcade").scrollIntoView({ behavior: "smooth" });
  });

  document.getElementById("brand-home-link").addEventListener("click", (e) => {
    e.preventDefault();
    sfx.playClick();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* ==================== ARCADE CONTROLLER ==================== */
  const gameGrid = document.getElementById("game-grid");
  const gameStage = document.getElementById("game-stage");
  const stageTitle = document.getElementById("stage-game-title");
  const backBtn = document.getElementById("btn-back-lobby");
  const statCyan = document.getElementById("stat-cyan");
  const statPink = document.getElementById("stat-pink");
  const statDash = document.getElementById("stat-dash");

  const panels = {
    clash: document.getElementById("panel-clash"),
    dash: document.getElementById("panel-dash"),
    memory: document.getElementById("panel-memory"),
  };

  const titles = {
    clash: "Lightning Clash",
    dash: "Twin Dash",
    memory: "Memory Sparks",
  };

  let activeGame = null;
  let cyanWins = 0;
  let pinkWins = 0;
  let bestDash = 0;

  const gameInstances = {
    clash: window.MMDuetGames.createLightningClash({
      sfx,
      isActive: () => activeGame === "clash",
      onWin(winner) {
        if (winner === "cyan") {
          cyanWins += 1;
          statCyan.textContent = String(cyanWins);
        } else {
          pinkWins += 1;
          statPink.textContent = String(pinkWins);
        }
      },
    }),
    dash: window.MMDuetGames.createTwinDash({
      sfx,
      isActive: () => activeGame === "dash",
      onBestDash(score) {
        if (score > bestDash) {
          bestDash = score;
          statDash.textContent = String(bestDash);
        }
      },
    }),
    memory: window.MMDuetGames.createMemorySparks({
      sfx,
      isActive: () => activeGame === "memory",
    }),
  };

  function openGame(name) {
    sfx.unlock();
    sfx.playClick();
    Object.keys(gameInstances).forEach((k) => {
      if (k !== name) gameInstances[k].stop();
      panels[k].classList.toggle("hidden", k !== name);
    });
    activeGame = name;
    stageTitle.textContent = titles[name] || "Arcade";
    gameGrid.classList.add("hidden");
    gameStage.classList.remove("hidden");
    gameInstances[name].open();
    gameStage.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function closeGame() {
    sfx.playClick();
    Object.keys(gameInstances).forEach((k) => gameInstances[k].stop());
    activeGame = null;
    gameStage.classList.add("hidden");
    gameGrid.classList.remove("hidden");
  }

  document.querySelectorAll("[data-launch]").forEach((btn) => {
    btn.addEventListener("click", () => openGame(btn.getAttribute("data-launch")));
  });

  backBtn.addEventListener("click", closeGame);

  // Trigger intro on load
  window.addEventListener("load", () => {
    updateSoundUI();
    showSplash(false); playIntro(false);
  });
})();
