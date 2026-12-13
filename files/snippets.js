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
  words: "words",
};

const DIFF_KEYS = {
  Easy: "easy",
  Medium: "medium",
  Hard: "hard",
};

// Each paragraph has explicit lines for the line-count mode. The editor wraps
// each line to fit its available width.
const WORD_PASSAGES = {
  Easy: [
    ["walk along the quiet road and turn by the green gate", "take a book and sit beside the open window", "the sun is warm and the air is cool"],
    ["pick a soft shirt and put your shoes by the door", "bring some water for the trip and pack a small lunch", "we can stop at the park after the rain"],
    ["find a seat near the back and wait for your friend", "she will read the note when she comes home", "it is good to rest before a busy day"],
    ["the little dog ran over the hill and down to the lake", "we left the lamp on so the room would feel warm", "take your time and try one word at a time"]
  ],
  Medium: [
    ["Make the common path easy to find, then give the rare case a clear home.", "A readable name saves a reader from tracing the whole program.", "If a test fails, write down what changed before making a second guess."],
    ["The morning ferry arrived late, but the market was already busy.", "A baker's tray of rolls warmed the air as people passed the quay.", "By noon, the clouds had cleared and the boats cast sharp shadows."],
    ["A clear interface shows the next useful action without demanding attention.", "We kept the shortcut, checked the error message, and moved the button.", "When two details compete, ask which one helps someone complete the task."],
    ["Leave a little margin for the unexpected; even good plans change.", "The map's shortest path led through a narrow lane and into a square.", "We stopped for coffee, checked the time, and took the long way home."]
  ],
  Hard: [
    ["After 3 revisions, the specification was precise: preserve idempotency in every retry.", "An ambiguous response - especially a partial one - should surface its provenance.", "We agreed on 99.9% availability; the proposed exception, however, remained contentious."],
    ["The expedition recorded 18.75 kilometers before dusk; its altimeter disagreed by 42 meters.", "A serpentine ridge lay ahead, obscured by haze and intermittent rain.", "The guide's instruction was succinct: \"Keep the cairns on your left.\""],
    ["A well-documented invariant survives changes to both terminology and implementation.", "Consider 2 hypotheses: the queue is saturated, or its backpressure policy is ineffective.", "Measure, refute, and repeat - every conclusion should have a reproducible test."],
    ["The archivist catalogued 1,246 entries; only 73 required further corroboration.", "The index cross-referenced the apparitions, omissions, and editorial conjectures.", "Was the discrepancy deliberate? The marginalia offered evidence, but no certainty."]
  ]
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
  if (lang === "words") {
    const items = (WORD_PASSAGES[diff] || WORD_PASSAGES.Easy).map((lines, i) => ({
      title: "Passage " + (i + 1),
      code: lines.join("\n")
    }));
    const entry = { items: shuffleCopy(items), cursor: 0 };
    poolCache.set(key, entry);
    return entry;
  }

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
