import { sfx } from "./sfx.js";
import { trackEvent } from "./analytics.js";
import { fetchCurrentUser } from "./auth.js";
import { getVersionUrl } from "./utils.js";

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

function shortVersion(v) {
  if (!v || v === "head") return "head";
  return v.includes("-") ? v.split("-").pop() : v.slice(-8);
}

function loadConversation(storageKey, activeVersionId, userId) {
  const fresh = {
    userId,
    baseVersionId: activeVersionId,
    targetVersionId: null,
    editMode: "create_new",
    messages: [],
  };

  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.messages)) return fresh;
    if (parsed.userId && parsed.userId !== userId) return fresh;

    const belongsToConversation =
      activeVersionId === parsed.baseVersionId ||
      (parsed.targetVersionId && activeVersionId === parsed.targetVersionId);

    if (!belongsToConversation) {
      return fresh;
    }

    return {
      userId,
      baseVersionId: parsed.baseVersionId || activeVersionId,
      targetVersionId: parsed.targetVersionId || null,
      editMode: parsed.editMode === "modify_existing" ? "modify_existing" : "create_new",
      messages: parsed.messages,
    };
  } catch {
    return fresh;
  }
}

function saveConversation(storageKey, state) {
  try {
    window.sessionStorage.setItem(
      storageKey,
      JSON.stringify({
        userId: state.userId,
        baseVersionId: state.baseVersionId,
        targetVersionId: state.targetVersionId,
        editMode: state.editMode,
        messages: state.messages.slice(-40),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function getEligibleLeafNode(tree, versionId, user) {
  if (!tree || !Array.isArray(tree.nodes) || !user || !versionId || versionId === "head") {
    return null;
  }
  const node = tree.nodes.find((n) => n.versionId === versionId);
  if (!node) return null;
  if (!node.createdByUserId || node.createdByUserId !== user.id) return null;
  const hasChildren = tree.nodes.some((n) => n.parentVersionId === versionId);
  if (hasChildren) return null;
  return node;
}

export function mountPromptBox(
  container,
  { gameId, title, activeVersionId = "head", onVersionCreated = null }
) {
  const safeTitle = escapeHtml(title);
  const wrapper = document.createElement("section");
  wrapper.className = "prompt-panel";
  wrapper.setAttribute("aria-labelledby", "prompt-box-heading");

  wrapper.innerHTML = `
    <div class="prompt-head">
      <div>
        <h2 id="prompt-box-heading">Improve ${safeTitle} with MMDUET AI Agent</h2>
        <p class="prompt-sub">Checking access...</p>
      </div>
    </div>
  `;
  container.appendChild(wrapper);

  let latestTree = null;
  let onTreeReady = null;

  function renderProGate(user) {
    const nextParam = encodeURIComponent(window.location.pathname + window.location.search);
    const subCopy = user
      ? `Signed in as <strong>${escapeHtml(user.username)}</strong> (${escapeHtml(user.role)}). Upgrade to Pro to prompt the MMDUET AI Agent and create custom game versions.`
      : `Unlock the MMDUET AI Agent to customize gameplay, visuals, and mechanics for ${safeTitle}.`;

    wrapper.innerHTML = `
      <div class="prompt-head">
        <div>
          <h2 id="prompt-box-heading">Improve ${safeTitle} with MMDUET AI Agent</h2>
          <p class="prompt-sub">${subCopy}</p>
        </div>
        <span class="pill pill-gold">Pro Feature</span>
      </div>
      <div class="pro-gate">
        <a href="/pro" class="btn-primary btn-sm">Become a Pro User →</a>
        ${
          user
            ? ""
            : `<a href="/account?next=${nextParam}" class="btn-ghost btn-sm">Sign In / Register</a>`
        }
      </div>
    `;
  }

  function renderInteractiveBox(user) {
    const storageKey = `mmduet_chat_v3_${gameId}`;
    const state = loadConversation(storageKey, activeVersionId, user.id);

    wrapper.innerHTML = `
      <div class="prompt-head">
        <div>
          <h2 id="prompt-box-heading">Improve ${safeTitle} with MMDUET AI Agent</h2>
          <p class="prompt-sub">Suggest a feature, balance tweak, or bug fix.</p>
        </div>
        <div class="prompt-head-meta">
          <span class="version-badge" id="prompt-version-badge"></span>
          <button type="button" class="prompt-new-btn hidden" id="prompt-new-chat" title="Start a new conversation">New Chat</button>
        </div>
      </div>
      <div class="edit-mode-bar hidden" id="prompt-edit-mode-bar">
        <span class="edit-mode-label">You created this leaf version:</span>
        <div class="edit-mode-choices" role="radiogroup" aria-label="Version update mode">
          <label class="edit-mode-option">
            <input type="radio" name="mmduet-edit-mode" value="modify_existing" />
            <span>Modify this version directly</span>
          </label>
          <label class="edit-mode-option">
            <input type="radio" name="mmduet-edit-mode" value="create_new" checked />
            <span>Create new version</span>
          </label>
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

    const form = wrapper.querySelector("#game-prompt-form");
    const input = wrapper.querySelector("#game-prompt-input");
    const hintEl = wrapper.querySelector("#game-prompt-hint");
    const submitBtn = wrapper.querySelector("#game-prompt-submit");
    const threadEl = wrapper.querySelector("#game-prompt-thread");
    const versionBadgeEl = wrapper.querySelector("#prompt-version-badge");
    const newChatBtn = wrapper.querySelector("#prompt-new-chat");
    const editModeBar = wrapper.querySelector("#prompt-edit-mode-bar");
    const editModeInputs = wrapper.querySelectorAll('input[name="mmduet-edit-mode"]');

    let eligibleLeafNode = null;

    function syncEditModeUI() {
      // Only offer the choice when starting a fresh conversation (no targetVersionId yet)
      // on a version owned by this user that has no child versions.
      eligibleLeafNode = !state.targetVersionId
        ? getEligibleLeafNode(latestTree, state.baseVersionId, user)
        : null;

      if (eligibleLeafNode) {
        editModeBar.classList.remove("hidden");
        editModeInputs.forEach((radio) => {
          radio.checked = radio.value === state.editMode;
        });
      } else {
        editModeBar.classList.add("hidden");
        if (!state.targetVersionId) state.editMode = "create_new";
      }
      updateHeaderState();
    }

    function updateHeaderState() {
      if (state.targetVersionId) {
        versionBadgeEl.innerHTML = `Editing: <code>${escapeHtml(shortVersion(state.targetVersionId))}</code>`;
        versionBadgeEl.title = `Follow-up prompts in this conversation update version ${state.targetVersionId}`;
        versionBadgeEl.classList.remove("version-badge-head");
      } else if (eligibleLeafNode && state.editMode === "modify_existing") {
        versionBadgeEl.innerHTML = `Direct Edit: <code>${escapeHtml(shortVersion(state.baseVersionId))}</code>`;
        versionBadgeEl.title = `Will modify version ${state.baseVersionId} directly (creates a new version if a conflict occurs)`;
        versionBadgeEl.classList.remove("version-badge-head");
      } else {
        versionBadgeEl.innerHTML = `Base: <code>${escapeHtml(shortVersion(state.baseVersionId))}</code>`;
        versionBadgeEl.title = `Next improvement will branch a new version from ${state.baseVersionId}`;
        versionBadgeEl.classList.toggle("version-badge-head", state.baseVersionId === "head");
      }
      newChatBtn.classList.toggle("hidden", state.messages.length === 0);
    }

    editModeInputs.forEach((radio) => {
      radio.addEventListener("change", () => {
        if (radio.checked) {
          state.editMode = radio.value;
          saveConversation(storageKey, state);
          updateHeaderState();
        }
      });
    });

    onTreeReady = () => syncEditModeUI();

    function renderMetaHtml(meta) {
      if (!meta || !meta.versionId) return "";
      const fileNames = (meta.files || []).map((f) => f.path).join(", ");
      const isAlreadyLoaded = activeVersionId === meta.versionId;
      const loadHref = getVersionUrl(meta.versionId);
      const revTag = meta.revisions && meta.revisions > 1 ? ` (rev ${meta.revisions})` : "";

      const actionControl = isAlreadyLoaded
        ? `<button type="button" class="chat-load-link" data-reload-version="true">Reload updated version ↻</button>`
        : `<a href="${loadHref}" class="chat-load-link">Play this version →</a>`;

      return `
        <div class="chat-meta">
          <span><strong>Bucket:</strong> ${escapeHtml(meta.bucket || "mmduet-game")}</span>
          <span><strong>Version:</strong> <code>${escapeHtml(shortVersion(meta.versionId))}${escapeHtml(revTag)}</code></span>
          ${meta.parentVersionId ? `<span><strong>From:</strong> <code>${escapeHtml(shortVersion(meta.parentVersionId))}</code></span>` : ""}
          ${meta.createdByUsername ? `<span><strong>By:</strong> ${escapeHtml(meta.createdByUsername)}</span>` : ""}
          ${fileNames ? `<span><strong>Updated:</strong> <code>${escapeHtml(fileNames)}</code></span>` : ""}
          ${actionControl}
        </div>
      `;
    }

    function senderLabel({ role, action, meta, isError }) {
      if (role === "user") return user.username || "You";
      if (isError) return "MMDUET AI Agent · Error";
      if (action === "refuse") return "MMDUET AI Agent · Out of Scope";
      if (action === "modify") {
        if (meta?.conflictFallback) return "MMDUET AI Agent · New Version (Conflict Avoided)";
        return meta?.reusedVersion
          ? "MMDUET AI Agent · Updated Version in R2"
          : "MMDUET AI Agent · Saved to R2";
      }
      return "MMDUET AI Agent";
    }

    function bindMetaActions(containerEl) {
      containerEl.querySelectorAll("[data-reload-version]").forEach((btn) => {
        btn.addEventListener("click", () => window.location.reload());
      });
    }

    function appendMessage({ role, text, action = "reply", meta = null, isError = false, isPending = false }) {
      threadEl.classList.remove("hidden");

      const row = document.createElement("div");
      row.className = `chat-msg chat-${role}${isError ? " chat-error" : ""}${action === "refuse" ? " chat-refuse" : ""}${isPending ? " chat-pending" : ""}`;

      const isUser = role === "user";
      const avatarHtml = isUser ? USER_ICON_SVG : AGENT_LOGO_HTML;

      row.innerHTML = `
        <div class="chat-avatar chat-avatar-${role}" aria-hidden="true">${avatarHtml}</div>
        <div class="chat-bubble">
          <span class="chat-sender">${escapeHtml(senderLabel({ role, action, meta, isError }))}</span>
          <p class="chat-text">${escapeHtml(text)}</p>
          ${renderMetaHtml(meta)}
        </div>
      `;

      bindMetaActions(row);
      threadEl.appendChild(row);
      threadEl.scrollTop = threadEl.scrollHeight;
      return row;
    }

    function updateMessage(row, { text, action = "reply", meta = null, isError = false }) {
      row.classList.remove("chat-pending");
      if (isError) row.classList.add("chat-error");
      if (action === "refuse") row.classList.add("chat-refuse");

      const senderEl = row.querySelector(".chat-sender");
      const textEl = row.querySelector(".chat-text");
      if (senderEl) senderEl.textContent = senderLabel({ role: "agent", action, meta, isError });
      if (textEl) textEl.textContent = text;

      if (meta && meta.versionId) {
        const bubble = row.querySelector(".chat-bubble");
        if (bubble) {
          bubble.insertAdjacentHTML("beforeend", renderMetaHtml(meta));
          bindMetaActions(bubble);
        }
      }

      threadEl.scrollTop = threadEl.scrollHeight;
    }

    syncEditModeUI();
    for (const msg of state.messages) {
      appendMessage(msg);
    }

    newChatBtn.addEventListener("click", () => {
      sfx.playClick();
      state.baseVersionId = activeVersionId;
      state.targetVersionId = null;
      state.editMode = "create_new";
      state.messages = [];
      saveConversation(storageKey, state);
      threadEl.innerHTML = "";
      threadEl.classList.add("hidden");
      syncEditModeUI();
      input.focus();
    });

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

      const priorHistory = state.messages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.text }));

      const userEntry = { role: "user", text: prompt };
      state.messages.push(userEntry);
      saveConversation(storageKey, state);
      updateHeaderState();
      appendMessage(userEntry);
      input.value = "";

      const pendingRow = appendMessage({ role: "agent", text: "Thinking...", isPending: true });

      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";
      sfx.playClick();

      const effectiveEditMode =
        !state.targetVersionId && eligibleLeafNode ? state.editMode : "create_new";
      const expectedRevision =
        effectiveEditMode === "modify_existing" && eligibleLeafNode
          ? Number(eligibleLeafNode.revisions) || 1
          : null;

      try {
        const res = await fetch("/api/game-prompt", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({
            gameId,
            prompt,
            baseVersionId: state.baseVersionId,
            targetVersionId: state.targetVersionId,
            editMode: effectiveEditMode,
            expectedRevision,
            history: priorHistory,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }

        const replyText = data.reply ?? "OK";
        const action = data.action || "reply";
        const meta =
          action === "modify"
            ? {
                versionId: data.versionId,
                parentVersionId: data.parentVersionId,
                revisions: data.revisions,
                reusedVersion: Boolean(data.reusedVersion),
                conflictFallback: Boolean(data.conflictFallback),
                createdByUsername: data.createdByUsername,
                bucket: data.bucket,
                files: data.files,
              }
            : null;

        if (action === "modify" && data.versionId) {
          state.targetVersionId = data.versionId;
        }
        if (data.tree) {
          latestTree = data.tree;
        }

        state.messages.push({ role: "agent", text: replyText, action, meta });
        saveConversation(storageKey, state);
        syncEditModeUI();

        trackEvent("game_prompt_submit", {
          game_id: gameId,
          base_version: state.baseVersionId,
          target_version: state.targetVersionId || "",
          agent_action: action,
        });

        updateMessage(pendingRow, { text: replyText, action, meta });

        if (action === "modify" && typeof onVersionCreated === "function") {
          onVersionCreated(data.tree, data.versionId);
        }
      } catch (err) {
        const errText = err.message || "Could not reach the game agent.";
        state.messages.push({ role: "agent", text: errText, isError: true });
        saveConversation(storageKey, state);
        updateMessage(pendingRow, { text: errText, isError: true });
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

  fetchCurrentUser().then((user) => {
    if (user && user.canUseAI) {
      renderInteractiveBox(user);
    } else {
      renderProGate(user);
    }
  });

  return {
    setTree(tree) {
      latestTree = tree;
      if (typeof onTreeReady === "function") {
        onTreeReady();
      }
    },
  };
}
