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

  const api = { setTheme };
  window.TyperoUI = api;
  function boot() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
    setTheme(saved || root.dataset.theme || "noir", { animate: false });
    $$('input[name="theme"]').forEach((r) => r.addEventListener("change", () => setTheme(r.value)));
  }
  function syncCaret() {}
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
