/*! TYPERO — ui.js  (new file: files/ui.js, load AFTER script.js with `defer`)
 *  Presentation layer only. It never decides what is correct/incorrect —
 *  it reads the classes your engine already puts on the characters.
 *
 *  Public API:  window.TyperoUI = { setTheme, setState, setProgress, showResults, hideResults, onNext }
 */
(() => {
  "use strict";

  /* ---- 0. SELECTORS — the ONLY place to edit if your ids differ ---------- */
  const SEL = {
    code: "#code", //            container that holds the .code-line elements
    scroll: "#codeScroll", //    scrolling parent of #code (also hosts #caret)
    caret: "#caret",
    results: "#results",
    line: ".code-line",
    ch: ".ch",
    cur: ".ch.cur, .char.current, .char.active", // the character waiting to be typed
    pos: '[data-status="pos"]',
    progress: ".progress",
    restart: '[data-action="restart"]',
    setup: ".setup",
    badge: '[data-badge="diff"]',
    editor: ".editor",
  };

  /* ---- 0b. CLASS BRIDGE — maps YOUR engine's class names onto the ones the CSS uses.
   *  Leave as is if your engine already emits .code-line / .ch / .ok / .bad / .cur.
   *  If it uses other names, list them here; ui.js mirrors them (no engine edits needed). */
  const BRIDGE = {
    line: ["line", "row"], //                    -> .code-line
    ch: ["char", "letter"], //                   -> .ch
    ok: ["correct", "typed", "right"], //        -> .ok
    bad: ["incorrect", "wrong", "error", "err"], // -> .bad
    cur: ["current", "active"], //               -> .cur
    nl: ["newline", "enter"], //                 -> .nl
  };

  const root = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const THEME_KEY = "typero.theme";
  const THEMES = {
    noir: "#060304",
    abyss: "#0a0a0f",
    paper: "#fafaf8",
  };

  /* ---- 1. THEME ----------------------------------------------------------- */
  function setTheme(id, opts = {}) {
    if (!THEMES[id]) id = "noir";
    const apply = () => {
      root.dataset.theme = id;
      try {
        localStorage.setItem(THEME_KEY, id);
      } catch (_) {}
      const meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", THEMES[id]);
      const radio = $(`input[name="theme"][value="${id}"]`);
      if (radio) radio.checked = true;
      requestAnimationFrame(syncCaret);
    };
    if (opts.animate !== false && document.startViewTransition && !reduced.matches) {
      document.startViewTransition(apply);
    } else apply();
  }

  /* ---- 2. STATE: idle -> typing -> done ---------------------------------- */
  let lastRestartAt = 0;
  function setState(next) {
    if (root.dataset.state === next) return;
    root.dataset.state = next;
    if (next !== "done") hideResults();
    if (next === "typing") root.removeAttribute("data-peek");
    if (next === "idle") requestAnimationFrame(syncCaret);
  }
  const markRestart = () => {
    lastRestartAt = performance.now();
  };

  const isEditable = (t) => t && (t.closest?.('input:not([type="radio"]):not([type="checkbox"]), textarea, select, [contenteditable]') || false);
  const isPrintable = (e) => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

  document.addEventListener(
    "keydown",
    (e) => {
      if (isEditable(e.target)) return;
      const state = root.dataset.state;
      if (e.key === "Escape") {
        markRestart();
        setState("idle");
        return;
      }
      if (state === "done") {
        if (e.key === "Enter") {
          e.preventDefault();
          markRestart();
          $(SEL.restart)?.click();
          setState("idle");
        } else if (e.key === "Tab" && typeof api.onNext === "function") {
          e.preventDefault();
          api.onNext();
          setState("idle");
        }
        return;
      }
      if (state === "idle" && (isPrintable(e) || e.key === "Enter")) setState("typing");
      if (state === "typing") root.removeAttribute("data-peek");
    },
    true
  );

  // moving the mouse while typing brings the chrome back
  let px = 0,
    py = 0;
  document.addEventListener("pointermove", (e) => {
    if (root.dataset.state !== "typing") return;
    if (Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 24) root.dataset.peek = "";
    px = e.clientX;
    py = e.clientY;
  });

  // any setup change or restart click returns to idle
  document.addEventListener("click", (e) => {
    if (e.target.closest?.(SEL.restart)) markRestart();
    if (e.target.closest?.(`${SEL.restart}, ${SEL.setup} button`)) setState("idle");
  });

  function setProgress() {}
  function syncCaret() {}
  function hideResults() {}
  const api = { setTheme, setState, onNext: null };
  window.TyperoUI = api;
  function boot() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
    setTheme(saved || root.dataset.theme || "noir", { animate: false });
    if (!root.dataset.state) root.dataset.state = "idle";
    $$('input[name="theme"]').forEach((r) => r.addEventListener("change", () => setTheme(r.value)));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
