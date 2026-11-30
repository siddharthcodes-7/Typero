import { execFileSync } from "node:child_process";
import fs from "node:fs";
import moduleApi from "node:module";
import path from "node:path";
import vm from "node:vm";

// Silence Node's ExperimentalWarning for module.stripTypeScriptTypes so the build table stays clean.
const origEmitWarning = process.emitWarning;
process.emitWarning = (warning, ...args) => {
  const msg = typeof warning === "string" ? warning : warning?.message || "";
  if (msg.includes("stripTypeScriptTypes")) return;
  return origEmitWarning.call(process, warning, ...args);
};

const ROOT = path.resolve(import.meta.dirname, "..");
const TMP_REPO = path.join(ROOT, ".tmp", "doocs-leetcode");
const SOLUTION_DIR = path.join(TMP_REPO, "solution");
const DATA_DIR = path.join(ROOT, "files", "data");
const REPO_URL = "https://github.com/doocs/leetcode.git";

const DIFFS = ["Easy", "Medium", "Hard"];
const TARGET_QUOTA = { Easy: 333, Medium: 333, Hard: 334 };
const LANGUAGE_TARGETS = [
  { key: "python", label: "Python", exts: [".py"] },
  { key: "javascript", label: "JavaScript", exts: [".js", ".ts"] },
  { key: "cpp", label: "C++", exts: [".cpp"] },
  { key: "java", label: "Java", exts: [".java"] },
];

const DIFF_MAP = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
  "简单": "Easy",
  "中等": "Medium",
  "困难": "Hard",
};

function ensureRepo() {
  if (fs.existsSync(SOLUTION_DIR)) {
    console.log("Using existing clone at " + path.relative(ROOT, TMP_REPO));
    return;
  }
  fs.mkdirSync(path.dirname(TMP_REPO), { recursive: true });
  console.log("Cloning doocs/leetcode (--depth 1) into " + path.relative(ROOT, TMP_REPO) + "...");
  execFileSync("git", ["clone", "--depth", "1", REPO_URL, TMP_REPO], { stdio: "inherit" });
}

function isAsciiPrintable(text) {
  return /^[\x20-\x7E]+$/.test(text);
}

function parseDifficulty(text) {
  const fm = text.match(/^difficulty:\s*([^\r\n]+)/im);
  if (fm) {
    const mapped = DIFF_MAP[fm[1].trim().toLowerCase()] || DIFF_MAP[fm[1].trim()];
    if (mapped) return mapped;
  }
  const badge = text.match(/difficulty[-:\s]+(Easy|Medium|Hard)/i);
  if (badge) {
    return DIFF_MAP[badge[1].toLowerCase()] || null;
  }
  return null;
}

function parseTitle(text, fallbackTitle) {
  const heading = text.match(/^#\s*\[\s*(?:\d+\.\s*)?([^\]]+)\]/m) || text.match(/^#\s*(?:\d+\.\s*)?([^\r\n]+)/m);
  const raw = heading ? heading[1].trim() : fallbackTitle;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (cleaned && isAsciiPrintable(cleaned)) return cleaned;
  const fb = fallbackTitle.replace(/\s+/g, " ").trim();
  return fb && isAsciiPrintable(fb) ? fb : null;
}

function readProblemMeta(problemDir, folderName) {
  const m = folderName.match(/^(\d+)\.(.+)$/);
  if (!m) return null;
  const id = Number.parseInt(m[1], 10);
  if (!Number.isInteger(id) || id <= 0) return null;
  const fallbackTitle = m[2].replace(/_/g, " ").trim();

  const enPath = path.join(problemDir, "README_EN.md");
  const cnPath = path.join(problemDir, "README.md");
  const enText = fs.existsSync(enPath) ? fs.readFileSync(enPath, "utf8") : "";
  const cnText = fs.existsSync(cnPath) ? fs.readFileSync(cnPath, "utf8") : "";
  if (!enText && !cnText) return null;

  const difficulty = parseDifficulty(enText) || parseDifficulty(cnText);
  if (!difficulty) return null;

  const title = parseTitle(enText, fallbackTitle) || parseTitle(cnText, fallbackTitle);
  if (!title) return null;

  return { id, title, difficulty };
}

function isRegexStart(prevNonSpace, prevWord) {
  if (!prevNonSpace) return true;
  if ("(=,:[!&|?{};~^%*/+-<>".includes(prevNonSpace)) return true;
  return /^(return|throw|case|typeof|void|delete|in|of|await|yield|else|do)$/.test(prevWord);
}

// State-machine comment stripper for JS / TS / C++ / Java that preserves strings and regex literals.
function stripCComments(src, { allowBackticks = false, allowRegex = false, allowCppRaw = false } = {}) {
  let out = "";
  let i = 0;
  const n = src.length;
  let prevNonSpace = "";
  let prevWord = "";

  const updatePrev = (ch) => {
    if (ch === " " || ch === "\t" || ch === "\r") return;
    if (ch === "\n") {
      if (prevNonSpace && !";{}:,".includes(prevNonSpace)) {
        // Keep last non-space char if statement continues; reset word boundary
      }
      prevWord = "";
      return;
    }
    prevNonSpace = ch;
  };

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];

    // C++ raw string literal: R"delim(...)delim"
    if (allowCppRaw && ch === "R" && next === '"') {
      const m = src.slice(i + 2).match(/^([^()\s\\]{0,16})\(/);
      if (m) {
        const delim = m[1];
        const endToken = ")" + delim + '"';
        const bodyStart = i + 2 + m[0].length;
        const endIdx = src.indexOf(endToken, bodyStart);
        if (endIdx !== -1) {
          const chunk = src.slice(i, endIdx + endToken.length);
          out += chunk;
          i = endIdx + endToken.length;
          prevNonSpace = '"';
          prevWord = "";
          continue;
        }
      }
    }

    // Single-line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < n && src[i] !== "\n") i++;
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      i += 2;
      let hadNewline = false;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") hadNewline = true;
        i++;
      }
      i += 2;
      if (hadNewline) {
        out += "\n";
      } else if (out.length && !/\s/.test(out[out.length - 1]) && i < n && !/\s/.test(src[i])) {
        out += " ";
      }
      continue;
    }

    // Quoted strings & char literals
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === "\\") {
          if (i < n) {
            out += src[i];
            i++;
          }
          continue;
        }
        if (c === quote || c === "\n") break;
      }
      prevNonSpace = quote;
      prevWord = "";
      continue;
    }

    // JS/TS template literal
    if (allowBackticks && ch === "`") {
      out += ch;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === "\\") {
          if (i < n) {
            out += src[i];
            i++;
          }
          continue;
        }
        if (c === "`") break;
      }
      prevNonSpace = "`";
      prevWord = "";
      continue;
    }

    // JS/TS regex literal
    if (allowRegex && ch === "/" && next !== "/" && next !== "*" && isRegexStart(prevNonSpace, prevWord)) {
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < n) {
        const rc = src[j];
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
          while (j < n && /[a-z]/i.test(src[j])) j++;
          break;
        }
        j++;
      }
      if (closed) {
        out += src.slice(i, j);
        i = j;
        prevNonSpace = "/";
        prevWord = "";
        continue;
      }
    }

    // Track identifier words for regex disambiguation
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[\w$]/.test(src[j])) j++;
      const word = src.slice(i, j);
      out += word;
      prevNonSpace = word[word.length - 1];
      prevWord = word;
      i = j;
      continue;
    }

    out += ch;
    updatePrev(ch);
    i++;
  }

  return out;
}

// State-machine Python stripper: removes # comments and standalone triple-quoted docstrings.
function stripPythonCommentsAndDocstrings(src) {
  let out = "";
  let i = 0;
  const n = src.length;

  const isStandalonePrefix = (startIdx) => {
    let k = startIdx - 1;
    while (k >= 0 && (src[k] === " " || src[k] === "\t")) k--;
    return k < 0 || src[k] === "\n";
  };

  while (i < n) {
    const ch = src[i];

    // String with optional prefix (r/f/b/u/rf/fr/rb/br)
    const strMatch = src.slice(i, i + 5).match(/^([rfbuRFBU]{0,2})('''|"""|'|")/);
    if (strMatch) {
      const prefix = strMatch[1];
      const delim = strMatch[2];
      const isTriple = delim.length === 3;
      const startPos = i;
      i += prefix.length + delim.length;
      while (i < n) {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (isTriple) {
          if (src.startsWith(delim, i)) {
            i += 3;
            break;
          }
          i++;
        } else {
          const c = src[i];
          i++;
          if (c === delim || c === "\n") break;
        }
      }

      if (isTriple && !prefix && isStandalonePrefix(startPos)) {
        // Check if nothing non-whitespace/comment remains on the closing line
        let rest = i;
        while (rest < n && (src[rest] === " " || src[rest] === "\t")) rest++;
        if (rest >= n || src[rest] === "\n" || src[rest] === "\r" || src[rest] === "#") {
          if (src[rest] === "#") {
            while (rest < n && src[rest] !== "\n") rest++;
          }
          // Trim trailing indent spaces written on this line before the docstring
          out = out.replace(/[ \t]+$/, "");
          i = rest;
          continue;
        }
      }

      out += src.slice(startPos, i);
      continue;
    }

    if (ch === "#") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

function collapseInnerSpacesOutsideStrings(line) {
  let out = "";
  let i = 0;
  const n = line.length;
  while (i < n) {
    const ch = line[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      const q = ch;
      out += q;
      i++;
      while (i < n) {
        const c = line[i];
        out += c;
        i++;
        if (c === "\\" && i < n) {
          out += line[i];
          i++;
          continue;
        }
        if (c === q) break;
      }
      continue;
    }
    if (ch === " ") {
      while (i < n && line[i] === " ") i++;
      out += " ";
      continue;
    }
    out += ch;
    i++;
  }
  return out
    .replace(/\s+([,;\])])/g, "$1")
    .replace(/([(\[])\s+/g, "$1")
    .replace(/\bnew\s+([A-Za-z_$][\w$]*)\s+\(/g, "new $1(")
    .replace(/\.([A-Za-z_$][\w$]*)\s+\(/g, ".$1(");
}

function convertTsToJs(src) {
  if (/\b(interface|enum|namespace|declare|implements|abstract)\b/.test(src)) {
    return null;
  }
  if (typeof moduleApi.stripTypeScriptTypes !== "function") {
    return null;
  }
  let stripped;
  try {
    stripped = moduleApi.stripTypeScriptTypes(src, { mode: "strip" });
  } catch {
    return null;
  }
  // Remove leftover TypeScript `export ` prefix and tidy blank spacing left by erased annotations
  const lines = stripped.replace(/\r\n?/g, "\n").split("\n").map((rawLine) => {
    const line = rawLine.replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/, "");
    const m = line.match(/^(\s*)(.*)$/);
    const indent = m[1];
    const body = collapseInnerSpacesOutsideStrings(m[2]).trimEnd();
    return body ? indent + body : "";
  });
  return lines.join("\n");
}

function normalizeWhitespaceAndIndent(raw) {
  let text = raw.replace(/\r\n?/g, "\n").replace(/\t/g, "  ");
  let lines = text.split("\n").map((ln) => ln.replace(/[ \t]+$/, ""));

  // Trim leading and trailing blank lines
  while (lines.length && lines[0] === "") lines.shift();
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  if (!lines.length) return "";

  // Collapse consecutive blank lines to a single blank line
  const collapsed = [];
  for (const ln of lines) {
    if (ln === "" && collapsed[collapsed.length - 1] === "") continue;
    collapsed.push(ln);
  }
  lines = collapsed;

  // Dedent any shared non-zero leading indent
  const nonEmpty = lines.filter((ln) => ln.length > 0);
  const commonIndent = nonEmpty.reduce((min, ln) => {
    const spaces = ln.match(/^ */)[0].length;
    return Math.min(min, spaces);
  }, Infinity);
  if (commonIndent > 0 && Number.isFinite(commonIndent)) {
    lines = lines.map((ln) => (ln.length ? ln.slice(commonIndent) : ""));
  }

  // Convert 4-space indentation to 2-space indentation when file uses 4-space blocks
  const positiveIndents = lines
    .filter((ln) => ln.length > 0)
    .map((ln) => ln.match(/^ */)[0].length)
    .filter((n) => n > 0);
  if (positiveIndents.length) {
    const minPos = Math.min(...positiveIndents);
    const mult4Count = positiveIndents.filter((n) => n % 4 === 0).length;
    if (minPos >= 4 || (minPos === 2 && mult4Count === positiveIndents.length)) {
      lines = lines.map((ln) => {
        if (!ln.length) return "";
        const spaces = ln.match(/^ */)[0].length;
        const scaled = spaces % 2 === 0 ? spaces / 2 : Math.floor(spaces / 2);
        return " ".repeat(scaled) + ln.slice(spaces);
      });
    }
  }

  return lines.join("\n");
}

function cleanAndFilterSnippet(rawCode, langKey, ext) {
  let code;
  if (langKey === "python") {
    code = stripPythonCommentsAndDocstrings(rawCode);
  } else if (langKey === "javascript") {
    const noComments = stripCComments(rawCode, { allowBackticks: true, allowRegex: true });
    if (ext === ".ts") {
      code = convertTsToJs(noComments);
      if (code === null) return null;
    } else {
      code = noComments;
    }
  } else if (langKey === "cpp") {
    code = stripCComments(rawCode, { allowCppRaw: true });
  } else {
    code = stripCComments(rawCode);
  }

  code = normalizeWhitespaceAndIndent(code);
  if (!code) return null;

  const lines = code.split("\n");
  if (lines.length < 6 || lines.length > 35) return null;

  for (const ln of lines) {
    if (ln.length > 100) return null;
    if (ln.length > 0 && !isAsciiPrintable(ln)) return null;
  }

  if (langKey === "javascript") {
    try {
      new vm.Script(code);
    } catch {
      return null;
    }
  }

  return code;
}

function findSolutionFiles(problemDir, exts) {
  const entries = fs.readdirSync(problemDir);
  const matches = [];
  for (const ext of exts) {
    const primary = "Solution" + ext;
    if (entries.includes(primary)) {
      matches.push({ filePath: path.join(problemDir, primary), ext, priority: ext === ".js" ? 0 : 1 });
      continue;
    }
    const alt = entries
      .filter((name) => name.startsWith("Solution") && name.endsWith(ext))
      .sort()[0];
    if (alt) {
      matches.push({ filePath: path.join(problemDir, alt), ext, priority: ext === ".js" ? 0 : 1 });
    }
  }
  return matches;
}

function selectLanguageBuckets(candidatesByDiff) {
  const chosen = { Easy: [], Medium: [], Hard: [] };
  const overflow = { Easy: [], Medium: [], Hard: [] };

  for (const diff of DIFFS) {
    const sorted = candidatesByDiff[diff]
      .slice()
      .sort((a, b) => (a.priority - b.priority) || (a.id - b.id));
    const quota = TARGET_QUOTA[diff];
    chosen[diff] = sorted.slice(0, quota);
    overflow[diff] = sorted.slice(quota);
  }

  let total = chosen.Easy.length + chosen.Medium.length + chosen.Hard.length;
  let remaining = 1000 - total;

  // Backfill deficit round-robin from remaining valid difficulties in this language
  while (remaining > 0) {
    let added = false;
    for (const diff of DIFFS) {
      if (remaining <= 0) break;
      if (overflow[diff].length > 0) {
        chosen[diff].push(overflow[diff].shift());
        remaining--;
        added = true;
      }
    }
    if (!added) break;
  }

  for (const diff of DIFFS) {
    chosen[diff] = chosen[diff]
      .map(({ id, title, code }) => ({ id, title, code }))
      .sort((a, b) => a.id - b.id);
  }
  return chosen;
}

function main() {
  ensureRepo();
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const buckets = {};
  for (const lang of LANGUAGE_TARGETS) {
    buckets[lang.key] = { Easy: [], Medium: [], Hard: [] };
  }

  const rangeDirs = fs.readdirSync(SOLUTION_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const rangeName of rangeDirs) {
    const rangePath = path.join(SOLUTION_DIR, rangeName);
    const problemDirs = fs.readdirSync(rangePath, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    for (const probName of problemDirs) {
      const probPath = path.join(rangePath, probName);
      const meta = readProblemMeta(probPath, probName);
      if (!meta) continue;

      for (const lang of LANGUAGE_TARGETS) {
        const candidates = findSolutionFiles(probPath, lang.exts);
        for (const cand of candidates) {
          const raw = fs.readFileSync(cand.filePath, "utf8");
          const code = cleanAndFilterSnippet(raw, lang.key, cand.ext);
          if (code) {
            buckets[lang.key][meta.difficulty].push({
              id: meta.id,
              title: meta.title,
              code,
              priority: cand.priority,
            });
            break;
          }
        }
      }
    }
  }

  const summaryRows = [];
  for (const lang of LANGUAGE_TARGETS) {
    const selected = selectLanguageBuckets(buckets[lang.key]);
    let langTotal = 0;
    for (const diff of DIFFS) {
      const items = selected[diff];
      langTotal += items.length;
      const filename = `${lang.key}-${diff.toLowerCase()}.json`;
      const outPath = path.join(DATA_DIR, filename);
      const json = JSON.stringify(items);
      fs.writeFileSync(outPath, json, "utf8");
      const sizeKb = (Buffer.byteLength(json, "utf8") / 1024).toFixed(1);
      summaryRows.push({
        file: path.relative(ROOT, outPath).replace(/\\/g, "/"),
        language: lang.label,
        difficulty: diff,
        count: items.length,
        sizeKb,
      });
    }
    summaryRows.push({
      file: `TOTAL (${lang.label})`,
      language: lang.label,
      difficulty: "All",
      count: langTotal,
      sizeKb: "-",
    });
  }

  console.log("\nDataset Build Summary:");
  console.table(summaryRows);
}

main();
