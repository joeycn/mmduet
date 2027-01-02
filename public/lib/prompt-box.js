import { sfx } from "./sfx.js";
import { trackEvent } from "./analytics.js";

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const USER_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
    <circle cx="12" cy="7" r="4"></circle>
  </svg>
`;

const AGENT_LOGO_HTML = `<img src="/assets/logo.svg" alt="mmduet agent" class="chat-avatar-logo" />`;

export function mountPromptBox(container, { gameId, title }) {
  const safeTitle = escapeHtml(title);
  const wrapper = document.createElement("section");
  wrapper.className = "prompt-panel";
  wrapper.setAttribute("aria-labelledby", "prompt-box-heading");

  wrapper.innerHTML = `
    <div class="prompt-head">
      <div>
        <h2 id="prompt-box-heading">Improve ${safeTitle} with MMDUET AI Agent</h2>
        <p class="prompt-sub">Suggest a feature, balance tweak, or bug fix.</p>
      </div>
    </div>
    <form class="prompt-form" id="game-prompt-form" novalidate>
      <label class="sr-only" for="game-prompt-input">Prompt to improve ${safeTitle}</label>
      <textarea
        id="game-prompt-input"
        class="prompt-input"
        rows="3"
        maxlength="2000"
        placeholder="e.g. Add a power-up puck, increase speed curve, or add sound effects..."
      ></textarea>
      <div class="prompt-actions">
        <span class="prompt-hint" id="game-prompt-hint">Press Ctrl/⌘ + Enter to send</span>
        <button type="submit" class="btn-primary btn-sm" id="game-prompt-submit">Send</button>
      </div>
    </form>
    <div class="prompt-thread hidden" id="game-prompt-thread" role="log" aria-live="polite" aria-label="Conversation with game agent"></div>
  `;

  container.appendChild(wrapper);

  const form = wrapper.querySelector("#game-prompt-form");
  const input = wrapper.querySelector("#game-prompt-input");
  const hintEl = wrapper.querySelector("#game-prompt-hint");
  const submitBtn = wrapper.querySelector("#game-prompt-submit");
  const threadEl = wrapper.querySelector("#game-prompt-thread");

  const history = [];

  function appendMessage({ role, text, isError = false, isPending = false }) {
    threadEl.classList.remove("hidden");

    const row = document.createElement("div");
    row.className = `chat-msg chat-${role}${isError ? " chat-error" : ""}${isPending ? " chat-pending" : ""}`;

    const isUser = role === "user";
    const avatarHtml = isUser ? USER_ICON_SVG : AGENT_LOGO_HTML;
    const roleLabel = isUser ? "You" : isError ? "Agent · Error" : "mmduet Agent";

    row.innerHTML = `
      <div class="chat-avatar chat-avatar-${role}" aria-hidden="true">${avatarHtml}</div>
      <div class="chat-bubble">
        <span class="chat-sender">${roleLabel}</span>
        <p class="chat-text">${escapeHtml(text)}</p>
      </div>
    `;

    threadEl.appendChild(row);
    threadEl.scrollTop = threadEl.scrollHeight;
    return row;
  }

  function updateMessage(row, { text, isError = false }) {
    row.classList.remove("chat-pending");
    if (isError) row.classList.add("chat-error");
    const senderEl = row.querySelector(".chat-sender");
    const textEl = row.querySelector(".chat-text");
    if (senderEl) senderEl.textContent = isError ? "Agent · Error" : "mmduet Agent";
    if (textEl) textEl.textContent = text;
    threadEl.scrollTop = threadEl.scrollHeight;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    sfx.unlock();

    const prompt = input.value.trim();
    if (!prompt) {
      hintEl.textContent = "Please enter a prompt before sending.";
      hintEl.classList.add("prompt-hint-error");
      input.focus();
      return;
    }

    hintEl.textContent = "Press Ctrl/⌘ + Enter to send";
    hintEl.classList.remove("prompt-hint-error");

    const priorHistory = history.slice();
    history.push({ role: "user", content: prompt });
    appendMessage({ role: "user", text: prompt });
    input.value = "";

    const pendingRow = appendMessage({ role: "agent", text: "Thinking...", isPending: true });

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending...";
    sfx.playClick();

    try {
      const res = await fetch("/api/game-prompt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ gameId, prompt, history: priorHistory }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const replyText = data.reply ?? "OK";
      history.push({ role: "agent", content: replyText });
      trackEvent("game_prompt_submit", { game_id: gameId });
      updateMessage(pendingRow, { text: replyText });
    } catch (err) {
      updateMessage(pendingRow, {
        text: err.message || "Could not reach the game agent.",
        isError: true,
      });
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Send";
      input.focus();
    }
  }

  form.addEventListener("submit", handleSubmit);
  input.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      form.requestSubmit();
    }
  });
}
