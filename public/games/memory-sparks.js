import { sfx } from "../lib/sfx.js";
import { trackEvent } from "../lib/analytics.js";
import { shuffle, formatTime } from "../lib/utils.js";
import { initPageShell, mountGameStage } from "../lib/shell.js";

const PANEL_HTML = `
  <div class="hud-row">
    <div class="score-box cyan-text">MOVES <span id="mem-moves">0</span></div>
    <div class="score-box gold-text">PAIRS <span id="mem-pairs">0</span>/8</div>
    <div class="score-box pink-text">TIME <span id="mem-time">00:00</span></div>
  </div>
  <div class="memory-board" id="memory-board" role="grid" aria-label="Memory Sparks matching grid"></div>
  <div class="memory-footer">
    <span class="hud-sub" id="mem-message">Find all 8 glowing duet pairs!</span>
    <button type="button" class="btn-ghost btn-sm" id="mem-restart-btn">Shuffle &amp; Restart</button>
  </div>
`;

const ICONS = [
  { id: "bolt", glyph: "⚡", tone: "gold" },
  { id: "star", glyph: "✦", tone: "gold" },
  { id: "diamond", glyph: "◆", tone: "cyan" },
  { id: "wave", glyph: "◈", tone: "cyan" },
  { id: "heart", glyph: "♥", tone: "pink" },
  { id: "crown", glyph: "♛", tone: "pink" },
  { id: "comet", glyph: "★", tone: "cyan" },
  { id: "moon", glyph: "☾", tone: "pink" },
];

export function mountMemorySparks(container) {
  mountGameStage(container, { gameId: "memory", title: "Memory Sparks", bodyHtml: PANEL_HTML });

  const board = document.getElementById("memory-board");
  const movesEl = document.getElementById("mem-moves");
  const pairsEl = document.getElementById("mem-pairs");
  const timeEl = document.getElementById("mem-time");
  const msgEl = document.getElementById("mem-message");
  const restartBtn = document.getElementById("mem-restart-btn");

  let flipped = [];
  let matchedCount = 0;
  let moves = 0;
  let lock = false;
  let seconds = 0;
  let timerId = null;
  let started = false;

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    if (started) return;
    started = true;
    trackEvent("game_start", { game_id: "memory" });
    timerId = setInterval(() => {
      seconds += 1;
      timeEl.textContent = formatTime(seconds);
    }, 1000);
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

    const deck = shuffle([...ICONS, ...ICONS]);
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
    sfx.unlock();
    if (lock || card.classList.contains("flipped") || card.classList.contains("matched")) return;
    startTimer();
    card.classList.add("flipped");
    card.setAttribute("aria-label", item.id);
    sfx.playClick();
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
        sfx.playMatch();
        if (matchedCount === ICONS.length) {
          stopTimer();
          const stars = moves <= 12 ? "⭐⭐⭐" : moves <= 17 ? "⭐⭐" : "⭐";
          msgEl.textContent = `Cleared in ${moves} moves & ${formatTime(seconds)}! ${stars}`;
          sfx.playWin();
          trackEvent("game_complete", {
            game_id: "memory",
            moves,
            seconds,
            stars: moves <= 12 ? 3 : moves <= 17 ? 2 : 1,
          });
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
    sfx.playClick();
    buildBoard();
  });

  buildBoard();
}

initPageShell({ navLabel: "All Games", navHref: "/" });
mountMemorySparks(document.getElementById("game-root"));
