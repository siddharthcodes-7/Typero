/* =====================================================================
   1. DATASET LOADER, CACHE & OFFLINE FALLBACKS
   Pools are lazy-loaded per (language, difficulty) from
   ./data/{lang}-{diff}.json and cached in memory for the session.
   ===================================================================== */
const LANG_KEYS = {
  Python: "python",
  JavaScript: "javascript",
  "C++": "cpp",
  Java: "java",
};

const DIFF_KEYS = {
  Easy: "easy",
  Medium: "medium",
  Hard: "hard",
};

const FALLBACK_SNIPPETS = {
  Python: {
    id: 1,
    title: "Two Sum",
    code: `def twoSum(nums, target):
  seen = {}
  for i, n in enumerate(nums):
    if target - n in seen:
      return [seen[target - n], i]
    seen[n] = i
  return []`,
  },
  JavaScript: {
    id: 1,
    title: "Two Sum",
    code: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(nums[i], i);
  }
  return [];
}`,
  },
  "C++": {
    id: 1,
    title: "Two Sum",
    code: `class Solution {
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
};`,
  },
  Java: {
    id: 1,
    title: "Two Sum",
    code: `class Solution {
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
}`,
  },
};

const poolCache = new Map();
const inFlightPools = new Map();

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
const LABEL = { python: "Python", javascript: "JavaScript", "c++": "C++", cpp: "C++", java: "Java" };
function syncMeta(lang, difficulty, snippetName) {
  const key = String(lang).toLowerCase();
  const diff = String(difficulty).toLowerCase();
  const title = document.getElementById("snippetTitle");
  if (title) title.textContent = snippetName || `solution.${EXT[key] || "txt"}`;
  const badge = document.getElementById("diffBadge");
  if (badge) badge.textContent = diff.charAt(0).toUpperCase() + diff.slice(1);
  const l = document.querySelector('[data-status="lang"]');
  if (l) l.textContent = LABEL[key] || lang;
  const d = document.querySelector('[data-status="diff"]');
  if (d) d.textContent = diff.charAt(0).toUpperCase() + diff.slice(1);
}

function shuffleCopy(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getPoolKey(language, difficulty) {
  const langKey = LANG_KEYS[language] || "python";
  const diffKey = DIFF_KEYS[difficulty] || "easy";
  return langKey + "-" + diffKey;
}

function getFallbackPool(language) {
  return {
    items: [FALLBACK_SNIPPETS[language] || FALLBACK_SNIPPETS.Python],
    cursor: 0,
  };
}

async function loadPool(lang, diff) {
  const key = getPoolKey(lang, diff);
  if (poolCache.has(key)) return poolCache.get(key);
  if (inFlightPools.has(key)) return inFlightPools.get(key);

  const url = "./data/" + key + ".json";
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then((data) => {
      const valid = Array.isArray(data)
        ? data.filter((item) => item && typeof item.title === "string" && typeof item.code === "string" && item.code.length > 0)
        : [];
      const items = valid.length ? shuffleCopy(valid) : [FALLBACK_SNIPPETS[lang] || FALLBACK_SNIPPETS.Python];
      const entry = { items, cursor: 0 };
      poolCache.set(key, entry);
      return entry;
    })
    .catch((err) => {
      const hint = window.location.protocol === "file:"
        ? "Typero cannot fetch ./data/*.json over file:// due to browser CORS. Serve the files/ directory with a local server (e.g. `python -m http.server`)."
        : "Failed to load " + url + ". Using offline fallback snippet.";
      console.warn(hint, err);
      const entry = getFallbackPool(lang);
      poolCache.set(key, entry);
      return entry;
    })
    .finally(() => {
      inFlightPools.delete(key);
    });

  inFlightPools.set(key, promise);
  return promise;
}

function nextSnippetFromPool(pool, prevTitle) {
  const items = pool && pool.items && pool.items.length ? pool.items : [FALLBACK_SNIPPETS.Python];
  if (items.length === 1) return items[0];

  if (pool.cursor >= items.length) {
    pool.items = shuffleCopy(items);
    pool.cursor = 0;
  }

  let idx = pool.cursor;
  if (prevTitle && pool.items[idx].title === prevTitle && pool.items.length > 1) {
    const swapIdx = (idx + 1) % pool.items.length;
    [pool.items[idx], pool.items[swapIdx]] = [pool.items[swapIdx], pool.items[idx]];
  }
  pool.cursor++;
  return pool.items[idx];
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

const SYNTAX_RULES = {
  Python: {
    keywords: new Set([
      "def", "class", "return", "if", "elif", "else", "for", "while", "in",
      "not", "and", "or", "is", "break", "continue", "pass", "try", "except",
      "finally", "raise", "with", "as", "import", "from", "lambda", "yield",
      "global", "nonlocal", "assert", "del", "async", "await", "match", "case",
    ]),
    types: new Set([
      "int", "float", "str", "bool", "list", "dict", "set", "tuple", "bytes",
      "List", "Dict", "Set", "Tuple", "Optional", "Any", "Union", "Deque",
      "Counter", "defaultdict", "heapq", "bisect", "Self", "Solution",
      "ListNode", "TreeNode", "Node",
    ]),
    constants: new Set(["True", "False", "None"]),
  },
  JavaScript: {
    keywords: new Set([
      "function", "class", "return", "if", "else", "for", "while", "do",
      "switch", "case", "default", "break", "continue", "const", "let", "var",
      "of", "in", "new", "this", "super", "extends", "try", "catch", "finally",
      "throw", "typeof", "instanceof", "void", "delete", "async", "await",
      "yield", "import", "export", "from", "static",
    ]),
    types: new Set([
      "Map", "Set", "Array", "Object", "String", "Number", "Boolean", "Math",
      "JSON", "Promise", "RegExp", "Date", "Int32Array", "Uint32Array",
      "Float64Array", "BigInt", "Error", "Symbol", "ListNode", "TreeNode", "Node",
    ]),
    constants: new Set(["true", "false", "null", "undefined", "NaN", "Infinity"]),
  },
  "C++": {
    keywords: new Set([
      "class", "struct", "public", "private", "protected", "return", "if",
      "else", "for", "while", "do", "switch", "case", "default", "break",
      "continue", "const", "constexpr", "static", "virtual", "override",
      "inline", "auto", "using", "namespace", "template", "typename", "sizeof",
      "new", "delete", "this", "throw", "try", "catch", "typedef", "enum",
      "operator", "friend",
    ]),
    types: new Set([
      "int", "long", "short", "char", "bool", "void", "double", "float",
      "size_t", "uint32_t", "uint64_t", "int64_t", "unsigned", "signed",
      "string", "vector", "unordered_map", "unordered_set", "map", "set",
      "pair", "tuple", "queue", "deque", "priority_queue", "stack", "array",
      "bitset", "list", "std", "Solution", "ListNode", "TreeNode", "Node",
    ]),
    constants: new Set(["true", "false", "nullptr", "NULL", "INT_MAX", "INT_MIN", "LLONG_MAX", "LLONG_MIN"]),
  },
  Java: {
    keywords: new Set([
      "class", "interface", "public", "private", "protected", "return", "if",
      "else", "for", "while", "do", "switch", "case", "default", "break",
      "continue", "static", "final", "abstract", "extends", "implements",
      "new", "this", "super", "throws", "throw", "try", "catch", "finally",
      "import", "package", "instanceof", "enum", "synchronized", "volatile",
    ]),
    types: new Set([
      "int", "long", "short", "byte", "char", "boolean", "void", "double",
      "float", "String", "Integer", "Long", "Double", "Float", "Boolean",
      "Character", "Object", "Math", "Arrays", "Collections", "List",
      "ArrayList", "LinkedList", "Map", "HashMap", "TreeMap", "Set",
      "HashSet", "TreeSet", "Queue", "Deque", "ArrayDeque", "PriorityQueue",
      "Stack", "StringBuilder", "Solution", "ListNode", "TreeNode", "Node", "Pair",
    ]),
    constants: new Set(["true", "false", "null"]),
  },
};

const BRACKET_PAIRS = { "(": ")", "[": "]", "{": "}" };
const CLOSE_BRACKETS = { ")": "(", "]": "[", "}": "{" };

function isRegexAllowed(prevNonSpace, prevWord) {
  if (!prevNonSpace) return true;
  if ("(=,:[!&|?{};~^%*/+-<>".includes(prevNonSpace)) return true;
  return /^(return|throw|case|typeof|void|delete|in|of|await|yield|else|do)$/.test(prevWord);
}

// Single-pass language-aware tokenizer returning one token class string per character.
function tokenizeCode(code, lang, bracketStack = []) {
  const rules = SYNTAX_RULES[lang] || SYNTAX_RULES.Python;
  const isPython = lang === "Python";
  const isJs = lang === "JavaScript";
  const isCpp = lang === "C++";
  const n = code.length;
  const tokens = new Array(n).fill("");
  let i = 0;
  let prevNonSpace = "";
  let prevWord = "";

  const fill = (start, end, cls) => {
    for (let k = start; k < end; k++) tokens[k] = cls;
  };

  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];

    // Whitespace
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      if (ch === "\n") prevWord = "";
      i++;
      continue;
    }

    // Python line comments
    if (isPython && ch === "#") {
      let j = i + 1;
      while (j < n && code[j] !== "\n") j++;
      fill(i, j, "token-comment");
      i = j;
      continue;
    }

    // C-family comments
    if (!isPython && ch === "/" && next === "/") {
      let j = i + 2;
      while (j < n && code[j] !== "\n") j++;
      fill(i, j, "token-comment");
      i = j;
      continue;
    }
    if (!isPython && ch === "/" && next === "*") {
      let j = i + 2;
      while (j < n && !(code[j] === "*" && code[j + 1] === "/")) j++;
      j = Math.min(n, j + 2);
      fill(i, j, "token-comment");
      i = j;
      continue;
    }

    // C++ preprocessor directives
    if (isCpp && ch === "#") {
      let j = i + 1;
      while (j < n && /[A-Za-z_]/.test(code[j])) j++;
      fill(i, j, "token-keyword");
      prevNonSpace = "#";
      prevWord = "";
      i = j;
      continue;
    }

    // Python strings (including r/f/b/u prefixes and triple quotes)
    if (isPython) {
      const sm = code.slice(i, i + 5).match(/^([rfbuRFBU]{0,2})('''|"""|'|")/);
      if (sm) {
        const delim = sm[2];
        const isTriple = delim.length === 3;
        let j = i + sm[1].length + delim.length;
        while (j < n) {
          if (code[j] === "\\") {
            j += 2;
            continue;
          }
          if (isTriple) {
            if (code.startsWith(delim, j)) {
              j += 3;
              break;
            }
            j++;
          } else {
            const c = code[j++];
            if (c === delim || c === "\n") break;
          }
        }
        fill(i, j, "token-string");
        prevNonSpace = delim[0];
        prevWord = "";
        i = j;
        continue;
      }
    }

    // C++ raw string literals: R"delim(...)delim"
    if (isCpp && ch === "R" && next === '"') {
      const rm = code.slice(i + 2).match(/^([^()\s\\]{0,16})\(/);
      if (rm) {
        const endToken = ")" + rm[1] + '"';
        const endIdx = code.indexOf(endToken, i + 2 + rm[0].length);
        if (endIdx !== -1) {
          const j = endIdx + endToken.length;
          fill(i, j, "token-string");
          prevNonSpace = '"';
          prevWord = "";
          i = j;
          continue;
        }
      }
    }

    // C-family strings, char literals, and JS template literals
    if (!isPython && (ch === "'" || ch === '"' || (isJs && ch === "`"))) {
      let j = i + 1;
      while (j < n) {
        const c = code[j++];
        if (c === "\\") {
          if (j < n) j++;
          continue;
        }
        if (c === ch || (ch !== "`" && c === "\n")) break;
      }
      fill(i, j, "token-string");
      prevNonSpace = ch;
      prevWord = "";
      i = j;
      continue;
    }

    // JS regex literals
    if (isJs && ch === "/" && next !== "/" && next !== "*" && isRegexAllowed(prevNonSpace, prevWord)) {
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < n) {
        const rc = code[j];
        if (rc === "\n") break;
        if (rc === "\\") {
          j += 2;
          continue;
        }
        if (rc === "[") inClass = true;
        else if (rc === "]" && inClass) inClass = false;
        else if (rc === "/" && !inClass) {
          closed = true;
          j++;
          while (j < n && /[a-z]/i.test(code[j])) j++;
          break;
        }
        j++;
      }
      if (closed) {
        fill(i, j, "token-string");
        prevNonSpace = "/";
        prevWord = "";
        i = j;
        continue;
      }
    }

    // Bracket pair colorization: () {} []
    if (BRACKET_PAIRS[ch]) {
      const level = (bracketStack.length % 3) + 1;
      bracketStack.push({ open: ch, level });
      tokens[i] = "token-bracket-" + level + " token-symbol";
      prevNonSpace = ch;
      prevWord = "";
      i++;
      continue;
    }
    if (CLOSE_BRACKETS[ch]) {
      const expected = CLOSE_BRACKETS[ch];
      let level = 1;
      for (let s = bracketStack.length - 1; s >= 0; s--) {
        if (bracketStack[s].open === expected) {
          level = bracketStack[s].level;
          bracketStack.splice(s, bracketStack.length - s);
          break;
        }
      }
      tokens[i] = "token-bracket-" + level + " token-symbol";
      prevNonSpace = ch;
      prevWord = "";
      i++;
      continue;
    }

    // Numeric literals
    if ((ch >= "0" && ch <= "9") || (ch === "." && next >= "0" && next <= "9")) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxXbBoO._uUlLfF]/.test(code[j])) j++;
      fill(i, j, "token-number");
      prevNonSpace = code[j - 1];
      prevWord = "";
      i = j;
      continue;
    }

    // Identifiers: keywords, constants, types, functions, variables
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[\w$]/.test(code[j])) j++;
      const word = code.slice(i, j);
      let cls;
      if (rules.keywords.has(word)) {
        cls = "token-keyword";
      } else if (rules.constants.has(word) || /^[A-Z][A-Z0-9_]+$/.test(word)) {
        cls = "token-number";
      } else if (rules.types.has(word) || /^[A-Z][A-Za-z0-9]*$/.test(word)) {
        cls = "token-type";
      } else {
        let look = j;
        while (look < n && (code[look] === " " || code[look] === "\t")) look++;
        cls = code[look] === "(" ? "token-function" : "token-variable";
      }
      fill(i, j, cls);
      prevNonSpace = word[word.length - 1];
      prevWord = word;
      i = j;
      continue;
    }

    // Multi-char structural delimiters
    const pair = ch + (next || "");
    if (pair === "=>" || pair === "::" || pair === "->" || pair === ":=") {
      fill(i, i + 2, "token-operator token-symbol");
      prevNonSpace = next;
      prevWord = "";
      i += 2;
      continue;
    }

    // Operators & punctuation
    tokens[i] = "token-operator";
    prevNonSpace = ch;
    prevWord = "";
    i++;
  }

  return tokens;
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
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const s = createCharSpan(ch, tokens[i] || "");
    spans.push(s);
    lineEl.appendChild(s);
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
      mode: currentMode,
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
    }
  } catch {}
  syncGroupActive(langGroup, "lang", currentLang);
  syncGroupActive(diffGroup, "diff", currentDiff);
  syncGroupActive(modeGroup, "mode", currentMode);
}

function renderModeSub() {
  if (currentMode === "snippet") {
    modeSub.hidden = true;
    modeSub.replaceChildren();
    return;
  }

  modeSub.hidden = false;
  const isTime = currentMode === "time";
  const presets = isTime ? TIME_PRESETS : LINES_PRESETS;
  const activeVal = isTime ? timeValue : linesValue;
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
  if (document.activeElement && document.activeElement !== document.body) {
    document.activeElement.blur();
  }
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
  codeEl.textContent = "Loading snippets...";
}

function startRun(target, targetVal) {
  lastTarget = target;
  const n = target.code.length;
  const bracketStack = [];
  const tokens = tokenizeCode(target.code, currentLang, bracketStack);
  st = {
    mode: currentMode,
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

  codeEl.className = "code";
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
  const additionTokens = tokenizeCode(addition, currentLang, st.bracketStack);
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

$("restart").addEventListener("click", () => { document.activeElement?.blur(); reset(false); });

document.addEventListener("keydown", (e) => {
  if (!customModal.hidden) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeCustomModal();
    }
    return;
  }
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
  if (e.key === "Backspace") { e.preventDefault(); backspace(); return; }
  const ch = e.key === "Enter" ? "\n" : e.key.length === 1 ? e.key : null;
  if (ch === null) return;                                    // ignore Shift, arrows, etc.
  e.preventDefault();
  typeChar(ch);
});

document.addEventListener("DOMContentLoaded", () => {
  if (window.TyperoUI) {
    window.TyperoUI.onNext = () => nextProblem();
    window.TyperoUI.progressDriven = currentMode === "time";
  }
});

loadPreferences();
reset(false);
