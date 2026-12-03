/* =====================================================================
   1. DATASET
   SNIPPETS[language][difficulty] = list of { title, code }.
   To add a problem: copy one entry and paste your code between the
   backticks. Keep the code starting at column 0 (no extra indent),
   2-space indentation, no comments, no trailing spaces, and avoid the
   characters ` and ${ inside the code.
   ===================================================================== */
const SNIPPETS = {
  Python: {
    Easy: [
      { title: "Two Sum", code: `def twoSum(nums, target):
  seen = {}
  for i, n in enumerate(nums):
    if target - n in seen:
      return [seen[target - n], i]
    seen[n] = i
  return []` },
      { title: "Valid Parentheses", code: `def isValid(s):
  pairs = {")": "(", "]": "[", "}": "{"}
  stack = []
  for c in s:
    if c in pairs:
      if not stack or stack.pop() != pairs[c]:
        return False
    else:
      stack.append(c)
  return not stack` },
    ],
    Medium: [
      { title: "Maximum Subarray", code: `def maxSubArray(nums):
  best = cur = nums[0]
  for n in nums[1:]:
    cur = max(n, cur + n)
    best = max(best, cur)
  return best` },
      { title: "Container With Most Water", code: `def maxArea(height):
  l, r = 0, len(height) - 1
  best = 0
  while l < r:
    best = max(best, min(height[l], height[r]) * (r - l))
    if height[l] < height[r]:
      l += 1
    else:
      r -= 1
  return best` },
    ],
  },

  JavaScript: {
    Easy: [
      { title: "Two Sum", code: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(nums[i], i);
  }
  return [];
}` },
      { title: "Valid Parentheses", code: `function isValid(s) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const c of s) {
    if (c in pairs) {
      if (stack.pop() !== pairs[c]) {
        return false;
      }
    } else {
      stack.push(c);
    }
  }
  return stack.length === 0;
}` },
    ],
    Medium: [
      { title: "Maximum Subarray", code: `function maxSubArray(nums) {
  let best = nums[0];
  let cur = nums[0];
  for (let i = 1; i < nums.length; i++) {
    cur = Math.max(nums[i], cur + nums[i]);
    best = Math.max(best, cur);
  }
  return best;
}` },
      { title: "Container With Most Water", code: `function maxArea(height) {
  let l = 0;
  let r = height.length - 1;
  let best = 0;
  while (l < r) {
    best = Math.max(best, Math.min(height[l], height[r]) * (r - l));
    if (height[l] < height[r]) {
      l++;
    } else {
      r--;
    }
  }
  return best;
}` },
    ],
  },

  "C++": {
    Easy: [
      { title: "Two Sum", code: `class Solution {
public:
  vector<int> twoSum(vector<int>& nums, int target) {
    unordered_map<int, int> seen;
    for (int i = 0; i < nums.size(); i++) {
      int need = target - nums[i];
      if (seen.count(need)) {
        return {seen[need], i};
      }
      seen[nums[i]] = i;
    }
    return {};
  }
};` },
      { title: "Valid Parentheses", code: `class Solution {
public:
  bool isValid(string s) {
    stack<char> st;
    for (char c : s) {
      if (c == '(' || c == '[' || c == '{') {
        st.push(c);
      } else {
        if (st.empty()) return false;
        char t = st.top();
        st.pop();
        if (c == ')' && t != '(') return false;
        if (c == ']' && t != '[') return false;
        if (c == '}' && t != '{') return false;
      }
    }
    return st.empty();
  }
};` },
    ],
    Medium: [
      { title: "Maximum Subarray", code: `class Solution {
public:
  int maxSubArray(vector<int>& nums) {
    int best = nums[0];
    int cur = nums[0];
    for (int i = 1; i < nums.size(); i++) {
      cur = max(nums[i], cur + nums[i]);
      best = max(best, cur);
    }
    return best;
  }
};` },
      { title: "Container With Most Water", code: `class Solution {
public:
  int maxArea(vector<int>& height) {
    int l = 0, r = height.size() - 1, best = 0;
    while (l < r) {
      best = max(best, min(height[l], height[r]) * (r - l));
      if (height[l] < height[r]) l++;
      else r--;
    }
    return best;
  }
};` },
    ],
  },

  Java: {
    Easy: [
      { title: "Two Sum", code: `class Solution {
  public int[] twoSum(int[] nums, int target) {
    Map<Integer, Integer> seen = new HashMap<>();
    for (int i = 0; i < nums.length; i++) {
      int need = target - nums[i];
      if (seen.containsKey(need)) {
        return new int[] {seen.get(need), i};
      }
      seen.put(nums[i], i);
    }
    return new int[0];
  }
}` },
      { title: "Valid Parentheses", code: `class Solution {
  public boolean isValid(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
      if (c == '(') stack.push(')');
      else if (c == '[') stack.push(']');
      else if (c == '{') stack.push('}');
      else if (stack.isEmpty() || stack.pop() != c) return false;
    }
    return stack.isEmpty();
  }
}` },
    ],
    Medium: [
      { title: "Maximum Subarray", code: `class Solution {
  public int maxSubArray(int[] nums) {
    int best = nums[0];
    int cur = nums[0];
    for (int i = 1; i < nums.length; i++) {
      cur = Math.max(nums[i], cur + nums[i]);
      best = Math.max(best, cur);
    }
    return best;
  }
}` },
      { title: "Container With Most Water", code: `class Solution {
  public int maxArea(int[] height) {
    int l = 0, r = height.length - 1, best = 0;
    while (l < r) {
      best = Math.max(best, Math.min(height[l], height[r]) * (r - l));
      if (height[l] < height[r]) l++;
      else r--;
    }
    return best;
  }
}` },
    ],
  },
};

/* =====================================================================
   2. SETUP: element references, theme state, and shared state
   ===================================================================== */
const SYMBOLS = "{}[]();:=+-<>";   // characters tracked in "Most missed symbols"
const THEME_KEY = "leettype-theme";
const MODE_KEY = "leettype-mode";
const TIME_PRESETS = [15, 30, 60, 120];
const LINES_PRESETS = [5, 10, 15, 25];
const TIME_BUFFER_LINES = 30;
const TIME_REFILL_THRESHOLD = 5;
const TIME_APPEND_LINES = 18;
const THEME_UI = {
  amoled: {
    label: "AMOLED",
    pressed: "false",
    title: "Switch to Liquid Glass theme",
    icon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  },
  "liquid-glass": {
    label: "Liquid Glass",
    pressed: "true",
    title: "Switch to AMOLED Black theme",
    icon: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  },
};

const $ = (id) => document.getElementById(id);
const langGroup = $("lang-group");
const diffGroup = $("diff-group");
const modeGroup = $("mode-group");
const modeSub = $("mode-sub");
const liveStats = $("live-stats");
const linesStat = $("lines-stat");
const linesProg = $("lines-prog");
const editorShell = document.querySelector(".editor-shell");
const codeEl = $("code");
const textEl = $("text");
const cursorEl = $("cursor");
const themeToggle = $("theme-toggle");
const themeIcon = $("theme-icon");
const themeLabel = $("theme-label");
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
let timeValue = 30;
let linesValue = 15;
let idx = 0;            // which problem in snippet mode
let lastTarget = null;  // cached target for retrying the exact same run
let st;                 // state of the current run (created in reset)
let spans = [];         // one <span> per character
let timer = null;       // interval that refreshes the live stats
let expireTimer = null; // exact countdown expiration timer in time mode
let idleTimer = null;   // restores caret blink after 500ms idle
let targetScrollTop = 0;

function applyTheme(theme, persist = true) {
  const next = theme === "liquid-glass" ? "liquid-glass" : "amoled";
  const cfg = THEME_UI[next];
  document.documentElement.dataset.theme = next;
  themeLabel.textContent = cfg.label;
  themeIcon.innerHTML = cfg.icon;
  themeToggle.setAttribute("aria-pressed", cfg.pressed);
  themeToggle.setAttribute("title", cfg.title);
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  }
}

function replayAnimation(el) {
  el.classList.remove("animate-in");
  void el.offsetWidth;
  el.classList.add("animate-in");
}

function shuffleCopy(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getSnippetPool(language, difficulty) {
  const langMap = SNIPPETS[language] || SNIPPETS.Python;
  const primary = langMap[difficulty] || Object.values(langMap)[0] || [];
  const others = Object.entries(langMap)
    .filter(([d]) => d !== difficulty)
    .flatMap(([, list]) => list);
  return { primary, all: primary.concat(others) };
}

function buildCodeLines(language, difficulty, targetLines, prevTitle) {
  const { primary, all } = getSnippetPool(language, difficulty);
  const lines = [];
  let lastTitle = prevTitle;
  let firstBatch = true;

  while (lines.length < targetLines) {
    const batch = shuffleCopy(firstBatch && primary.length ? primary : all);
    firstBatch = false;
    if (lastTitle && batch.length > 1 && batch[0].title === lastTitle) {
      [batch[0], batch[1]] = [batch[1], batch[0]];
    }
    for (const snip of batch) {
      const snipLines = snip.code.split("\n").filter((ln) => ln.length > 0);
      lines.push(...snipLines);
      lastTitle = snip.title;
      if (lines.length >= targetLines) break;
    }
  }

  const sliced = lines.slice(0, targetLines);
  return {
    code: sliced.join("\n").replace(/\n+$/, ""),
    lineCount: sliced.length,
    lastTitle,
  };
}

function buildCodeTarget(language, difficulty, mode, targetValue) {
  if (mode === "snippet") {
    const list = SNIPPETS[language][difficulty];
    const p = list[idx % list.length];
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
      title: language + " · " + count + (count === 1 ? " line" : " lines"),
      code: built.code,
      lineCount: built.lineCount,
      lastTitle: built.lastTitle,
    };
  }
  const secs = Math.max(5, Math.min(3600, Number(targetValue) || 30));
  const built = buildCodeLines(language, difficulty, TIME_BUFFER_LINES, null);
  return {
    title: language + " · " + secs + "s sprint",
    code: built.code,
    lineCount: built.lineCount,
    lastTitle: built.lastTitle,
  };
}

function createCharSpan(c) {
  const s = document.createElement("span");
  s.className = c === "\n" ? "ch nl" : "ch";
  s.textContent = c;
  return s;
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
      mode: currentMode,
      time: timeValue,
      lines: linesValue,
      lang: currentLang,
      diff: currentDiff,
    }));
  } catch {}
}

function syncGroupActive(groupEl, attr, value) {
  for (const el of groupEl.querySelectorAll("button")) {
    const active = el.dataset[attr] === value;
    el.classList.toggle("active", active);
    el.setAttribute("aria-pressed", String(active));
  }
}

function loadPreferences() {
  try {
    const raw = localStorage.getItem(MODE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && typeof saved === "object") {
      if (saved.lang && SNIPPETS[saved.lang]) currentLang = saved.lang;
      if (saved.diff && SNIPPETS[currentLang]?.[saved.diff]) currentDiff = saved.diff;
      if (saved.mode === "time" || saved.mode === "lines" || saved.mode === "snippet") {
        currentMode = saved.mode;
      }
      if (Number.isInteger(saved.time) && saved.time >= 5 && saved.time <= 3600) {
        timeValue = saved.time;
      }
      if (Number.isInteger(saved.lines) && saved.lines >= 1 && saved.lines <= 200) {
        linesValue = saved.lines;
      }
    }
  } catch {}
  syncGroupActive(langGroup, "lang", currentLang);
  syncGroupActive(diffGroup, "diff", currentDiff);
  syncGroupActive(modeGroup, "mode", currentMode);
}

function renderModeSub() {
  if (currentMode === "snippet") {
    const list = SNIPPETS[currentLang][currentDiff];
    const p = list[idx % list.length];
    const info = document.createElement("div");
    info.className = "mode-snippet-info";
    const strong = document.createElement("strong");
    strong.textContent = p.title;
    const badge = document.createElement("span");
    badge.className = "badge badge-diff";
    badge.textContent = currentDiff;
    info.append(strong, badge);
    modeSub.replaceChildren(info);
    return;
  }

  const isTime = currentMode === "time";
  const presets = isTime ? TIME_PRESETS : LINES_PRESETS;
  const activeVal = isTime ? timeValue : linesValue;
  const isCustom = !presets.includes(activeVal);

  const nodes = presets.map((val) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const active = activeVal === val;
    btn.className = active ? "sub-btn active" : "sub-btn";
    btn.dataset.val = String(val);
    btn.setAttribute("aria-pressed", String(active));
    btn.textContent = String(val);
    return btn;
  });

  const customBtn = document.createElement("button");
  customBtn.type = "button";
  customBtn.className = isCustom ? "sub-btn active" : "sub-btn";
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
  if (document.activeElement && document.activeElement !== document.body) {
    document.activeElement.blur();
  }
}

/* =====================================================================
   3. LOADING A PROBLEM / MODE STREAM
   st.state[i]: 0 = untyped, 1 = correct, 2 = wrong
   st.auto[i] : true if the char was skipped automatically (indentation)
   ===================================================================== */
function reset(reuseLast = false) {
  const targetVal = currentMode === "time" ? timeValue : currentMode === "lines" ? linesValue : idx;
  const target = (reuseLast && lastTarget)
    ? lastTarget
    : buildCodeTarget(currentLang, currentDiff, currentMode, targetVal);
  lastTarget = target;

  const n = target.code.length;
  st = {
    mode: currentMode,
    target: targetVal,
    title: target.title,
    lastTitle: target.lastTitle,
    text: target.code,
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
    done: false,
    timedOut: false,
  };
  clearInterval(timer);
  clearTimeout(expireTimer);
  clearTimeout(idleTimer);
  cursorEl.classList.remove("typing");

  $("title").textContent = target.title;
  $("lang-badge").textContent = currentLang;
  $("diff-badge").textContent = currentDiff;

  const isLines = currentMode === "lines";
  linesStat.hidden = !isLines;
  liveStats.classList.toggle("stats-4", isLines);

  $("results").hidden = true;
  $("typing").hidden = false;
  targetScrollTop = 0;
  codeEl.scrollTop = 0;
  renderModeSub();
  replayAnimation(editorShell);

  textEl.replaceChildren(...Array.from(target.code, createCharSpan));
  spans = textEl.children;
  moveCursor();
  updateStats();
}

/* =====================================================================
   4. RENDERING HELPERS
   ===================================================================== */
// Update one character's color class from its state.
function paint(i) {
  const base = st.text[i] === "\n" ? "ch nl" : "ch";
  spans[i].className = base + (st.state[i] === 1 ? " ok" : st.state[i] === 2 ? " bad" : "");
}

function ensureCursorVisible() {
  if (!spans.length || $("typing").hidden) return;
  const s = spans[Math.min(st.pos, spans.length - 1)];
  const lineTop = s.offsetTop;
  const lineBottom = lineTop + s.offsetHeight;
  const viewTop = targetScrollTop;
  const viewBottom = viewTop + codeEl.clientHeight;
  const pad = 42;
  let nextTop = null;
  if (lineBottom + pad > viewBottom) {
    nextTop = lineBottom + pad - codeEl.clientHeight;
  } else if (lineTop - pad < viewTop) {
    nextTop = Math.max(0, lineTop - pad);
  }
  if (nextTop !== null && nextTop !== targetScrollTop) {
    targetScrollTop = nextTop;
    codeEl.scrollTop = nextTop;
  }
}

// Slide the cursor to the current character (CSS animates the move).
function moveCursor() {
  if (!spans.length || $("typing").hidden) return;
  const s = spans[Math.min(st.pos, spans.length - 1)];
  cursorEl.style.transform = "translate(" + s.offsetLeft + "px, " + s.offsetTop + "px)";
  ensureCursorVisible();
}

function markTypingActive() {
  cursorEl.classList.add("typing");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => cursorEl.classList.remove("typing"), 500);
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
  const s = getStats();
  if (st.mode === "time" && st.start && s.remaining <= 0 && !st.done) {
    finish(true);
    return;
  }
  $("wpm").textContent = s.net;
  $("acc").textContent = s.acc + "%";
  if (st.mode === "time") {
    $("time").textContent = (st.start ? s.remaining : st.target).toFixed(1) + "s";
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
  st.lastTitle = chunk.lastTitle;
  st.text += addition;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < addition.length; i++) {
    st.state.push(0);
    st.auto.push(false);
    frag.appendChild(createCharSpan(addition[i]));
  }
  textEl.appendChild(frag);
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
    timer = setInterval(updateStats, 100);
    if (st.mode === "time") {
      expireTimer = setTimeout(() => {
        if (!st.done) finish(true);
      }, st.target * 1000);
    }
  }
  const want = st.text[st.pos];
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
  if (want === "\n") skipIndent();
  if (st.mode === "time" && (st.totalNewlines - st.newlinesBeforePos) <= TIME_REFILL_THRESHOLD) {
    appendCodeChunk();
  }
  if (st.pos >= st.text.length) return finish(false);
  markTypingActive();
  moveCursor();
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
  markTypingActive();
  moveCursor();
  updateStats();
}

/* =====================================================================
   7. RESULTS SCREEN
   ===================================================================== */
function formatConfigBadge() {
  if (st.mode === "time") return currentLang + " \u2022 time " + st.target + "s";
  if (st.mode === "lines") return currentLang + " \u2022 lines " + st.target;
  return currentLang + " \u2022 snippet";
}

function finish(timedOut = false) {
  st.done = true;
  st.timedOut = timedOut;
  st.end = timedOut ? st.start + st.target * 1000 : performance.now();
  clearInterval(timer);
  clearTimeout(expireTimer);
  clearTimeout(idleTimer);
  cursorEl.classList.remove("typing");

  const s = getStats();
  $("results-title").textContent = st.mode === "snippet"
    ? st.title
    : st.mode === "time"
      ? currentLang + " Time Trial"
      : currentLang + " Lines Sprint";
  $("results-config").textContent = formatConfigBadge();
  $("results-meta").textContent = currentDiff;
  $("r-wpm").textContent = s.net;
  $("r-raw").textContent = s.raw;
  $("r-acc").textContent = s.acc + "%";
  $("r-time").textContent = s.secs.toFixed(1) + "s";

  // Most missed symbols, highest count first
  const list = $("misses");
  const rows = Object.entries(st.misses).sort((a, b) => b[1] - a[1]);
  list.replaceChildren(...(rows.length ? rows : [null]).map((row) => {
    const li = document.createElement("li");
    if (!row) {
      li.className = "none";
      li.textContent = "No symbol mistakes. Clean run.";
      return li;
    }
    const k = document.createElement("kbd");
    k.textContent = row[0];
    const n = document.createElement("span");
    n.className = "count";
    n.textContent = "x" + row[1];
    li.append(k, n);
    return li;
  }));

  $("typing").hidden = true;
  const resultsEl = $("results");
  resultsEl.hidden = false;
  replayAnimation(resultsEl);
}

function nextProblem() {
  if (currentMode === "snippet") {
    idx = (idx + 1) % SNIPPETS[currentLang][currentDiff].length;
  }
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
    for (const el of groupEl.querySelectorAll(".seg-btn")) {
      const active = el === btn;
      el.classList.toggle("active", active);
      el.setAttribute("aria-pressed", String(active));
    }
    btn.blur();
    onSelect(value);
  });
}

bindSegmented(langGroup, "lang", (val) => {
  if (val === currentLang) return;
  currentLang = val;
  idx = 0;
  savePreferences();
  reset(false);
});

bindSegmented(diffGroup, "diff", (val) => {
  if (val === currentDiff) return;
  currentDiff = val;
  idx = 0;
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
  syncGroupActive(modeGroup, "mode", currentMode);
  savePreferences();
  reset(false);
});

modeSub.addEventListener("click", (e) => {
  const btn = e.target.closest(".sub-btn");
  if (!btn) return;
  btn.blur();
  if (btn.dataset.custom === "true") {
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

themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "liquid-glass" ? "amoled" : "liquid-glass";
  applyTheme(next, true);
  themeToggle.blur();
});

$("restart").addEventListener("click", () => { document.activeElement?.blur(); reset(false); });
$("retry").addEventListener("click", () => { document.activeElement?.blur(); reset(true); });
$("next").addEventListener("click", () => { document.activeElement?.blur(); nextProblem(); });

document.addEventListener("keydown", (e) => {
  if (!customModal.hidden) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeCustomModal();
    }
    return;
  }
  if (e.key === "Escape") { e.preventDefault(); reset(false); return; }
  if (e.target.closest("button") && (e.key === "Enter" || e.key === " ")) return;
  if (st.done) {
    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      nextProblem();
    }
    return;
  }
  if (e.key === "Tab" || e.key === " ") e.preventDefault();   // no focus jump or page scroll
  if (e.ctrlKey || e.metaKey || e.altKey) return;             // keep browser shortcuts working
  if (e.key === "Backspace") { e.preventDefault(); backspace(); return; }
  const ch = e.key === "Enter" ? "\n" : e.key.length === 1 ? e.key : null;
  if (ch === null) return;                                    // ignore Shift, arrows, etc.
  e.preventDefault();
  typeChar(ch);
});

window.addEventListener("resize", moveCursor);
document.fonts.ready.then(moveCursor);     // re-align once JetBrains Mono has loaded

applyTheme(document.documentElement.dataset.theme, false);
loadPreferences();
reset(false);
