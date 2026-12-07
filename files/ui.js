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

  /* ---- 2b. CLASS BRIDGE implementation --------------------------------- */
  const anyOf = (el, list) => list.some((c) => el.classList.contains(c));
  const sel = (list) => list.map((c) => "." + c).join(",");
  // only touch the class list when it really changes, otherwise the observer would loop
  const ensure = (el, cls, on) => {
    if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
  };
  function bridgeChar(el) {
    // only manage elements whose engine uses alias names; canonical-class engines are left alone
    if (!anyOf(el, BRIDGE.ch)) return;
    ensure(el, "ch", true);
    for (const k of ["ok", "bad", "cur", "nl"]) {
      if (BRIDGE[k].length) ensure(el, k, anyOf(el, BRIDGE[k]));
    }
  }
  function bridgeAll(host) {
    $$(sel(BRIDGE.line), host).forEach((l) => ensure(l, "code-line", true));
    $$(sel(BRIDGE.ch), host).forEach(bridgeChar);
  }

  /* ---- 3. CARET + STATUS + PROGRESS + AUTO-SCROLL ------------------------- */
  const code = () => $(SEL.code);
  const scroller = () => $(SEL.scroll);
  const caret = () => $(SEL.caret);

  function setProgress(p) {
    const bar = $(SEL.progress);
    if (!bar) return;
    p = Math.max(0, Math.min(1, p));
    bar.style.setProperty("--p", p.toFixed(4));
    bar.setAttribute("aria-valuenow", String(Math.round(p * 100)));
  }

  let queued = false;
  function syncCaret() {
    queued = false;
    const host = code();
    const box = scroller();
    const el = caret();
    if (!host || !box || !el) return;

    const all = $$(SEL.ch, host);
    if (!all.length) {
      el.classList.remove("is-on");
      return;
    }
    let cur = $(SEL.cur, host);
    let atEnd = false;
    if (!cur) {
      cur = all[all.length - 1];
      atEnd = true;
    }

    const r = cur.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const x = r.left - b.left + box.scrollLeft + (atEnd ? r.width : 0);
    const y = r.top - b.top + box.scrollTop;
    el.style.setProperty("--cx", x.toFixed(1) + "px");
    el.style.setProperty("--cy", y.toFixed(1) + "px");
    el.style.setProperty("--cw", r.width.toFixed(1) + "px");
    el.style.setProperty("--ch", r.height.toFixed(1) + "px");
    el.classList.add("is-on");

    // keep the active line in a comfortable band (about 38% from the top)
    const want = y - box.clientHeight * 0.38;
    if (Math.abs(want - box.scrollTop) > r.height * 1.1) {
      box.scrollTo({ top: Math.max(0, want), behavior: reduced.matches ? "auto" : "smooth" });
    }

    // status bar: Ln / Col
    const line = cur.closest(SEL.line);
    const lines = $$(SEL.line, host);
    const ln = Math.max(1, lines.indexOf(line) + 1);
    const col = line ? Math.max(1, $$(SEL.ch, line).indexOf(cur) + 1) : 1;
    const pos = $(SEL.pos);
    if (pos) pos.textContent = `Ln ${ln}, Col ${col}`;

    // progress by characters, unless your engine drives it with setProgress()
    if (!api.progressDriven) setProgress(atEnd ? 1 : all.indexOf(cur) / all.length);
  }
  const queueSync = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(syncCaret);
  };

  function hideResults() {}
  const api = { setTheme, setState, setProgress, onNext: null, progressDriven: false };
  window.TyperoUI = api;
  function boot() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (_) {}
    setTheme(saved || root.dataset.theme || "noir", { animate: false });
    if (!root.dataset.state) root.dataset.state = "idle";
    $$('input[name="theme"]').forEach((r) => r.addEventListener("change", () => setTheme(r.value)));
    const host = code();
    if (host) {
      bridgeAll(host);
      new MutationObserver(() => { bridgeAll(host); queueSync(); }).observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    }
    addEventListener("resize", queueSync);
    queueSync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
