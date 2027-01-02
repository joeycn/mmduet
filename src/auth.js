const SESSION_COOKIE_NAME = "mmduet_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERATIONS = 100000;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = new Set(["free", "pro", "admin"]);

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(digest));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 500000) return false;

  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    keyMaterial,
    expected.length * 8
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

export function canUseAI(user) {
  return Boolean(user && (user.role === "pro" || user.role === "admin"));
}

function formatPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email || null,
    role: row.role,
    canUseAI: row.role === "pro" || row.role === "admin",
    createdAt: row.created_at,
  };
}

function parseCookies(cookieHeader) {
  const map = Object.create(null);
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  }
  return map;
}

function buildSessionCookie(token, requestUrl, maxAgeSeconds = SESSION_TTL_SECONDS) {
  const isHttps = new URL(requestUrl).protocol === "https:";
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

async function createSession(userId, requestUrl, env) {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = toHex(tokenBytes);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  await env.mmduet_game_db
    .prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, now.toISOString(), expires.toISOString())
    .run();

  return buildSessionCookie(token, requestUrl, SESSION_TTL_SECONDS);
}

export async function getSessionUser(request, env) {
  if (!env.mmduet_game_db) return null;
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const tokenHash = await sha256Hex(token);
  const nowIso = new Date().toISOString();

  const row = await env.mmduet_game_db
    .prepare(
      `SELECT u.id, u.username, u.email, u.role, u.created_at
       FROM sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`
    )
    .bind(tokenHash, nowIso)
    .first();

  return formatPublicUser(row);
}

export async function registerUser({ username, email, password, requestUrl, env }) {
  const cleanUser = typeof username === "string" ? username.trim() : "";
  const cleanEmail = typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null;
  const cleanPass = typeof password === "string" ? password : "";

  if (!USERNAME_RE.test(cleanUser)) {
    return {
      ok: false,
      status: 400,
      error: "Username must be 3–32 characters using letters, numbers, _, ., or -.",
    };
  }
  if (cleanEmail && !EMAIL_RE.test(cleanEmail)) {
    return { ok: false, status: 400, error: "Please enter a valid email address." };
  }
  if (cleanPass.length < 8 || cleanPass.length > 128) {
    return { ok: false, status: 400, error: "Password must be between 8 and 128 characters." };
  }

  const existing = await env.mmduet_game_db
    .prepare("SELECT id, username, email FROM users WHERE username = ? OR (? IS NOT NULL AND email = ?) LIMIT 1")
    .bind(cleanUser, cleanEmail, cleanEmail)
    .first();

  if (existing) {
    return {
      ok: false,
      status: 409,
      error:
        existing.username.toLowerCase() === cleanUser.toLowerCase()
          ? "That username is already taken."
          : "That email is already registered.",
    };
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(cleanPass);
  const now = new Date().toISOString();

  await env.mmduet_game_db
    .prepare(
      "INSERT INTO users (id, username, email, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'free', ?, ?)"
    )
    .bind(id, cleanUser, cleanEmail, passwordHash, now, now)
    .run();

  const setCookie = await createSession(id, requestUrl, env);
  const user = formatPublicUser({
    id,
    username: cleanUser,
    email: cleanEmail,
    role: "free",
    created_at: now,
  });

  return { ok: true, status: 201, user, setCookie };
}

export async function loginUser({ username, password, requestUrl, env }) {
  const identifier = typeof username === "string" ? username.trim() : "";
  const cleanPass = typeof password === "string" ? password : "";

  if (!identifier || !cleanPass) {
    return { ok: false, status: 400, error: "Username and password are required." };
  }

  const row = await env.mmduet_game_db
    .prepare(
      "SELECT id, username, email, password_hash, role, created_at FROM users WHERE username = ? OR email = ? LIMIT 1"
    )
    .bind(identifier, identifier.toLowerCase())
    .first();

  if (!row) {
    return { ok: false, status: 401, error: "Invalid username or password." };
  }

  const valid = await verifyPassword(cleanPass, row.password_hash);
  if (!valid) {
    return { ok: false, status: 401, error: "Invalid username or password." };
  }

  const setCookie = await createSession(row.id, requestUrl, env);
  return { ok: true, status: 200, user: formatPublicUser(row), setCookie };
}

export async function logoutUser(request, env) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE_NAME];
  if (token && env.mmduet_game_db) {
    const tokenHash = await sha256Hex(token);
    await env.mmduet_game_db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return buildSessionCookie("", request.url, 0);
}

export async function listUsers(env) {
  const { results } = await env.mmduet_game_db
    .prepare("SELECT id, username, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 100")
    .all();
  return (results || []).map(formatPublicUser);
}

export async function updateUserRole({ username, role, env }) {
  const cleanUser = typeof username === "string" ? username.trim() : "";
  const cleanRole = typeof role === "string" ? role.trim().toLowerCase() : "";

  if (!cleanUser || !VALID_ROLES.has(cleanRole)) {
    return { ok: false, status: 400, error: "Provide a valid username and role ('free', 'pro', or 'admin')." };
  }

  const now = new Date().toISOString();
  const res = await env.mmduet_game_db
    .prepare("UPDATE users SET role = ?, updated_at = ? WHERE username = ?")
    .bind(cleanRole, now, cleanUser)
    .run();

  if (!res.meta?.changes) {
    return { ok: false, status: 404, error: `User "${cleanUser}" not found.` };
  }

  const updated = await env.mmduet_game_db
    .prepare("SELECT id, username, email, role, created_at FROM users WHERE username = ? LIMIT 1")
    .bind(cleanUser)
    .first();

  return { ok: true, status: 200, user: formatPublicUser(updated) };
}
