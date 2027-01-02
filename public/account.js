import { initPageShell } from "./lib/shell.js";
import { fetchCurrentUser, registerAccount, loginAccount, logoutAccount } from "./lib/auth.js";

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getSafeNextUrl() {
  const next = new URLSearchParams(window.location.search).get("next") || "";
  if (next.startsWith("/") && !next.startsWith("//")) return next;
  return "/";
}

function renderAuthForms(root, initialTab = "login") {
  const nextUrl = getSafeNextUrl();

  root.innerHTML = `
    <div class="auth-card">
      <div class="auth-tabs" role="tablist">
        <button type="button" class="auth-tab${initialTab === "login" ? " is-active" : ""}" data-tab="login" role="tab">Sign In</button>
        <button type="button" class="auth-tab${initialTab === "register" ? " is-active" : ""}" data-tab="register" role="tab">Register</button>
      </div>

      <form class="auth-form${initialTab === "login" ? "" : " hidden"}" id="form-login">
        <h1>Sign In to mmduet.com</h1>
        <p class="auth-sub">Sign in to manage your games and use Pro AI features.</p>
        <label class="field-label">
          <span>Username or Email</span>
          <input type="text" name="username" required autocomplete="username" placeholder="Enter username or email" />
        </label>
        <label class="field-label">
          <span>Password</span>
          <input type="password" name="password" required autocomplete="current-password" placeholder="Enter password" />
        </label>
        <p class="auth-msg hidden" id="login-msg" role="alert"></p>
        <button type="submit" class="btn-primary">Sign In</button>
      </form>

      <form class="auth-form${initialTab === "register" ? "" : " hidden"}" id="form-register">
        <h1>Create Account</h1>
        <p class="auth-sub">Register a free mmduet.com account. Upgrade to Pro anytime for AI game editing.</p>
        <label class="field-label">
          <span>Username</span>
          <input type="text" name="username" required minlength="3" maxlength="32" autocomplete="username" placeholder="letters, numbers, _, ., -" />
        </label>
        <label class="field-label">
          <span>Email (optional)</span>
          <input type="email" name="email" autocomplete="email" placeholder="you@example.com" />
        </label>
        <label class="field-label">
          <span>Password</span>
          <input type="password" name="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters" />
        </label>
        <p class="auth-msg hidden" id="register-msg" role="alert"></p>
        <button type="submit" class="btn-primary">Create Account</button>
      </form>
    </div>
  `;

  const tabs = root.querySelectorAll(".auth-tab");
  const loginForm = root.querySelector("#form-login");
  const registerForm = root.querySelector("#form-register");
  const loginMsg = root.querySelector("#login-msg");
  const registerMsg = root.querySelector("#register-msg");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      tabs.forEach((t) => t.classList.toggle("is-active", t === tab));
      loginForm.classList.toggle("hidden", target !== "login");
      registerForm.classList.toggle("hidden", target !== "register");
    });
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginMsg.classList.add("hidden");
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await loginAccount({
        username: loginForm.username.value,
        password: loginForm.password.value,
      });
      window.location.href = nextUrl;
    } catch (err) {
      loginMsg.textContent = err.message;
      loginMsg.classList.remove("hidden");
      btn.disabled = false;
    }
  });

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    registerMsg.classList.add("hidden");
    const btn = registerForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await registerAccount({
        username: registerForm.username.value,
        email: registerForm.email.value,
        password: registerForm.password.value,
      });
      window.location.href = nextUrl;
    } catch (err) {
      registerMsg.textContent = err.message;
      registerMsg.classList.remove("hidden");
      btn.disabled = false;
    }
  });
}

async function mountAdminUsersPanel(panelEl) {
  panelEl.innerHTML = `<p class="auth-sub">Loading users...</p>`;
  try {
    const res = await fetch("/api/admin/users", { credentials: "same-origin" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load users.");

    const rowsHtml = (data.users || [])
      .map(
        (u) => `
        <tr>
          <td><strong>${escapeHtml(u.username)}</strong>${u.email ? `<div class="admin-email">${escapeHtml(u.email)}</div>` : ""}</td>
          <td><span class="role-tag role-${escapeHtml(u.role)}">${escapeHtml(u.role)}</span></td>
          <td>
            <select class="admin-role-select" data-username="${escapeHtml(u.username)}">
              <option value="free"${u.role === "free" ? " selected" : ""}>free</option>
              <option value="pro"${u.role === "pro" ? " selected" : ""}>pro</option>
              <option value="admin"${u.role === "admin" ? " selected" : ""}>admin</option>
            </select>
          </td>
        </tr>
      `
      )
      .join("");

    panelEl.innerHTML = `
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr><th>User</th><th>Role</th><th>Change Role</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <p class="auth-msg hidden" id="admin-role-msg" role="status"></p>
    `;

    const msgEl = panelEl.querySelector("#admin-role-msg");
    panelEl.querySelectorAll(".admin-role-select").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const username = sel.dataset.username;
        const role = sel.value;
        sel.disabled = true;
        msgEl.classList.add("hidden");
        try {
          const r = await fetch("/api/admin/users/role", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ username, role }),
          });
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || "Role update failed.");
          await mountAdminUsersPanel(panelEl);
        } catch (err) {
          msgEl.textContent = err.message;
          msgEl.classList.remove("hidden");
          sel.disabled = false;
        }
      });
    });
  } catch (err) {
    panelEl.innerHTML = `<p class="auth-msg">${escapeHtml(err.message)}</p>`;
  }
}

function renderProfile(root, user) {
  root.innerHTML = `
    <div class="auth-card auth-card-wide">
      <div class="profile-head">
        <div>
          <h1>${escapeHtml(user.username)}</h1>
          <p class="auth-sub">${user.email ? escapeHtml(user.email) : "mmduet.com account"}</p>
        </div>
        <span class="role-tag role-${escapeHtml(user.role)} role-tag-lg">${escapeHtml(user.role)}</span>
      </div>

      <div class="profile-status">
        ${
          user.canUseAI
            ? `<p>Your <strong>${escapeHtml(user.role)}</strong> role has full access to the <strong>MMDUET AI Game Agent</strong> on every game page.</p>`
            : `<p>Your account is currently on the <strong>free</strong> tier. Upgrade to <strong>Pro</strong> to customize games with the MMDUET AI Agent.</p>
               <a href="/pro" class="btn-primary btn-sm">Become a Pro User →</a>`
        }
      </div>

      <div class="profile-actions">
        <a href="/" class="btn-ghost btn-sm">← Back to Games</a>
        <button type="button" class="btn-ghost btn-sm" id="btn-logout">Sign Out</button>
      </div>

      ${
        user.role === "admin"
          ? `<div class="admin-panel">
               <h2>Admin · Manage User Roles</h2>
               <div id="admin-users-body"></div>
             </div>`
          : ""
      }
    </div>
  `;

  root.querySelector("#btn-logout").addEventListener("click", async () => {
    await logoutAccount();
    window.location.reload();
  });

  if (user.role === "admin") {
    mountAdminUsersPanel(root.querySelector("#admin-users-body"));
  }
}

initPageShell({ navLabel: "Arcade", navHref: "/" });

const root = document.getElementById("account-root");
const tabParam = new URLSearchParams(window.location.search).get("tab");

fetchCurrentUser(true).then((user) => {
  if (user) renderProfile(root, user);
  else renderAuthForms(root, tabParam === "register" ? "register" : "login");
});
