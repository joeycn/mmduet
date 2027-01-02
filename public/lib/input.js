function isEditableTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function createKeyTracker(preventedCodes = [], onKeyDownCallback = null) {
  const keys = Object.create(null);
  const preventSet = new Set(preventedCodes);

  function onKeyDown(e) {
    if (isEditableTarget(e.target)) return;
    keys[e.code] = true;
    if (preventSet.has(e.code)) {
      e.preventDefault();
    }
    if (onKeyDownCallback) onKeyDownCallback(e);
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  return {
    keys,
    isDown(code) {
      return Boolean(keys[code]);
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    },
  };
}

export function bindHoldButton(el, onChange) {
  const down = (e) => {
    e.preventDefault();
    onChange(true);
  };
  const up = () => onChange(false);

  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointerleave", up);
  el.addEventListener("pointercancel", up);

  return () => {
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointerleave", up);
    el.removeEventListener("pointercancel", up);
  };
}
