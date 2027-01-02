let cachedUserPromise = null;

export function fetchCurrentUser(forceRefresh = false) {
  if (!forceRefresh && cachedUserPromise) {
    return cachedUserPromise;
  }

  cachedUserPromise = fetch("/api/auth/me", {
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  })
    .then((res) => (res.ok ? res.json() : { user: null }))
    .then((data) => data?.user || null)
    .catch(() => null);

  return cachedUserPromise;
}

export function clearUserCache() {
  cachedUserPromise = null;
}

export async function registerAccount({ username, email, password }) {
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ username, email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Registration failed (${res.status})`);
  clearUserCache();
  return data.user;
}

export async function loginAccount({ username, password }) {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Sign in failed (${res.status})`);
  clearUserCache();
  return data.user;
}

export async function logoutAccount() {
  await fetch("/api/auth/logout", {
    method: "POST",
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  }).catch(() => {});
  clearUserCache();
}
