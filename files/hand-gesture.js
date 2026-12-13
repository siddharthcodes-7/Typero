(() => {
  "use strict";
  const keyboard = document.getElementById("keyboard");
  const overlay = document.getElementById("hands");
  const coach = document.getElementById("coach");
  const lesson = document.getElementById("lesson");
  const toggleStyle = document.getElementById("toggleStyle");
  const toggleHands = document.getElementById("toggleHands");
  const toggleZones = document.getElementById("toggleZones");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const assignments = {
    "l-pinky": "\x601qaz", "l-ring": "2wsx", "l-middle": "3edc", "l-index": "45rtfgvb",
    "r-index": "67yuhjnm", "r-middle": "8ik,", "r-ring": "9ol.", "r-pinky": "0-=p[];'/"
  };
  const symbols = "\x601234567890-=[]\\;',./";
  const shifted = '~!@#$%^&*()_+{}|:"<>?';
  const symbolCodes = [
    "Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6",
    "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "BracketLeft",
    "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash"
  ];
  const special = {
    Backspace: ["⌫", 8, "r-pinky"], Tab: ["Tab", 6, "l-pinky", "\t"],
    Backslash: ["\\", 6, "r-pinky", "\\"], CapsLock: ["Caps", 7, "l-pinky"],
    Enter: ["⏎", 9, "r-pinky", "\n"], ShiftLeft: ["Shift", 9, "l-pinky"],
    ShiftRight: ["Shift", 11, "r-pinky"], Space: ["Space", 25, "r-thumb", " "]
  };
  const rows = [
    [..."\x601234567890-=", "Backspace"],
    ["Tab", ..."qwertyuiop[]", "Backslash"],
    ["CapsLock", ..."asdfghjkl;'", "Enter"],
    ["ShiftLeft", ..."zxcvbnm,./", "ShiftRight"],
    ["Space"]
  ];

  const keys = new Map();
  const legends = new Map();
  const targets = new Map();
  const flashes = new Map();

  const ZONE_COLORS = {
    pinky:  "#f43f5e",
    ring:   "#f59e0b",
    middle: "#10b981",
    index:  "#38bdf8",
    thumb:  "#a78bfa"
  };

  function getSignalHex(keyEl) {
    if (!keyEl) return null;
    const zonesOn = toggleZones.getAttribute("aria-pressed") === "true";
    if (zonesOn) {
      const fName = keyEl.dataset.finger.slice(2);
      return ZONE_COLORS[fName] || "#10b981";
    }
    const themeName = document.documentElement.dataset.theme;
    return themeName === "abyss" ? "#00f5a0" : themeName === "paper" ? "#2e6fff" : "#ff4d6d";
  }

  function buildKeyboard() {
    const labels = document.createElement("div");
    labels.className = "legends";
    overlay.before(labels);
    for (const row of rows) {
      const line = document.createElement("div");
      line.className = "kb__row";
      const labelLine = document.createElement("div");
      labelLine.className = "legend-row";
      for (const id of row) {
        const [labelText, width, assigned, char] = special[id] || [id.toUpperCase(), 4, null, id];
        const index = char ? symbols.indexOf(char) : -1;
        const physical = symbolCodes[index] || (special[id] ? id : "Key" + labelText);
        const finger = assigned || Object.keys(assignments).find(name => assignments[name].includes(char));
        const key = document.createElement("span");
        key.className = "kb__key";
        key.style.gridColumnEnd = "span " + width;
        key.dataset.code = physical;
        key.dataset.finger = finger;
        const legend = document.createElement("span");
        if (index >= 0) {
          const upper = document.createElement("small");
          upper.textContent = shifted[index];
          legend.append(upper);
        }
        legend.append(labelText);
        const cell = document.createElement("span");
        cell.className = "legend";
        cell.style.gridColumnEnd = key.style.gridColumnEnd;
        if (physical === "Space") cell.style.gridColumnStart = "16";
        if (physical === "KeyF" || physical === "KeyJ") cell.classList.add("home-key");
        cell.append(legend);
        labelLine.append(cell);
        legends.set(key, cell);
        line.append(key);
        keys.set(physical, key);
        if (!char) continue;
        targets.set(char, { key, finger });
        const upper = index >= 0 ? shifted[index] : char.toUpperCase();
        if (upper !== char) {
          targets.set(upper, { key, finger, shift: finger.startsWith("l-") ? "ShiftRight" : "ShiftLeft" });
        }
      }
      keyboard.append(line);
      labels.append(labelLine);
    }
  }

  let engine3D = null;
  let target;
  let tapTimer;
  let tappedKey;

  function init3DHands() {
    if (!window.Typero3DHands) return;
    engine3D = window.Typero3DHands.createEngine(overlay);
    if (!engine3D) return;
    let savedStyle = "skin";
    try {
      const s = localStorage.getItem("typero.handStyle");
      if (s === "glass" || s === "skin") savedStyle = s;
    } catch {}
    applyHandStyle(savedStyle);
    engine3D.setTheme(document.documentElement.dataset.theme);
    engine3D.setReducedMotion(reduced.matches);
    measure();
  }

  function applyHandStyle(style) {
    const next = style === "glass" ? "glass" : "skin";
    toggleStyle.dataset.style = next;
    toggleStyle.setAttribute("aria-pressed", String(next === "glass"));
    toggleStyle.querySelector("span").textContent = next === "glass" ? "Glass" : "Skin";
    engine3D?.setStyle(next);
  }

  function measure() {
    if (!engine3D || toggleHands.getAttribute("aria-pressed") === "false") return;
    engine3D.resize(keys);
    pose();
  }

  function pose() {
    if (!engine3D || toggleHands.getAttribute("aria-pressed") === "false") return;
    const shift = target?.shift && keys.get(target.shift);
    const activeLeft = [tappedKey, target?.key, shift].find(k => k?.dataset.finger.startsWith("l-")) || null;
    const activeRight = [tappedKey, target?.key, shift].find(k => k?.dataset.finger.startsWith("r-")) || null;
    engine3D.setPose(
      activeLeft,
      activeRight,
      getSignalHex(activeLeft),
      getSignalHex(activeRight)
    );
  }

  let language = "Python";
  let pool;
  let title;
  let text = "";
  let position = 0;
  let glyphs = [];
  let scrollPositions = [];
  let currentGlyph;
  let currentLine;
  let scrollLeft = 0;

  function measureLesson() {
    const lead = lesson.clientWidth * 0.65;
    scrollPositions = [];
    for (const line of lesson.children) {
      const top = Math.max(0, line.offsetTop - line.offsetHeight);
      for (const glyph of line.children) {
        scrollPositions.push({ left: Math.max(0, glyph.offsetLeft - lead), top });
      }
    }
    if (pool && glyphs[position]) scrollToCharacter(true);
  }

  function scrollToCharacter(resized = false) {
    const line = glyphs[position].parentElement;
    const { left, top } = scrollPositions[position];
    const behavior = resized || reduced.matches ? "instant" : "smooth";
    if (currentLine !== line || resized) lesson.scrollTo({ top, behavior });
    if (currentLine !== line) {
      if (currentLine && scrollLeft) currentLine.scrollLeft = 0;
      currentLine = line;
      scrollLeft = 0;
    }
    if (left !== scrollLeft || resized) line.scrollTo({ left, behavior });
    scrollLeft = left;
  }

  let loadId = 0;
  let errorTimer;
  const next = document.getElementById("next");
  const names = { " ": "Space", "\n": "Enter", "\t": "Tab" };
  const instruction = document.createTextNode("");
  const label = document.createElement("strong");

  function showCharacter() {
    currentGlyph?.classList.remove("current", "wrong");
    currentGlyph = glyphs[position];
    const char = text[position];
    const previous = target;
    target = targets.get(char);
    if (previous?.key !== target?.key) {
      previous?.key.classList.remove("active");
      target?.key.classList.add("active");
    }
    if (previous?.shift !== target?.shift) {
      keys.get(previous?.shift)?.classList.remove("active");
      keys.get(target?.shift)?.classList.add("active");
    }
    if (previous?.finger !== target?.finger) coach.dataset.finger = target?.finger || "";
    const action = char ? "Next line →" : "Next snippet →";
    if (next.textContent !== action) next.textContent = action;
    if (!char) {
      coach.textContent = "Complete · Enter for the next snippet";
    } else {
      currentGlyph.classList.add("current");
      scrollToCharacter();
      label.textContent = names[char] || char;
      let hint = "Type";
      if (target) {
        const [side, name] = target.finger.split("-");
        const finger = (side === "l" ? "Left " : "Right ") + name[0].toUpperCase() + name.slice(1);
        hint = char === " " ? "Use Right Thumb" : "Use " + finger;
        if (target.shift) {
          hint = "Use " + (side === "l" ? "Right" : "Left") + " Pinky (Shift) + " + finger;
        }
      }
      if (instruction.data !== hint + " → ") instruction.data = hint + " → ";
      if (instruction.parentNode !== coach) coach.replaceChildren(instruction, label);
    }
    pose();
  }

  function moveTo(index, pressedKey) {
    previewKey(pressedKey);
    const start = Math.min(position, index);
    const end = Math.max(position, index);
    for (let i = start; i < end; i++) glyphs[i].classList.toggle("typed", index > position);
    position = index;
    showCharacter();
  }

  function renderSnippet() {
    if (!pool?.items?.length) return;
    previewKey();
    const item = typeof nextSnippetFromPool === "function"
      ? nextSnippetFromPool(pool, title)
      : pool.items[0];
    title = item.title;
    text = item.code.trimEnd();
    position = 0;
    glyphs = [];
    currentLine = null;
    scrollLeft = 0;
    const tokens = typeof tokenizeCode === "function" ? tokenizeCode(text, language) : [];
    const fragment = document.createDocumentFragment();
    let charIdx = 0;
    for (const line of text.split("\n")) {
      const row = document.createElement("div");
      row.className = "practice-line";
      for (const char of line) {
        const span = document.createElement("span");
        span.className = tokens[charIdx] ? "glyph " + tokens[charIdx] : "glyph";
        span.textContent = char;
        glyphs.push(span);
        row.append(span);
        charIdx++;
      }
      if (charIdx < text.length && text[charIdx] === "\n") {
        const eol = document.createElement("span");
        eol.className = "glyph";
        eol.textContent = "↵";
        glyphs.push(eol);
        row.append(eol);
        charIdx++;
      }
      fragment.append(row);
    }
    lesson.replaceChildren(fragment);
    lesson.scrollTo({ top: 0, behavior: "instant" });
    measureLesson();
    showCharacter();
  }

  function selectLanguage(name) {
    language = name;
    document.querySelectorAll(".languages button").forEach(b => {
      b.setAttribute("aria-pressed", String(b.textContent === name));
    });
    coach.textContent = "Loading " + name + " code…";
    const id = ++loadId;
    const loader = typeof loadPool === "function"
      ? loadPool(name, "Easy")
      : Promise.resolve({ items: [] });
    loader.then(loaded => {
      if (id !== loadId) return;
      const valid = (loaded?.items || []).filter(entry => entry?.code && targets.get(entry.code[0]));
      pool = valid.length
        ? { items: valid, cursor: 0 }
        : (typeof getFallbackPool === "function" ? getFallbackPool(name) : { items: [] });
      renderSnippet();
    }).catch(() => {
      if (id !== loadId) return;
      pool = typeof getFallbackPool === "function" ? getFallbackPool(name) : { items: [] };
      renderSnippet();
    });
  }

  function flash(key, wrong) {
    if (!key) return;
    const cls = wrong ? "missed" : "pressed";
    const cell = legends.get(key);
    const other = wrong ? "pressed" : "missed";
    key.classList.remove(other);
    cell.classList.remove(other);
    key.classList.add(cls);
    cell.classList.add(cls);
    clearTimeout(flashes.get(key));
    flashes.set(key, setTimeout(() => {
      key.classList.remove(cls);
      cell.classList.remove(cls);
      flashes.delete(key);
    }, wrong ? 170 : 95));
    if (!wrong && toggleHands.getAttribute("aria-pressed") === "true") engine3D?.press(key, getSignalHex(key));
  }

  function previewKey(key) {
    clearTimeout(tapTimer);
    tappedKey = toggleHands.getAttribute("aria-pressed") === "true" ? key : null;
    if (!tappedKey) return;
    tapTimer = setTimeout(() => {
      tappedKey = null;
      pose();
    }, 180);
  }

  function practice(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Space" && !event.target.closest("button, input, a")) {
      event.preventDefault();
    }
    if (!pool) return;
    if (event.key === "Escape") {
      event.preventDefault();
      moveTo(0);
      return;
    }
    const physical = keys.get(event.code);
    if (event.key === "Shift" && physical === keys.get(target?.shift)) {
      flash(physical);
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      flash(physical);
      if (position) moveTo(position - 1, physical);
      return;
    }
    if (position === text.length) {
      if (event.key === "Enter") {
        event.preventDefault();
        flash(physical);
        renderSnippet();
      }
      return;
    }
    const indent = event.key === "Tab" && !event.shiftKey && text[position] === " " &&
      !text.slice(text.lastIndexOf("\n", position - 1) + 1, position).trim();
    if (event.key === "Tab" && (event.shiftKey || (!indent && text[position] !== "\t"))) return;
    const typed = event.key === "Enter" ? "\n" : event.key === "Tab" ? "\t" : event.key;
    if (typed.length !== 1) return;
    event.preventDefault();
    const correct = indent || typed === text[position];
    flash(physical || (correct && target?.key), !correct);
    if (!correct) {
      previewKey();
      if (!reduced.matches) {
        coach.classList.add("shake");
        for (const animation of coach.getAnimations()) animation.currentTime = 0;
      }
      const glyph = glyphs[position];
      glyph.classList.add("wrong");
      clearTimeout(errorTimer);
      errorTimer = setTimeout(() => glyph.classList.remove("wrong"), 220);
      pose();
      return;
    }
    if (indent) {
      moveTo(position + text.slice(position).match(/^ +/)[0].length, physical);
    } else {
      moveTo(position + 1);
    }
  }

  document.addEventListener("keydown", practice);
  coach.addEventListener("animationend", event => {
    if (event.animationName === "shake") coach.classList.remove("shake");
  });
  toggleStyle.addEventListener("click", () => {
    const nextStyle = toggleStyle.dataset.style === "glass" ? "skin" : "glass";
    applyHandStyle(nextStyle);
    try { localStorage.setItem("typero.handStyle", nextStyle); } catch {}
  });
  toggleHands.addEventListener("click", () => {
    const visible = toggleHands.getAttribute("aria-pressed") !== "true";
    toggleHands.setAttribute("aria-pressed", String(visible));
    toggleHands.querySelector("span").textContent = visible ? "On" : "Off";
    keyboard.parentElement.classList.toggle("without-hands", !visible);
    if (visible) measure();
  });
  toggleZones.addEventListener("click", () => {
    const enabled = toggleZones.getAttribute("aria-pressed") !== "true";
    toggleZones.setAttribute("aria-pressed", String(enabled));
    toggleZones.querySelector("span").textContent = enabled ? "On" : "Off";
    document.querySelector(".practice").classList.toggle("without-zones", !enabled);
    pose();
  });
  document.querySelectorAll(".languages button").forEach(button => {
    button.addEventListener("click", () => selectLanguage(button.textContent));
  });
  document.getElementById("restart").addEventListener("click", () => { if (pool) moveTo(0); });
  next.addEventListener("click", () => {
    if (!pool) return;
    const end = text.indexOf("\n", position);
    if (end < 0) renderSnippet();
    else moveTo(end + 1);
  });
  document.addEventListener("click", event => {
    if (event.target.closest("button, .theme-switch")) lesson.focus({ preventScroll: true });
  });

  function theme(name) {
    if (!["noir", "abyss", "paper"].includes(name)) return;
    document.documentElement.dataset.theme = name;
    document.querySelector('input[value="' + name + '"]').checked = true;
    engine3D?.setTheme(name);
    pose();
  }
  function syncUserBadge() {
    const badgeEl = document.getElementById("typeroUserBadge");
    if (!badgeEl) return;
    let handle = "";
    try {
      handle = (localStorage.getItem("typero.username") || "").trim().replace(/^@+/, "");
    } catch {}
    badgeEl.textContent = handle ? "@" + handle : "";
    badgeEl.hidden = !handle;
  }

  theme(document.documentElement.dataset.theme);
  syncUserBadge();
  document.querySelector(".theme-switch").addEventListener("change", event => {
    theme(event.target.value);
    try { localStorage.setItem("typero.theme", event.target.value); } catch {}
  });
  window.addEventListener("storage", event => {
    if (event.key === "typero.theme") theme(event.newValue);
    else if (event.key === "typero.username") syncUserBadge();
  });

  buildKeyboard();
  init3DHands();
  const boardResize = new ResizeObserver(measure);
  boardResize.observe(keyboard);
  boardResize.observe(overlay);
  new ResizeObserver(measureLesson).observe(lesson);
  document.fonts?.ready.then(() => {
    measure();
    measureLesson();
  });
  reduced.addEventListener("change", () => {
    engine3D?.setReducedMotion(reduced.matches);
    pose();
  });
  window.addEventListener("pagehide", () => engine3D?.destroy(), { once: true });
  selectLanguage(language);
})();
