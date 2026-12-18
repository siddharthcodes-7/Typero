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
  let missedKey, missedTimer, missedGlyph, missedGlyphTimer;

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
    if (themeName === "paper" || themeName === "light") return "#2e6fff";
    return themeName === "dark" ? "#ff375f" : "#00f5a0";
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
        const bevel = document.createElement("span");
        bevel.className = "key-bevel";
        key.append(bevel);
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
  let editingKey;
  const keyPresses = new Map();

  function init3DHands() {
    if (!window.Typero3DHands) return;
    engine3D = window.Typero3DHands.createEngine(overlay, keyboard);
    if (!engine3D) return;
    let savedStyle = "skin";
    try {
      const s = localStorage.getItem("typero.handStyle");
      if (s === "glass" || s === "skin") savedStyle = s;
    } catch {}
    applyHandStyle(savedStyle);
    const theme = document.documentElement.dataset.theme;
    engine3D.setTheme(theme === "light" ? "paper" : theme === "dark" ? "abyss" : theme);
    engine3D.setReducedMotion(reduced.matches);
    measure();
  }

  function applyHandStyle(style) {
    const next = style === "glass" ? "glass" : "skin";
    const material = next === "glass" ? TyperoProgress.selected("hand") : null;
    const label = material?.label || (next === "glass" ? "Glass" : "Skin");
    toggleStyle.dataset.style = next;
    toggleStyle.setAttribute("aria-pressed", String(next === "glass"));
    toggleStyle.querySelector("span").textContent = label;
    toggleStyle.lastElementChild.textContent = material?.label || "Glass";
    toggleStyle.setAttribute("aria-label", "3D material: " + label);
    engine3D?.setStyle(material?.id || next);
  }

  function measure() {
    if (!engine3D || toggleHands.getAttribute("aria-pressed") === "false") return;
    engine3D.resize(keys);
    pose();
  }

  function pose() {
    if (!engine3D || toggleHands.getAttribute("aria-pressed") === "false") return;
    const key = editingKey || target?.key;
    const shift = editingKey ? null : target?.shift && keys.get(target.shift);
    const activeLeft = [key, shift].find(k => k?.dataset.finger.startsWith("l-")) || null;
    const activeRight = [key, shift].find(k => k?.dataset.finger.startsWith("r-")) || null;
    engine3D.setPose(
      activeLeft,
      activeRight,
      getSignalHex(activeLeft),
      getSignalHex(activeRight),
      lessonRun?.interval ? 12000 / lessonRun.interval : 0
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

  function updateProgressBar() {
    const fill = document.getElementById("lesson-progress-fill");
    if (!fill) return;
    const pct = text.length ? Math.round((position / text.length) * 100) : 0;
    fill.style.width = pct + "%";
    fill.classList.toggle("is-complete", text.length > 0 && position >= text.length);
  }

  function measureLesson() {
    const lead = lesson.clientWidth * 0.65;
    const container = lesson.querySelector(".practice-lines") || lesson;
    scrollPositions = [];
    for (const line of container.children) {
      const top = Math.max(0, line.offsetTop - line.offsetHeight);
      const lineGlyphs = line.querySelectorAll(".glyph");
      for (const glyph of lineGlyphs) {
        scrollPositions.push({ left: Math.max(0, glyph.offsetLeft - lead), top });
      }
    }
    if (glyphs[position]) scrollToCharacter(true);
  }

  function scrollToCharacter(resized = false) {
    if (!currentGlyph) return;
    const behavior = resized || reduced.matches ? "instant" : "smooth";
    if (!isFree) {
      const lessonRect = lesson.getBoundingClientRect();
      const glyphRect = currentGlyph.getBoundingClientRect();
      if (lessonRect.height > 0 && glyphRect.height > 0) {
        const targetTop = Math.max(
          0,
          lesson.scrollTop + (glyphRect.top - lessonRect.top) - (lesson.clientHeight - glyphRect.height) / 2
        );
        lesson.scrollTo({ top: targetTop, behavior });
      }
      return;
    }
    const line = currentGlyph.closest(".practice-line") || currentGlyph.parentElement;
    const pos = scrollPositions[position];
    if (!pos || !line) return;
    const { left, top } = pos;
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
  let courseTask;
  let lessonRun;
  let isFree = false;
  const next = document.getElementById("next");
  const names = { " ": "Space", "\n": "Enter", "\t": "Tab" };
  const instruction = document.createTextNode("");
  const label = document.createElement("strong");

  function showCharacter() {
    currentGlyph?.classList.remove("current", "miss");
    currentGlyph = glyphs[position];
    const char = text[position];
    const previous = target;
    target = targets.get(char);
    pose();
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
    updateProgressBar();
    if (!char) {
      coach.textContent = courseTask ? "Task complete" : "Complete · Enter for the next snippet";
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
  }

  function moveTo(index) {
    const start = Math.min(position, index);
    const end = Math.max(position, index);
    for (let i = start; i < end; i++) {
      glyphs[i].classList.remove("miss");
      glyphs[i].classList.toggle("typed", index > position);
    }
    position = index;
    showCharacter();
  }

  function renderSnippet(item) {
    if (!item && !pool?.items?.length) return;
    editingKey = null;
    pressKeys();
    item ||= nextSnippetFromPool(pool, title);
    title = item.title;
    text = item.code.trimEnd();
    position = 0;
    glyphs = [];
    currentLine = null;
    scrollLeft = 0;
    lesson.dataset.free = String(isFree);
    const tokens = isFree ? tokenizeCode(text, language) : [];
    lessonRun?.antiCheat?.dispose?.();
    lessonRun = { start:0, keys:0, hits:0, done:false, telemetry:TyperoAnalytics.session(), antiCheat:window.TyperoAntiCheat?.createSession?.() || null };
    const wrapper = document.createElement("div");
    wrapper.className = "practice-lines";
    let charIdx = 0;
    for (const line of text.split("\n")) {
      const row = document.createElement("div");
      row.className = "practice-line";
      let wordWrap = null;
      const flushWord = () => { wordWrap = null; };
      for (const char of line) {
        const span = document.createElement("span");
        span.className = tokens[charIdx] ? "glyph " + tokens[charIdx] : "glyph";
        if (char === " ") span.dataset.space = "1";
        span.textContent = char;
        glyphs.push(span);
        if (!isFree && char !== " ") {
          if (!wordWrap) {
            wordWrap = document.createElement("span");
            wordWrap.className = "practice-word";
            row.append(wordWrap);
          }
          wordWrap.append(span);
        } else {
          flushWord();
          row.append(span);
        }
        charIdx++;
      }
      if (charIdx < text.length && text[charIdx] === "\n") {
        flushWord();
        const eol = document.createElement("span");
        eol.className = "glyph";
        eol.textContent = "↵";
        glyphs.push(eol);
        row.append(eol);
        charIdx++;
      }
      wrapper.append(row);
    }
    lesson.replaceChildren(wrapper);
    lesson.scrollTo({ top: 0, behavior: "instant" });
    measureLesson();
    showCharacter();
  }

  function selectLanguage(name) {
    language = name;
    document.querySelector(".languages").dataset.language = name;
    document.querySelectorAll(".languages button").forEach(b => {
      b.setAttribute("aria-pressed", String(b.textContent === name));
    });
    coach.textContent = "Loading " + name + " code…";
    const id = ++loadId;
    const loader = typeof loadPool === "function"
      ? loadPool(name, "Easy")
      : Promise.resolve({ items: [] });
    loader.then(loaded => {
      if (id !== loadId || !isFree) return;
      const valid = (loaded?.items || []).filter(entry => entry?.code && targets.get(entry.code[0]));
      pool = valid.length
        ? { items: valid, cursor: 0 }
        : (typeof getFallbackPool === "function" ? getFallbackPool(name) : { items: [] });
      renderSnippet();
    }).catch(() => {
      if (id !== loadId || !isFree) return;
      pool = typeof getFallbackPool === "function" ? getFallbackPool(name) : { items: [] };
      renderSnippet();
    });
  }

  function flashMiss(key) {
    clearMiss();
    if (key) {
      missedKey = key;
      key.classList.add("missed");
      legends.get(key).classList.add("missed");
      missedTimer = setTimeout(clearMiss, 160);
    }
    if (currentGlyph) {
      currentGlyph.classList.remove("miss");
      void currentGlyph.offsetWidth;
      currentGlyph.classList.add("miss");
      clearTimeout(missedGlyphTimer);
      missedGlyph = currentGlyph;
      missedGlyphTimer = setTimeout(() => {
        missedGlyph?.classList.remove("miss");
        if (missedGlyph === currentGlyph) missedGlyph = null;
      }, 260);
    }
  }

  function clearMiss() {
    clearTimeout(missedGlyphTimer);
    if (missedGlyph) {
      missedGlyph.classList.remove("miss");
      missedGlyph = null;
    }
    if (!missedKey) return;
    clearTimeout(missedTimer);
    missedKey.classList.remove("missed");
    legends.get(missedKey).classList.remove("missed");
    missedKey = null;
  }

  function pressKeys(key, shift) {
    clearMiss();
    const start = performance.now();
    if (toggleHands.getAttribute("aria-pressed") === "true") engine3D?.press(key, shift, start);
    if (!key || reduced.matches) {
      for (const animations of keyPresses.values()) for (const animation of animations) animation.cancel();
      keyPresses.clear();
      return;
    }
    const duration = window.Typero3DHands?.tapMs ?? 190;
    const contact = (window.Typero3DHands?.contactMs ?? 60) / duration;
    for (const cap of [key, shift]) {
      if (!cap) continue;
      const previous = keyPresses.get(cap);
      const offset = previous ? new DOMMatrix(getComputedStyle(cap).transform).m42 : 0;
      if (previous) for (const animation of previous) animation.cancel();
      const animations = [];
      for (const element of [cap, legends.get(cap)]) {
        const animation = element.animate([
          { transform: "translateY(" + offset + "px)", easing: "ease-in-out" },
          { transform: "translateY(2px)", offset: contact, easing: "ease-out" },
          { transform: "translateY(-.3px)", offset: .82, easing: "ease-in-out" },
          { transform: "translateY(0)", offset: 1 }
        ], duration);
        animations.push(animation);
      }
      animations.push(cap.firstElementChild.animate([
        { opacity: 1 }, { opacity: .16, offset: contact }, { opacity: 1 }
      ], duration));
      for (const animation of animations) animation.startTime = start;
      keyPresses.set(cap, animations);
      animations[0].onfinish = () => {
        if (keyPresses.get(cap) === animations) keyPresses.delete(cap);
      };
    }
  }

  function practice(event) {
    if (window.TyperoAntiCheat && !window.TyperoAntiCheat.isTrusted(event)) return;
    const active = document.activeElement;
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open], [data-typero-overlay]") ||
        document.getElementById("practice-view").hidden ||
        active?.matches?.("input, textarea, select") || active?.isContentEditable ||
        event.target.closest?.("button, input, textarea, select, a, [contenteditable]")) return;
    if (event.code === "Space" && !event.target.closest("button, input, a")) {
      event.preventDefault();
    }
    if (!lessonRun || (!courseTask && !pool)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (!courseTask || !lessonRun.done) renderSnippet({ title, code:text });
      return;
    }
    const physical = keys.get(event.code);
    if (event.key === "Shift" && physical === keys.get(target?.shift)) {
      if (!event.repeat) pressKeys(physical);
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      if (lessonRun.done) return;
      lessonRun.antiCheat?.recordKeyDown(event);
      editingKey = keys.get("Backspace");
      if (!event.repeat) pressKeys(editingKey);
      if (position) moveTo(position - 1);
      else pose();
      return;
    }
    if (position === text.length) {
      if (isFree && event.key === "Enter") {
        event.preventDefault();
        renderSnippet();
        pressKeys(physical);
      }
      return;
    }
    const indent = isFree && event.key === "Tab" && !event.shiftKey && text[position] === " " &&
      !text.slice(text.lastIndexOf("\n", position - 1) + 1, position).trim();
    if (event.key === "Tab" && (event.shiftKey || (!indent && text[position] !== "\t"))) return;
    const typed = event.key === "Enter" ? "\n" : event.key === "Tab" ? "\t" : event.key;
    if (typed.length !== 1) return;
    event.preventDefault();
    lessonRun.antiCheat?.recordKeyDown(event);
    const correct = indent || typed === text[position];
    if (!lessonRun.start) {
      lessonRun.start = performance.now();
      TyperoProgress.start?.("learn");
    }
    lessonRun.keys++;
    if (correct) lessonRun.hits++;
    const elapsed = performance.now() - lessonRun.start;
    TyperoAnalytics.press(lessonRun.telemetry,text[position],correct,elapsed,text.slice(Math.max(0,position-1),Math.max(2,position+1)));
    const accuracy = lessonRun.hits * 100 / lessonRun.keys;
    const wpm = Math.round(lessonRun.hits * 12000 / Math.max(elapsed, 1000));
    TyperoAnalytics.sample(lessonRun.telemetry,elapsed/1000,wpm,Math.round(lessonRun.keys*12000/Math.max(1000,elapsed)));
    document.getElementById("course-live").textContent = wpm + " WPM · " + Math.round(accuracy) + "%";
    if (!correct) {
      flashMiss(physical || targets.get(typed)?.key);
      return;
    }
    editingKey = null;
    const now = performance.now();
    const gap = now - (lessonRun.lastHit ?? now);
    if (gap > 0) {
      const interval = Math.min(1000, Math.max(65, gap));
      lessonRun.interval = gap > 1500 || !lessonRun.interval ? interval : lessonRun.interval * .65 + interval * .35;
    }
    lessonRun.lastHit = now;
    pressKeys(physical || target?.key, event.shiftKey ? keys.get(target?.shift) : null);
    if (indent) {
      moveTo(position + text.slice(position).match(/^ +/)[0].length);
    } else {
      moveTo(position + 1);
    }
    if (position === text.length && !lessonRun.done) {
      lessonRun.done = true;
      const rawWpm = Math.round(lessonRun.keys * 12000 / Math.max(1000, elapsed));
      const verdict = lessonRun.antiCheat ? lessonRun.antiCheat.evaluate({
        mode: "learn · hand-gesture", netWpm: wpm, rawWpm, accuracy, elapsedMs: elapsed, charCount: text.length, expectedKeystrokes: lessonRun.keys
      }) : { valid: true };
      const msg = verdict.message || window.TyperoAntiCheat?.BOT_SAVE_FAILED_MESSAGE || "Failed to save result: possible bot detected";
      const result={id:crypto.randomUUID?.() || Date.now().toString(36), wpm, accuracy, rawWpm, ms:elapsed, mode:"Hand Gesture",
        invalidated: !verdict.valid, invalidReason: verdict.valid ? undefined : msg};
      if (!verdict.valid) {
        window.TyperoFeedback?.(msg);
        if (verdict.telemetry && verdict.reason !== "account_banned") {
          window.TyperoCloudSubmit?.({
            mode: "learn",
            submode: "hand-gesture",
            durationMs: Math.max(100, Math.round(elapsed)),
            correctChars: lessonRun.hits,
            incorrectChars: Math.max(0, lessonRun.keys - lessonRun.hits),
            typedChars: lessonRun.keys,
            expectedKeystrokes: lessonRun.keys,
            wpm,
            rawWpm,
            accuracy,
            telemetry: verdict.telemetry,
          });
        }
        if (courseTask) courseTask(result);
        else document.getElementById("course-live").textContent = msg;
        return;
      }
      TyperoAnalytics.finish(lessonRun.telemetry,result);
      if (verdict.telemetry) {
        window.TyperoCloudSubmit?.({
          runId: result.id,
          mode: "learn",
          submode: courseTask ? "course" : "hand-gesture",
          durationMs: Math.max(100, Math.round(elapsed)),
          correctChars: lessonRun.hits,
          incorrectChars: Math.max(0, lessonRun.keys - lessonRun.hits),
          typedChars: lessonRun.keys,
          expectedKeystrokes: lessonRun.keys,
          wpm,
          rawWpm,
          accuracy,
          telemetry: verdict.telemetry,
        });
      }
      if (courseTask) courseTask(result);
      else TyperoProgress.record(result);
    }
  }

  document.addEventListener("keydown", practice);
  for (const evt of ["paste", "drop", "beforeinput"]) {
    lesson?.addEventListener(evt, e => e.preventDefault());
  }
  function releaseEditingKey() {
    if (!editingKey) return;
    editingKey = null;
    pose();
  }
  document.addEventListener("keyup", event => {
    if (!window.TyperoAntiCheat || window.TyperoAntiCheat.isTrusted(event)) {
      lessonRun?.antiCheat?.recordKeyUp(event);
    }
    if (event.key === "Backspace") releaseEditingKey();
  });
  window.addEventListener("blur", releaseEditingKey);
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
  document.getElementById("restart").addEventListener("click", () => {
    if (lessonRun && (!courseTask || !lessonRun.done)) renderSnippet({title,code:text});
  });
  next.addEventListener("click", () => {
    if (!pool) return;
    const end = text.indexOf("\n", position);
    if (end < 0) renderSnippet();
    else moveTo(end + 1);
  });
  document.addEventListener("click", event => {
    if (event.target.closest("#practice-view .actions button, .languages button, .lab-actions button, .lab-language button")) lesson.focus({ preventScroll: true });
  });

  function theme(name) {
    if (name === "dark" || name === "light") {
      engine3D?.setTheme(name === "light" ? "paper" : "abyss");
      pose();
      return;
    }
    if (!["abyss", "paper"].includes(name)) return;
    document.documentElement.dataset.theme = name;
    const radio = document.querySelector('input[value="' + name + '"]');
    if (radio) radio.checked = true;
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
  document.querySelector(".theme-switch")?.addEventListener("change", event => {
    theme(event.target.value);
    try { localStorage.setItem("typero.theme", event.target.value); } catch {}
  });
  window.addEventListener("typero:theme", event => theme(event.detail));
  window.addEventListener("storage", event => {
    if (event.key === "typero.theme") theme(event.newValue);
    else if (event.key === "typero.username") syncUserBadge();
    else if (event.key === "typero.garage.v1" && engine3D) applyHandStyle(toggleStyle.dataset.style);
  });
  window.addEventListener("typero:save", event => {
    if (event.detail === "typero.garage.v1" && engine3D) {
      const finish = TyperoProgress.selected("hand");
      applyHandStyle(finish ? "glass" : toggleStyle.dataset.style);
    }
  });

  buildKeyboard();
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
    if (reduced.matches) pressKeys();
    pose();
  });
  window.addEventListener("pagehide", event => { if (!event.persisted) engine3D?.destroy(); });
  document.body.classList.add("platform-practice");
  window.TyperoHandPractice = {
    pause() { loadId++; courseTask = null; lessonRun = null; editingKey = null; pressKeys(); },
    free(enabled) {
      isFree = enabled;
      next.hidden = !enabled;
      document.querySelector(".languages").hidden = !enabled;
      if (!engine3D) init3DHands();
      measure();
      if (enabled) { courseTask = null; selectLanguage(language); }
    },
    load(value, complete) {
      loadId++;
      pool = null;
      courseTask = complete;
      document.getElementById("course-live").textContent = "0 WPM · 100%";
      renderSnippet({title:"Course task",code:value});
      lesson.focus({preventScroll:true});
    }
  };
})();
