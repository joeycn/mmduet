const STORAGE_KEY = "mmduet_arcade_stats";

const DEFAULT_STATS = {
  cyanWins: 0,
  pinkWins: 0,
  bestDash: 0,
};

export function getStats() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw);
    return {
      cyanWins: Number(parsed.cyanWins) || 0,
      pinkWins: Number(parsed.pinkWins) || 0,
      bestDash: Number(parsed.bestDash) || 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function saveStats(stats) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
  return stats;
}

export function recordClashWin(winner) {
  const stats = getStats();
  if (winner === "cyan") stats.cyanWins += 1;
  else stats.pinkWins += 1;
  return saveStats(stats);
}

export function recordBestDash(score) {
  const stats = getStats();
  if (score > stats.bestDash) {
    stats.bestDash = score;
    return saveStats(stats);
  }
  return stats;
}
