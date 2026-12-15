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
    abyss: "#101615",
    paper: "#f4f3ec",
  };

  /* ---- 1. THEME ----------------------------------------------------------- */
  function setTheme(id, opts = {}) {
    if (!THEMES[id]) id = "abyss";
    const apply = () => {
      root.dataset.theme = id;
      if (opts.persist !== false) {
        try {
          localStorage.setItem(THEME_KEY, id);
        } catch (_) {}
      }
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
      if (document.body.classList.contains("workspace-progress") ||
          document.querySelector("dialog[open], [data-typero-overlay], #test-options:popover-open, #custom-modal:not([hidden])") ||
          e.target.closest?.(".platform-header, .workspace-rail, #test-options-button, .typing-controls, .run-metrics button") || isEditable(e.target)) return;
      if (e.key === "Enter" && e.target.closest?.("button, a, input, select")) return;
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

  /* ---- 4. SNIPPET LOAD MOMENT (theme decides what it looks like) ---------- */
  let loadTimer = 0;
  function onSnippetLoaded() {
    const ed = $(SEL.editor);
    if (!ed) return;
    $$(SEL.line, code()).forEach((l, i) => l.style.setProperty("--i", Math.min(i, 16)));
    // Esc / Restart replays the same snippet: stay quiet then, animate on real changes only
    if (performance.now() - lastRestartAt < 350) return;
    ed.classList.remove("is-loading");
    void ed.offsetWidth; // restart the animation
    ed.classList.add("is-loading");
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => ed.classList.remove("is-loading"), 1300);
  }

  /* ---- 5. RESULTS ---------------------------------------------------------- */
  const fmt = {
    wpm: (n) => String(Math.round(n)),
    acc: (n) => `${Math.round(n)}%`,
    time: (n) => `${Number(n).toFixed(1)}s`,
  };

  function spark(samples) {
    if (!samples || samples.length < 2) return "";
    const W = 300,
      H = 60,
      max = Math.max(...samples, 1),
      step = W / (samples.length - 1);
    const pts = samples.map((v, i) => [i * step, H - 4 - (v / max) * (H - 10)]);
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    return `<svg class="results__spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Words per minute over time">
      <path class="area" d="${d} L${W} ${H} L0 ${H} Z"/><path class="line" d="${d}"/></svg>`;
  }

  function countUp(el, to, format) {
    if (reduced.matches) {
      el.textContent = format(to);
      return;
    }
    const t0 = performance.now(),
      dur = 650;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = format(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** r = { wpm, acc, time, chars?, correct?, wrong?, samples? }  (samples = wpm per second) */
  function showResults(r) {
    const host = $(SEL.results);
    if (!host) return;
    const hasNext = typeof api.onNext === "function";
    host.innerHTML = `
      <h2>Test results</h2>
      <div class="results__main">
        <div class="stat stat--primary"><span class="stat__num" data-r="wpm">0</span><span class="stat__label">words per minute</span></div>
        <div class="stat"><span class="stat__num" data-r="acc">0%</span><span class="stat__label">accuracy</span></div>
        <div class="stat"><span class="stat__num" data-r="time">0.0s</span><span class="stat__label">time</span></div>
      </div>
      ${spark(r.samples)}
      <dl class="results__facts">
        ${r.chars != null ? `<div><dt>characters</dt><dd>${r.chars}</dd></div>` : ""}
        ${r.correct != null ? `<div><dt>correct</dt><dd>${r.correct}</dd></div>` : ""}
        ${r.wrong != null ? `<div><dt>mistakes</dt><dd>${r.wrong}</dd></div>` : ""}
      </dl>
      <div class="results__actions">
        <button type="button" class="btn btn--primary" data-r-action="again">Try again <kbd>Enter</kbd></button>
        ${hasNext ? `<button type="button" class="btn" data-r-action="next">Next snippet</button>` : ""}
      </div>`;
    host.hidden = false;
    setState("done");
    countUp($('[data-r="wpm"]', host), r.wpm, fmt.wpm);
    countUp($('[data-r="acc"]', host), r.acc, fmt.acc);
    countUp($('[data-r="time"]', host), r.time, fmt.time);
    $('[data-r-action="again"]', host)?.focus({ preventScroll: true });
  }

  function hideResults() {
    const host = $(SEL.results);
    if (host && !host.hidden) {
      host.hidden = true;
      host.innerHTML = "";
    }
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("[data-r-action]");
    if (!a) return;
    if (a.dataset.rAction === "again") {
      markRestart();
      $(SEL.restart)?.click();
      setState("idle");
    } else if (a.dataset.rAction === "next" && typeof api.onNext === "function") {
      api.onNext();
      setState("idle");
    }
  });

  /* ---- 6. DIFFICULTY BADGE -> data-diff (colour comes from CSS) ----------- */
  function syncBadge() {
    const b = $(SEL.badge);
    if (b) b.dataset.diff = (b.textContent || "").trim().toLowerCase();
  }

  function syncUserBadge() {
    const badgeEl = $("#typeroUserBadge");
    if (!badgeEl) return;
    let handle = "";
    try {
      handle = (localStorage.getItem("typero.username") || "").trim().replace(/^@+/, "");
    } catch (_) {}
    badgeEl.textContent = handle ? "@" + handle : "";
    badgeEl.hidden = !handle;
  }

  /* ---- 7. BOOT -------------------------------------------------------------- */
  const api = { setTheme, setState, setProgress, showResults, hideResults, onNext: null, progressDriven: false };
  window.TyperoUI = api;

  function boot() {
    syncUserBadge();
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {}
    if (!["dark","light"].includes(root.dataset.theme)) setTheme(saved || root.dataset.theme || "abyss", { animate: false });
    if (!root.dataset.state) root.dataset.state = "idle";

    window.addEventListener("storage", (event) => {
      if (event.key === THEME_KEY && THEMES[event.newValue] && !["dark","light"].includes(root.dataset.theme)) {
        setTheme(event.newValue, { animate: false, persist: false });
      } else if (event.key === "typero.username") {
        syncUserBadge();
      }
    });

    let pointerSwitch = false;
    $$('input[name="theme"]').forEach((r) => {
      const wrap = r.closest("label");
      wrap?.addEventListener("pointerdown", () => { pointerSwitch = true; });
      r.addEventListener("change", () => {
        setTheme(r.value);
        if (pointerSwitch) {
          pointerSwitch = false;
          r.blur();
        }
      });
    });

    const scrollBox = scroller();
    scrollBox?.addEventListener("pointerdown", () => {
      if (document.activeElement instanceof HTMLElement && !isEditable(document.activeElement)) {
        document.activeElement.blur();
      }
    });

    const host = code();
    if (host) {
      bridgeAll(host);
      new MutationObserver((muts) => {
        let structural = false;
        for (const m of muts) {
          if (m.type === "childList") structural = true;
          else if (m.target.nodeType === 1) bridgeChar(m.target); // a class changed on one character
        }
        if (structural) {
          bridgeAll(host);
          if (root.dataset.state === "idle") onSnippetLoaded(); // never replay the intro while typing
        }
        queueSync();
      }).observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    }
    if (host && $$(SEL.line, host).length) onSnippetLoaded();
    const badge = $(SEL.badge);
    if (badge) new MutationObserver(syncBadge).observe(badge, { childList: true, characterData: true, subtree: true });
    syncBadge();

    addEventListener("resize", queueSync);
    document.fonts?.ready.then(queueSync);
    queueSync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
