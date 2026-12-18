/* =====================================================================
   2. SETUP: element references and shared state
   ===================================================================== */
const SYMBOLS = "{}[]();:=+-<>";   // characters tracked in "Most missed symbols"
const MODE_KEY = "typero-mode";
const TIME_PRESETS = [15, 30, 60, 120];
const LINES_PRESETS = [5, 10, 15, 25];
const TIME_BUFFER_LINES = 30;
const TIME_REFILL_THRESHOLD = 5;
const TIME_APPEND_LINES = 18;

const $ = (id) => document.getElementById(id);
const langGroup = $("lang-group");
const diffGroup = $("diff-group");
const modeGroup = $("mode-group");
const modeSub = $("mode-sub");
const liveStats = $("live-stats");
const linesStat = $("lines-stat");
const linesProg = $("lines-prog");
const codeEl = $("code");
const customModal = $("custom-modal");
const customForm = $("custom-form");
const customInput = $("custom-input");
const modalTitle = $("modal-title");
const modalHelp = $("modal-help");
const modalError = $("modal-error");
const SLIDERS_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/></svg>';

let currentLang = "Python";
let currentDiff = "Easy";
let currentMode = "time";
let regularMode = currentMode;
let timeValue = 30;
let linesValue = 15;
let lastTarget = null;  // cached target for retrying the exact same run
let lastSnippetTitle = null;
let st = null;          // state of the current run (created in reset)
let spans = [];         // one <span> per character
let curPos = -1;        // index of currently highlighted .cur character span
let timer = null;       // interval that refreshes the live stats
let expireTimer = null; // exact countdown expiration timer in time mode
let isLoading = false;
let loadSeq = 0;

const EXT = { python: "py", javascript: "js", "c++": "cpp", cpp: "cpp", java: "java" };
const LABEL = { python: "Python", javascript: "JavaScript", "c++": "C++", cpp: "C++", java: "Java", words: "Words" };
function syncMeta(lang, difficulty, snippetName) {
  const key = String(lang).toLowerCase();
  const diff = String(difficulty).toLowerCase();
  const title = document.getElementById("snippetTitle");
  if (title) title.textContent = key === "words" ? "words.txt" : snippetName || `solution.${EXT[key] || "txt"}`;
  codeEl.setAttribute("aria-label", key === "words" ? "Words to type" : "Code to type");
  const badge = document.getElementById("diffBadge");
  if (badge) badge.textContent = diff.charAt(0).toUpperCase() + diff.slice(1);
  const l = document.querySelector('[data-status="lang"]');
  if (l) l.textContent = LABEL[key] || lang;
  const d = document.querySelector('[data-status="diff"]');
  if (d) d.textContent = diff.charAt(0).toUpperCase() + diff.slice(1);
}

function buildCodeLines(language, difficulty, targetLines, prevTitle) {
  const pool = poolCache.get(getPoolKey(language, difficulty)) || getFallbackPool(language);
  const lines = [];
  let lastTitle = prevTitle;

  while (lines.length < targetLines) {
    const snip = nextSnippetFromPool(pool, lastTitle);
    const snipLines = snip.code.split("\n").filter((ln) => ln.length > 0);
    lines.push(...snipLines);
    lastTitle = snip.title;
  }

  const sliced = lines.slice(0, targetLines);
  return {
    code: sliced.join("\n").replace(/\n+$/, ""),
    lineCount: sliced.length,
    lastTitle,
  };
}

function buildCodeTarget(language, difficulty, mode, targetValue, pool) {
  if (mode === "weak-keys") {
    const choices = pool.items.flatMap(item => item.code.split("\n")).filter(line => line.trim());
    let code = TyperoAnalytics.practice(choices);
    if (language === "words") {
      const words = [...new Set(choices.flatMap(line => line.split(/\s+/)))];
      const drill = TyperoAnalytics.practice(words, undefined, 60).split("\n");
      code = Array.from({length:10}, (_,i)=>drill.slice(i*6,i*6+6).join(" ")).join("\n");
    }
    return { title:"Weak Keys", code, lineCount:code.split("\n").length };
  }
  if (mode === "snippet") {
    const p = nextSnippetFromPool(pool, lastSnippetTitle);
    lastSnippetTitle = p.title;
    return {
      title: p.title,
      code: p.code,
      lineCount: p.code.split("\n").length,
      lastTitle: p.title,
    };
  }
  if (mode === "lines") {
    const count = Math.max(1, Math.min(200, Number(targetValue) || 15));
    const built = buildCodeLines(language, difficulty, count, null);
    return {
      title: language + " \u00b7 " + count + (count === 1 ? " line" : " lines"),
      code: built.code,
      lineCount: built.lineCount,
      lastTitle: built.lastTitle,
    };
  }
  const secs = Math.max(5, Math.min(3600, Number(targetValue) || 30));
  const built = buildCodeLines(language, difficulty, TIME_BUFFER_LINES, null);
  return {
    title: language + " \u00b7 " + secs + "s sprint",
    code: built.code,
    lineCount: built.lineCount,
    lastTitle: built.lastTitle,
  };
}

function createCharSpan(c, tokenCls = "") {
  const s = document.createElement("span");
  const isNl = c === "\n";
  s.className = "ch" + (isNl ? " nl" : "") + (tokenCls ? " " + tokenCls : "") + " char-untyped";
  s.textContent = isNl ? "\u23CE" : c;
  return s;
}

function appendLinesToCode(text, tokens, continueLastLine) {
  const frag = document.createDocumentFragment();
  let lineEl = continueLastLine ? codeEl.lastElementChild : null;
  if (!lineEl) {
    lineEl = document.createElement("div");
    lineEl.className = "code-line";
    frag.appendChild(lineEl);
  }
  let word = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const s = createCharSpan(ch, tokens[i] || "");
    spans.push(s);
    if (currentLang === "words" && ch !== " " && ch !== "\n") {
      if (!word) {
        word = document.createElement("span");
        word.className = "prose-word";
        lineEl.appendChild(word);
      }
      word.appendChild(s);
    } else {
      word = null;
      lineEl.appendChild(s);
    }
    if (ch === "\n") {
      lineEl = document.createElement("div");
      lineEl.className = "code-line";
      frag.appendChild(lineEl);
    }
  }
  if (frag.hasChildNodes()) codeEl.appendChild(frag);
}

function parseCustomValue(raw, mode) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) {
    return { ok: false, error: mode === "time" ? "Enter a duration (e.g. 45 or 1m30s)." : "Enter a line count between 1 and 200." };
  }
  if (mode === "lines") {
    if (!/^\d+$/.test(s)) return { ok: false, error: "Enter a whole number between 1 and 200." };
    const val = Number(s);
    if (val < 1 || val > 200) return { ok: false, error: "Line count must be between 1 and 200." };
    return { ok: true, value: val };
  }
  let secs;
  if (/^\d+$/.test(s)) {
    secs = Number(s);
  } else {
    const m = s.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/);
    if (!m || (!m[1] && !m[2] && !m[3])) {
      return { ok: false, error: "Use seconds (5\u20133600) or shorthand like 1m30s." };
    }
    secs = Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  }
  if (secs < 5 || secs > 3600) {
    return { ok: false, error: "Duration must be between 5 and 3600 seconds." };
  }
  return { ok: true, value: secs };
}

function savePreferences() {
  try {
    localStorage.setItem(MODE_KEY, JSON.stringify({
      mode: regularMode,
      time: timeValue,
      lines: linesValue,
      lang: currentLang,
      diff: currentDiff,
    }));
  } catch {}
}

function markPressed(groupEl, attr, value) {
  groupEl.dataset.active = value;
  for (const el of groupEl.querySelectorAll("button")) {
    const active = el.dataset[attr] === value;
    el.classList.toggle("active", active);
    el.setAttribute("aria-pressed", String(active));
  }
}

function syncGroupActive(groupEl, attr, value) {
  markPressed(groupEl, attr, value);
}

function loadPreferences() {
  try {
    const raw = localStorage.getItem(MODE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        if (saved.lang && LANG_KEYS[saved.lang]) currentLang = saved.lang;
        if (saved.diff && DIFF_KEYS[saved.diff]) currentDiff = saved.diff;
        if (["time","lines","snippet"].includes(saved.mode)) {
          regularMode = currentMode = saved.mode;
        }
        if (Number.isInteger(saved.time) && saved.time >= 5 && saved.time <= 3600) {
          timeValue = saved.time;
        }
        if (Number.isInteger(saved.lines) && saved.lines >= 1 && saved.lines <= 200) {
          linesValue = saved.lines;
        }
      }
    }
  } catch {}
  if (new URLSearchParams(location.search).get("mode") === "weak-keys") currentMode = "weak-keys";
  syncGroupActive(langGroup, "lang", currentLang);
  syncGroupActive(diffGroup, "diff", currentDiff);
  syncGroupActive(modeGroup, "mode", currentMode);
  window.dispatchEvent(new CustomEvent("typero:typing-mode",{detail:currentMode}));
}

function renderModeSub() {
  const size = $("test-length");
  const summary = $("test-settings-summary");
  summary.textContent = currentDiff;
  size.hidden = currentMode === "snippet" || currentMode === "weak-keys";
  if (size.hidden) {
    modeSub.hidden = true;
    modeSub.replaceChildren();
    return;
  }

  modeSub.hidden = false;
  const isTime = currentMode === "time";
  const presets = isTime ? TIME_PRESETS : LINES_PRESETS;
  const activeVal = isTime ? timeValue : linesValue;
  $("test-length-label").textContent = isTime ? "Duration (seconds)" : "Line count";
  summary.textContent += " · " + activeVal + (isTime ? "s" : " lines");
  const isCustom = !presets.includes(activeVal);

  const nodes = presets.map((val) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const active = activeVal === val;
    btn.className = active ? "seg sub-btn active" : "seg sub-btn";
    btn.dataset.val = String(val);
    btn.setAttribute("aria-pressed", String(active));
    btn.textContent = String(val);
    return btn;
  });

  const customBtn = document.createElement("button");
  customBtn.type = "button";
  customBtn.className = isCustom ? "seg sub-btn active" : "seg sub-btn";
  customBtn.dataset.custom = "true";
  customBtn.setAttribute("aria-pressed", String(isCustom));
  customBtn.innerHTML = SLIDERS_ICON;
  const label = document.createElement("span");
  label.textContent = isCustom
    ? "Custom (" + activeVal + (isTime ? "s" : "") + ")"
    : "Custom";
  customBtn.appendChild(label);
  nodes.push(customBtn);

  modeSub.replaceChildren(...nodes);
}

function openCustomModal() {
  const isTime = currentMode === "time";
  modalTitle.textContent = isTime ? "Custom Test Duration" : "Custom Line Count";
  modalHelp.textContent = isTime
    ? "Enter seconds (5\u20133600) or shorthand like 1m30s"
    : "Enter number of lines (1\u2013200)";
  customInput.value = String(isTime ? timeValue : linesValue);
  modalError.hidden = true;
  modalError.textContent = "";
  customModal.hidden = false;
  customInput.focus();
  customInput.select();
}

function closeCustomModal() {
  customModal.hidden = true;
  modalError.hidden = true;
  modalError.textContent = "";
  customInput.blur();
  $("test-options-button").focus({ preventScroll: true });
}

/* =====================================================================
   3. LOADING A PROBLEM / MODE STREAM
   st.state[i]: 0 = untyped, 1 = correct, 2 = wrong
   st.auto[i] : true if the char was skipped automatically (indentation)
   ===================================================================== */
function renderLoadingState() {
  clearInterval(timer);
  clearTimeout(expireTimer);
  spans = [];
  curPos = -1;
  st = null;

  syncMeta(currentLang, currentDiff, "");

  const isLines = currentMode === "lines";
  linesStat.hidden = !isLines;
  liveStats.classList.toggle("stats-4", isLines);

  window.TyperoUI?.hideResults?.();
  window.TyperoUI?.setState?.("idle");
  renderModeSub();

  $("wpm").textContent = "0";
  $("acc").textContent = "100%";
  $("time").textContent = (currentMode === "time" ? timeValue : 0).toFixed(1) + "s";
  if (isLines) linesProg.textContent = "0 / " + linesValue;

  codeEl.className = "code loading";
  codeEl.textContent = currentLang === "words" ? "Loading words..." : "Loading snippets...";
}

function startRun(target, targetVal) {
  st?.antiCheat?.dispose?.();
  lastTarget = target;
  const n = target.code.length;
  const bracketStack = [];
  const tokens = currentLang === "words" ? Array(n).fill("") : tokenizeCode(target.code, currentLang, bracketStack);
  st = {
    mode: currentMode,
    telemetry: TyperoAnalytics.session(),
    antiCheat: window.TyperoAntiCheat?.createSession?.() || null,
    target: targetVal,
    title: target.title,
    lastTitle: target.lastTitle,
    text: target.code,
    tokens,
    bracketStack,
    pos: 0,
    state: new Array(n).fill(0),
    auto: new Array(n).fill(false),
    newlinesBeforePos: 0,
    totalNewlines: (target.code.match(/\n/g) || []).length,
    start: 0,
    end: 0,                 // timestamps (ms); start stays 0 until first key
    keys: 0,
    hits: 0,                // total keystrokes, and how many were correct
    misses: {},             // wrong keystrokes per expected symbol
    samples: [],            // wpm per second for results sparkline
    done: false,
    timedOut: false,
  };
  clearInterval(timer);
  clearTimeout(expireTimer);

  syncMeta(currentLang, currentDiff, currentMode === "snippet" ? target.title : "");

  const isLines = currentMode === "lines";
  linesStat.hidden = !isLines;
  liveStats.classList.toggle("stats-4", isLines);

  if (window.TyperoUI) {
    window.TyperoUI.hideResults();
    window.TyperoUI.setState("idle");
    window.TyperoUI.onNext = () => nextProblem();
    window.TyperoUI.progressDriven = currentMode === "time";
    if (currentMode === "time") window.TyperoUI.setProgress(0);
  }
  renderModeSub();

  codeEl.className = currentLang === "words" ? "code is-prose" : "code";
  codeEl.replaceChildren();
  spans = [];
  curPos = -1;
  appendLinesToCode(target.code, tokens, false);
  setCurrentChar(0);
  updateStats();
}

async function reset(reuseLast = false) {
  const seq = ++loadSeq;
  const lang = currentLang;
  const diff = currentDiff;
  const mode = currentMode;
  const targetVal = mode === "time" ? timeValue : mode === "lines" ? linesValue : 0;

  if (reuseLast && lastTarget) {
    isLoading = false;
    startRun(lastTarget, targetVal);
    return;
  }

  const key = getPoolKey(lang, diff);
  let pool = poolCache.get(key);
  if (!pool) {
    isLoading = true;
    renderLoadingState();
    pool = await loadPool(lang, diff);
    if (seq !== loadSeq) return;
    isLoading = false;
  } else {
    isLoading = false;
  }

  const target = buildCodeTarget(lang, diff, mode, targetVal, pool);
  startRun(target, targetVal);
}

/* =====================================================================
   4. RENDERING HELPERS
   ===================================================================== */
function setCurrentChar(nextPos) {
  if (curPos >= 0 && curPos < spans.length) {
    spans[curPos].classList.remove("cur");
  }
  curPos = (!st || st.done || nextPos < 0 || nextPos >= spans.length) ? -1 : nextPos;
  if (curPos >= 0 && spans[curPos]) {
    spans[curPos].classList.add("cur");
  }
}

// Update one character's typing state class in O(1) while preserving syntax token class.
function paint(i) {
  const stateCls = st.state[i] === 1
    ? "ok char-correct"
    : st.state[i] === 2
      ? "bad char-incorrect"
      : "char-untyped";
  const nlCls = st.text[i] === "\n" ? " nl" : "";
  const tokCls = st.tokens[i] ? " " + st.tokens[i] : "";
  spans[i].className = "ch" + nlCls + tokCls + " " + stateCls;
}

/* =====================================================================
   5. STATS
   Raw WPM = every keystroke / 5 per minute.
   Net WPM = only characters currently correct (skipped indentation
             excluded) / 5 per minute.
   Accuracy = correct keystrokes / all keystrokes (fixed typos still count).
   ===================================================================== */
function getStats() {
  const rawSecs = st.start ? ((st.done ? st.end : performance.now()) - st.start) / 1000 : 0;
  const isTime = st.mode === "time";
  const secs = isTime
    ? (st.done && st.timedOut ? st.target : Math.min(rawSecs, st.target))
    : rawSecs;
  const remaining = isTime ? Math.max(0, st.target - rawSecs) : 0;
  const mins = Math.max(secs, 1) / 60;   // 1s floor avoids huge early numbers
  const good = st.state.filter((s, i) => s === 1 && !st.auto[i]).length;
  return {
    secs,
    remaining,
    net: Math.round(good / 5 / mins),
    raw: Math.round(st.keys / 5 / mins),
    acc: st.keys ? Math.round((st.hits / st.keys) * 100) : 100,
  };
}

function updateStats() {
  if (!st) return;
  const s = getStats();
  if (st.mode === "time" && st.start && s.remaining <= 0 && !st.done) {
    finish(true);
    return;
  }
  while (st.start && !st.done && Math.floor(s.secs) > st.samples.length) {
    st.samples.push(s.net);
  }
  if (st.start) TyperoAnalytics.sample(st.telemetry, s.secs, s.net, s.raw);
  $("wpm").textContent = s.net;
  $("acc").textContent = s.acc + "%";
  if (st.mode === "time") {
    $("time").textContent = (st.start ? s.remaining : st.target).toFixed(1) + "s";
    if (window.TyperoUI) {
      window.TyperoUI.setProgress(st.start ? s.secs / st.target : 0);
    }
  } else {
    $("time").textContent = s.secs.toFixed(1) + "s";
  }
  if (st.mode === "lines") {
    const doneLines = st.done ? st.target : Math.min(st.target, st.newlinesBeforePos);
    linesProg.textContent = doneLines + " / " + st.target;
  }
}

/* =====================================================================
   6. TYPING ENGINE
   ===================================================================== */
function appendCodeChunk() {
  const chunk = buildCodeLines(currentLang, currentDiff, TIME_APPEND_LINES, st.lastTitle);
  const addition = "\n" + chunk.code;
  const additionTokens = currentLang === "words" ? [] : tokenizeCode(addition, currentLang, st.bracketStack);
  st.lastTitle = chunk.lastTitle;
  st.text += addition;
  for (let i = 0; i < addition.length; i++) {
    st.tokens.push(additionTokens[i]);
    st.state.push(0);
    st.auto.push(false);
  }
  appendLinesToCode(addition, additionTokens, true);
  st.totalNewlines += (addition.match(/\n/g) || []).length;
}

// After a newline, jump over the next line's leading spaces.
function skipIndent() {
  while (st.pos < st.text.length && st.text[st.pos] === " ") {
    st.state[st.pos] = 1;
    st.auto[st.pos] = true;
    paint(st.pos);
    st.pos++;
  }
}

function typeChar(ch) {
  if (!st.start) {                         // timer starts on the first keystroke
    st.start = performance.now();
    TyperoProgress.start?.("code");
    timer = setInterval(updateStats, 100);
    if (st.mode === "time") {
      expireTimer = setTimeout(() => {
        if (!st.done) finish(true);
      }, st.target * 1000);
    }
  }
  const want = st.text[st.pos];
  window.TyperoKeySound?.(ch === want);
  TyperoAnalytics.press(st.telemetry, want, ch === want, performance.now() - st.start,
    st.text.slice(Math.max(0, st.pos - 1), Math.max(2, st.pos + 1)));
  st.keys++;
  if (ch === want) {
    st.hits++;
    st.state[st.pos] = 1;
  } else {
    st.state[st.pos] = 2;                  // wrong: mark red but keep moving
    if (SYMBOLS.includes(want)) st.misses[want] = (st.misses[want] || 0) + 1;
  }
  paint(st.pos);
  if (want === "\n") st.newlinesBeforePos++;
  st.pos++;
  if (want === "\n" && currentLang !== "words" && window.TyperoAutoIndent !== false) skipIndent();
  if (st.mode === "time" && (st.totalNewlines - st.newlinesBeforePos) <= TIME_REFILL_THRESHOLD) {
    appendCodeChunk();
  }
  if (st.pos >= st.text.length) return finish(false);
  setCurrentChar(st.pos);
  updateStats();
}

function backspace() {
  if (st.pos === 0) return;
  let wasAuto;
  do {                                     // also undo auto-skipped indentation
    st.pos--;
    if (st.text[st.pos] === "\n") st.newlinesBeforePos = Math.max(0, st.newlinesBeforePos - 1);
    wasAuto = st.auto[st.pos];
    st.auto[st.pos] = false;
    st.state[st.pos] = 0;
    paint(st.pos);
  } while (wasAuto && st.pos > 0);
  setCurrentChar(st.pos);
  updateStats();
}

/* =====================================================================
   7. RESULTS SCREEN
   ===================================================================== */
function finish(timedOut = false) {
  st.done = true;
  st.timedOut = timedOut;
  st.end = timedOut ? st.start + st.target * 1000 : performance.now();
  clearInterval(timer);
  clearTimeout(expireTimer);
  setCurrentChar(-1);

  const s = getStats();
  updateStats();
  const verdict = st.antiCheat ? st.antiCheat.evaluate({
    mode: currentLang + " · " + currentMode,
    netWpm: s.net,
    rawWpm: s.raw,
    accuracy: s.acc,
    elapsedMs: s.secs * 1000,
    charCount: st.keys,
    expectedKeystrokes: st.keys,
  }) : { valid: true };
  if (st.samples.length === 0 || s.secs >= 1.5) st.samples.push(s.net);
  if (window.TyperoUI) {
    window.TyperoUI.onNext = () => nextProblem();
    window.TyperoUI.setProgress(1);
    window.TyperoUI.showResults({
      wpm: s.net,
      acc: s.acc,
      time: s.secs,
      chars: st.keys,
      correct: st.hits,
      wrong: Math.max(0, st.keys - st.hits),
      samples: st.samples,
    });
  }
  if (!verdict.valid) {
    const warn = document.createElement("p");
    warn.className = "anticheat-banner";
    warn.setAttribute("role", "alert");
    warn.textContent = verdict.message || window.TyperoAntiCheat?.BOT_SAVE_FAILED_MESSAGE || "Failed to save result: possible bot detected";
    window.TyperoFeedback?.(warn.textContent);
    if (verdict.telemetry && verdict.reason !== "account_banned") {
      window.TyperoCloudSubmit?.({
        mode: "practice",
        submode: currentLang + " · " + currentMode,
        durationMs: Math.max(100, Math.round(s.secs * 1000)),
        correctChars: st.hits,
        incorrectChars: Math.max(0, st.keys - st.hits),
        typedChars: st.keys,
        expectedKeystrokes: st.keys,
        wpm: s.net,
        rawWpm: s.raw,
        accuracy: s.acc,
        telemetry: verdict.telemetry,
      });
    }
    $("results")?.prepend(warn);
    return;
  }
  const id = crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const result = TyperoProgress.record({
    id,
    wpm: s.net,
    rawWpm: s.raw,
    accuracy: s.acc,
    ms: Math.round(s.secs * 1000),
    chars: { correct: st.hits, incorrect: Math.max(0, st.keys - st.hits), extra: 0, missed: 0 },
    mode: currentLang + " · " + currentMode,
  });
  if (result.pb) window.TyperoFeedback?.("Personal best · " + result.wpm + " WPM");
  const report = TyperoAnalytics.finish(st.telemetry,result);
  TyperoCloud?.submitScore(report);
  if (verdict.telemetry) {
    window.TyperoCloudSubmit?.({
      runId: id,
      mode: "practice",
      submode: currentLang + " · " + currentMode,
      durationMs: Math.max(100, Math.round(s.secs * 1000)),
      correctChars: st.hits,
      incorrectChars: Math.max(0, st.keys - st.hits),
      typedChars: st.keys,
      consistency: report?.consistency,
      expectedKeystrokes: st.keys,
      wpm: s.net,
      rawWpm: s.raw,
      accuracy: s.acc,
      telemetry: verdict.telemetry,
    });
  }
  const actions = document.createElement("div");
  actions.className = "practice-toolbar";
  const analytics = document.createElement("a");
  analytics.href = document.getElementById("root") ? "/progress" : "#typero-analytics";
  analytics.className = "platform-button";
  analytics.textContent = "Analytics & Heatmap";
  actions.append(analytics,TyperoShare.button(report));
  $("results").append(actions);
}

function nextProblem() {
  reset(false);
}

/* =====================================================================
   8. EVENTS
   ===================================================================== */
function bindSegmented(groupEl, attr, onSelect) {
  groupEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    const value = btn.dataset[attr];
    syncGroupActive(groupEl, attr, value);
    btn.blur();
    onSelect(value);
  });
}

bindSegmented(langGroup, "lang", (val) => {
  if (val === currentLang) return;
  currentLang = val;
  lastSnippetTitle = null;
  savePreferences();
  reset(false);
});

bindSegmented(diffGroup, "diff", (val) => {
  if (val === currentDiff) return;
  currentDiff = val;
  lastSnippetTitle = null;
  savePreferences();
  reset(false);
});

modeGroup.addEventListener("click", (e) => {
  const btn = e.target.closest(".mode-btn");
  if (!btn) return;
  const nextMode = btn.dataset.mode;
  btn.blur();
  if (nextMode === currentMode) return;
  currentMode = nextMode;
  if (nextMode !== "weak-keys") regularMode = nextMode;
  const url = new URL(location.href);
  if (nextMode === "weak-keys") url.searchParams.set("mode", nextMode);
  else url.searchParams.delete("mode");
  history.replaceState(history.state,"",url);
  window.dispatchEvent(new CustomEvent("typero:typing-mode",{detail:currentMode}));
  syncGroupActive(modeGroup, "mode", currentMode);
  savePreferences();
  reset(false);
});

modeSub.addEventListener("click", (e) => {
  const btn = e.target.closest(".sub-btn");
  if (!btn) return;
  btn.blur();
  if (btn.dataset.custom === "true") {
    if ($("test-options").matches(":popover-open")) $("test-options").hidePopover();
    openCustomModal();
    return;
  }
  const val = Number(btn.dataset.val);
  if (currentMode === "time") {
    timeValue = val;
  } else if (currentMode === "lines") {
    linesValue = val;
  }
  savePreferences();
  reset(false);
});

customForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const parsed = parseCustomValue(customInput.value, currentMode);
  if (!parsed.ok) {
    modalError.textContent = parsed.error;
    modalError.hidden = false;
    customInput.focus();
    return;
  }
  if (currentMode === "time") {
    timeValue = parsed.value;
  } else if (currentMode === "lines") {
    linesValue = parsed.value;
  }
  savePreferences();
  closeCustomModal();
  reset(false);
});

$("modal-cancel").addEventListener("click", () => closeCustomModal());
customModal.addEventListener("click", (e) => {
  if (e.target === customModal) closeCustomModal();
});

$("restart").addEventListener("click", () => { document.activeElement?.blur(); reset(false); });

document.addEventListener("keydown", (e) => {
  if (window.TyperoAntiCheat && !window.TyperoAntiCheat.isTrusted(e)) return;
  const active = document.activeElement;
  if (!customModal.hidden) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeCustomModal();
    }
    return;
  }
  if (active?.matches?.("input, textarea, select") || active?.isContentEditable ||
      e.target?.closest?.("input, textarea, select, [contenteditable]") ||
      document.body.classList.contains("workspace-progress") ||
      document.querySelector("dialog[open], [data-typero-overlay], #test-options:popover-open") ||
      e.target.closest?.(".platform-header, .workspace-rail, #test-options-button, .typing-controls, .run-metrics button")) return;
  if (e.key === "Escape") { e.preventDefault(); reset(false); return; }
  if (isLoading || !st) return;
  if (st.done) return;
  if (e.target.closest("a, button, input, select, textarea") && (e.key === "Enter" || e.key === " " || e.key === "Tab")) return;
  if (e.key === "Tab") {
    if (!st.start || document.documentElement.hasAttribute("data-peek")) return;
    e.preventDefault();
    return;
  }
  if (e.key === " ") e.preventDefault();   // no page scroll while typing
  if (e.ctrlKey || e.metaKey || e.altKey) return;             // keep browser shortcuts working
  if (e.key === "Backspace") { e.preventDefault(); st.antiCheat?.recordKeyDown(e); backspace(); return; }
  const ch = e.key === "Enter" ? "\n" : e.key.length === 1 ? e.key : null;
  if (ch === null) return;                                    // ignore Shift, arrows, etc.
  e.preventDefault();
  st.antiCheat?.recordKeyDown(e);
  typeChar(ch);
});

document.addEventListener("keyup", (e) => {
  if (st && !st.done && (!window.TyperoAntiCheat || window.TyperoAntiCheat.isTrusted(e))) {
    st.antiCheat?.recordKeyUp(e);
  }
});

for (const evt of ["paste", "drop", "beforeinput"]) {
  codeEl?.addEventListener(evt, (e) => e.preventDefault());
}

document.addEventListener("DOMContentLoaded", () => {
  if (window.TyperoUI) {
    window.TyperoUI.onNext = () => nextProblem();
    window.TyperoUI.progressDriven = currentMode === "time";
  }
});

loadPreferences();
document.body.classList.add("has-platform-analytics");
reset(false);
