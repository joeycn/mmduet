import { getVersionUrl } from "./utils.js";

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortVersionLabel(versionId, indexMap) {
  if (versionId === "head") return "head";
  const num = indexMap.get(versionId);
  const suffix = versionId.includes("-") ? versionId.split("-").pop() : versionId.slice(-6);
  return num ? `v${num} · ${suffix}` : suffix;
}

function buildTreeStructure(nodes) {
  const sorted = [...nodes].sort((a, b) =>
    String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
  );

  const indexMap = new Map();
  const knownIds = new Set(["head"]);
  sorted.forEach((n, idx) => {
    indexMap.set(n.versionId, idx + 1);
    knownIds.add(n.versionId);
  });

  const childrenMap = new Map();
  childrenMap.set("head", []);

  for (const node of sorted) {
    const parentId =
      node.parentVersionId && knownIds.has(node.parentVersionId) && node.parentVersionId !== node.versionId
        ? node.parentVersionId
        : "head";
    if (!childrenMap.has(parentId)) childrenMap.set(parentId, []);
    childrenMap.get(parentId).push(node);
  }

  return { childrenMap, indexMap, totalCount: sorted.length };
}

function renderNodeHtml(node, { childrenMap, indexMap, activeVersionId, isRoot = false }) {
  const isActive = node.versionId === activeVersionId;
  const href = getVersionUrl(node.versionId);
  const label = shortVersionLabel(node.versionId, indexMap);
  const children = childrenMap.get(node.versionId) || [];

  const childrenHtml =
    children.length > 0
      ? `<ul class="vtree-branch">${children
          .map((child) => renderNodeHtml(child, { childrenMap, indexMap, activeVersionId }))
          .join("")}</ul>`
      : "";

  const authorHtml = node.createdByUsername
    ? `<span class="vtree-author">by ${escapeHtml(node.createdByUsername)}</span>`
    : "";
  const timeStr = node.updatedAt || node.createdAt;
  const timeHtml = timeStr ? `<span class="vtree-time">${escapeHtml(formatShortTime(timeStr))}</span>` : "";
  const metaRow =
    authorHtml || timeHtml
      ? `<div class="vtree-node-foot">${authorHtml}${timeHtml}</div>`
      : "";

  return `
    <li class="vtree-item${isRoot ? " vtree-root" : ""}">
      <a href="${href}" class="vtree-node${isActive ? " is-active" : ""}${isRoot ? " is-head" : ""}" data-version-id="${escapeHtml(node.versionId)}"${isActive ? ' aria-current="page"' : ""}>
        <div class="vtree-node-top">
          <span class="vtree-dot" aria-hidden="true"></span>
          <span class="vtree-tag">${escapeHtml(label)}</span>
          ${isActive ? '<span class="vtree-active-pill">Active</span>' : ""}
        </div>
        <p class="vtree-summary">${escapeHtml(node.summary || (isRoot ? "Original repo version" : "Game improvement"))}</p>
        ${metaRow}
      </a>
      ${childrenHtml}
    </li>
  `;
}

export function mountVersionTree(
  container,
  { gameId, activeVersionId = "head", onTreeUpdated = null }
) {
  const panel = document.createElement("div");
  panel.className = "version-panel";
  panel.innerHTML = `
    <div class="version-panel-head">
      <div>
        <h2>Version Tree</h2>
        <p class="version-panel-sub">Select a version to play or branch from</p>
      </div>
      <button type="button" class="vtree-refresh-btn" id="vtree-refresh-btn" title="Refresh version tree" aria-label="Refresh version tree">↻</button>
    </div>
    <div class="version-panel-body" id="vtree-body">
      <p class="vtree-loading">Loading versions...</p>
    </div>
  `;

  container.innerHTML = "";
  container.appendChild(panel);

  const bodyEl = panel.querySelector("#vtree-body");
  const refreshBtn = panel.querySelector("#vtree-refresh-btn");

  function renderTree(tree) {
    const nodes = Array.isArray(tree?.nodes) ? tree.nodes : [];
    const { childrenMap, indexMap, totalCount } = buildTreeStructure(nodes);

    const rootNode = {
      versionId: "head",
      summary: "Original repo version",
      createdAt: "",
    };

    const countLabel =
      totalCount === 0
        ? "No saved AI versions yet"
        : `${totalCount} AI ${totalCount === 1 ? "version" : "versions"}`;

    bodyEl.innerHTML = `
      <div class="vtree-meta-bar">${escapeHtml(countLabel)}</div>
      <ul class="vtree-list">
        ${renderNodeHtml(rootNode, { childrenMap, indexMap, activeVersionId, isRoot: true })}
      </ul>
    `;

    if (typeof onTreeUpdated === "function") {
      onTreeUpdated(tree);
    }
  }

  async function refresh() {
    refreshBtn.disabled = true;
    try {
      const res = await fetch(`/api/game-tree?gameId=${encodeURIComponent(gameId)}`, {
        headers: { Accept: "application/json" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tree) {
        throw new Error(data.error || `Failed to load versions (${res.status})`);
      }
      renderTree(data.tree);
    } catch (err) {
      bodyEl.innerHTML = `
        <p class="vtree-error">${escapeHtml(err.message || "Could not load version tree.")}</p>
        <ul class="vtree-list">
          ${renderNodeHtml(
            { versionId: "head", summary: "Original repo version", createdAt: "" },
            { childrenMap: new Map([["head", []]]), indexMap: new Map(), activeVersionId, isRoot: true }
          )}
        </ul>
      `;
    } finally {
      refreshBtn.disabled = false;
    }
  }

  refreshBtn.addEventListener("click", refresh);
  refresh();

  return {
    renderTree,
    refresh,
  };
}
