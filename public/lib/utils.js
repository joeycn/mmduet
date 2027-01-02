export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

const VERSION_ID_RE = /^[a-zA-Z0-9._-]{1,80}$/;

export function getActiveVersionId() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("v") || "").trim();
  if (!raw || raw === "head" || !VERSION_ID_RE.test(raw)) {
    return "head";
  }
  return raw;
}

export function getVersionUrl(versionId) {
  const url = new URL(window.location.href);
  if (!versionId || versionId === "head") {
    url.searchParams.delete("v");
  } else {
    url.searchParams.set("v", versionId);
  }
  return url.pathname + url.search;
}
