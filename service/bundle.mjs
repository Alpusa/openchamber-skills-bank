// service/main.js
import fs3 from "node:fs";
import http from "node:http";
import path3 from "node:path";
import { fileURLToPath } from "node:url";

// scripts/backfill-core.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
function expandHome(value) {
  const raw = String(value || "").trim();
  if (raw === "~") return os.homedir();
  if (raw.startsWith("~/") || raw.startsWith("~\\")) return path.join(os.homedir(), raw.slice(2));
  return raw;
}
function defaultDbPath() {
  if (process.env.OPENCODE_DB_PATH) return expandHome(process.env.OPENCODE_DB_PATH);
  return path.join(os.homedir(), ".local", "share", "opencode", "opencode.db");
}
function message(lang, es, en) {
  return lang === "en" ? en : es;
}
function bankSkillIds(bankDir, lang = "es") {
  const skillsDir = path.join(bankDir, "skills");
  if (!fs.existsSync(skillsDir)) {
    throw new Error(message(lang, `No existe la carpeta de skills del banco: ${skillsDir}`, `Bank skills folder does not exist: ${skillsDir}`));
  }
  return new Set(
    fs.readdirSync(skillsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  );
}
function parseToolData(raw) {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const toolName = data.tool || data.name;
    if (toolName !== "skill") return null;
    const input = data.state?.input || data.input || {};
    const skillId = input.id || input.name || input.skillId;
    if (typeof skillId !== "string" || !skillId) return null;
    const callId = data.callID || data.id || "";
    return { skillId, callId };
  } catch {
    return null;
  }
}
async function runBackfill(options = {}) {
  const bankDir = expandHome(options.bankDir || path.join(os.homedir(), "Documents", "opencode-skills"));
  const dbPath = expandHome(options.dbPath || defaultDbPath());
  const outPath = expandHome(
    options.outPath || path.join(os.homedir(), ".opencode-skills-bank", "usage", "events-backfill.jsonl")
  );
  const lang = options.lang === "en" ? "en" : "es";
  if (!fs.existsSync(dbPath)) {
    throw new Error(message(lang, `No se encontr\xF3 la base de OpenCode: ${dbPath}`, `OpenCode database not found: ${dbPath}`));
  }
  const allowed = options.allSkills ? null : bankSkillIds(bankDir, lang);
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const events = /* @__PURE__ */ new Map();
  let scanned = 0;
  let skippedUnknown = 0;
  function addEvent(row, parsed, source) {
    if (!parsed) return;
    scanned += 1;
    if (allowed && !allowed.has(parsed.skillId)) {
      skippedUnknown += 1;
      return;
    }
    const ts = Number(row.time_created) || Date.parse(row.time_created) || Date.now();
    const callId = parsed.callId || row.call_id || row.id || "";
    const key = `${callId}|${parsed.skillId}|${row.session_id || ""}`;
    if (events.has(key)) return;
    events.set(key, {
      ts: new Date(ts).toISOString(),
      event: "skill_loaded",
      project: row.directory || "",
      directory: row.directory || "",
      sessionId: row.session_id || "",
      callId,
      skillId: parsed.skillId,
      trigger: "auto",
      backfilled: true,
      source
    });
  }
  try {
    const v1 = db.prepare(
      `SELECT p.id, p.message_id, p.session_id, p.time_created, p.data,
              COALESCE(sv.directory, s.directory, '') AS directory
       FROM part p
       LEFT JOIN session s ON s.id = p.session_id
       LEFT JOIN session_v2 sv ON sv.id = p.session_id
       WHERE p.data LIKE '%"tool":"skill"%'`
    );
    for (const row of v1.iterate()) addEvent(row, parseToolData(row.data), "backfill-v1");
    const v2 = db.prepare(
      `SELECT sp.call_id, sp.message_id, sp.session_id, sp.time_created, sp.data,
              COALESCE(sv.directory, s.directory, '') AS directory
       FROM session_part sp
       LEFT JOIN session_v2 sv ON sv.id = sp.session_id
       LEFT JOIN session s ON s.id = sp.session_id
       WHERE sp.type = 'tool' AND sp.data LIKE '%"name":"skill"%'`
    );
    for (const row of v2.iterate()) addEvent(row, parseToolData(row.data), "backfill-v2");
  } finally {
    db.close();
  }
  const sorted = [...events.values()].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const bySkill = /* @__PURE__ */ new Map();
  const byProject = /* @__PURE__ */ new Map();
  for (const event of sorted) {
    bySkill.set(event.skillId, (bySkill.get(event.skillId) || 0) + 1);
    byProject.set(event.project || "(sin proyecto)", (byProject.get(event.project || "(sin proyecto)") || 0) + 1);
  }
  const topSkills = [...bySkill.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12).map(([id, count]) => ({ id, count }));
  const projects = [...byProject.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([project, count]) => ({ project, count }));
  const summary = {
    dbPath,
    bankDir,
    allowedSkills: allowed ? allowed.size : null,
    scanned,
    skipped: skippedUnknown,
    imported: sorted.length,
    range: sorted.length ? { from: sorted[0].ts, to: sorted[sorted.length - 1].ts } : null,
    topSkills,
    projects,
    outPath,
    written: false,
    dryRun: Boolean(options.dryRun)
  };
  if (!options.dryRun) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const content = sorted.map((event) => JSON.stringify(event)).join("\n") + (sorted.length ? "\n" : "");
    fs.writeFileSync(outPath, content, "utf8");
    summary.written = true;
  }
  return summary;
}

// service/skill-io.mjs
import fs2 from "node:fs";
import path2 from "node:path";
import crypto from "node:crypto";

// node_modules/jsonc-parser/lib/esm/impl/scanner.js
function createScanner(text, ignoreTrivia = false) {
  const len = text.length;
  let pos = 0, value = "", tokenOffset = 0, token = 16, lineNumber = 0, lineStartOffset = 0, tokenLineStartOffset = 0, prevTokenLineStartOffset = 0, scanError = 0;
  function scanHexDigits(count, exact) {
    let digits = 0;
    let value2 = 0;
    while (digits < count || !exact) {
      let ch = text.charCodeAt(pos);
      if (ch >= 48 && ch <= 57) {
        value2 = value2 * 16 + ch - 48;
      } else if (ch >= 65 && ch <= 70) {
        value2 = value2 * 16 + ch - 65 + 10;
      } else if (ch >= 97 && ch <= 102) {
        value2 = value2 * 16 + ch - 97 + 10;
      } else {
        break;
      }
      pos++;
      digits++;
    }
    if (digits < count) {
      value2 = -1;
    }
    return value2;
  }
  function setPosition(newPosition) {
    pos = newPosition;
    value = "";
    tokenOffset = 0;
    token = 16;
    scanError = 0;
  }
  function scanNumber() {
    let start = pos;
    if (text.charCodeAt(pos) === 48) {
      pos++;
    } else {
      pos++;
      while (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
      }
    }
    if (pos < text.length && text.charCodeAt(pos) === 46) {
      pos++;
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
      } else {
        scanError = 3;
        return text.substring(start, pos);
      }
    }
    let end = pos;
    if (pos < text.length && (text.charCodeAt(pos) === 69 || text.charCodeAt(pos) === 101)) {
      pos++;
      if (pos < text.length && text.charCodeAt(pos) === 43 || text.charCodeAt(pos) === 45) {
        pos++;
      }
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
        end = pos;
      } else {
        scanError = 3;
      }
    }
    return text.substring(start, end);
  }
  function scanString() {
    let result = "", start = pos;
    while (true) {
      if (pos >= len) {
        result += text.substring(start, pos);
        scanError = 2;
        break;
      }
      const ch = text.charCodeAt(pos);
      if (ch === 34) {
        result += text.substring(start, pos);
        pos++;
        break;
      }
      if (ch === 92) {
        result += text.substring(start, pos);
        pos++;
        if (pos >= len) {
          scanError = 2;
          break;
        }
        const ch2 = text.charCodeAt(pos++);
        switch (ch2) {
          case 34:
            result += '"';
            break;
          case 92:
            result += "\\";
            break;
          case 47:
            result += "/";
            break;
          case 98:
            result += "\b";
            break;
          case 102:
            result += "\f";
            break;
          case 110:
            result += "\n";
            break;
          case 114:
            result += "\r";
            break;
          case 116:
            result += "	";
            break;
          case 117:
            const ch3 = scanHexDigits(4, true);
            if (ch3 >= 0) {
              result += String.fromCharCode(ch3);
            } else {
              scanError = 4;
            }
            break;
          default:
            scanError = 5;
        }
        start = pos;
        continue;
      }
      if (ch >= 0 && ch <= 31) {
        if (isLineBreak(ch)) {
          result += text.substring(start, pos);
          scanError = 2;
          break;
        } else {
          scanError = 6;
        }
      }
      pos++;
    }
    return result;
  }
  function scanNext() {
    value = "";
    scanError = 0;
    tokenOffset = pos;
    lineStartOffset = lineNumber;
    prevTokenLineStartOffset = tokenLineStartOffset;
    if (pos >= len) {
      tokenOffset = len;
      return token = 17;
    }
    let code = text.charCodeAt(pos);
    if (isWhiteSpace(code)) {
      do {
        pos++;
        value += String.fromCharCode(code);
        code = text.charCodeAt(pos);
      } while (isWhiteSpace(code));
      return token = 15;
    }
    if (isLineBreak(code)) {
      pos++;
      value += String.fromCharCode(code);
      if (code === 13 && text.charCodeAt(pos) === 10) {
        pos++;
        value += "\n";
      }
      lineNumber++;
      tokenLineStartOffset = pos;
      return token = 14;
    }
    switch (code) {
      // tokens: []{}:,
      case 123:
        pos++;
        return token = 1;
      case 125:
        pos++;
        return token = 2;
      case 91:
        pos++;
        return token = 3;
      case 93:
        pos++;
        return token = 4;
      case 58:
        pos++;
        return token = 6;
      case 44:
        pos++;
        return token = 5;
      // strings
      case 34:
        pos++;
        value = scanString();
        return token = 10;
      // comments
      case 47:
        const start = pos - 1;
        if (text.charCodeAt(pos + 1) === 47) {
          pos += 2;
          while (pos < len) {
            if (isLineBreak(text.charCodeAt(pos))) {
              break;
            }
            pos++;
          }
          value = text.substring(start, pos);
          return token = 12;
        }
        if (text.charCodeAt(pos + 1) === 42) {
          pos += 2;
          const safeLength = len - 1;
          let commentClosed = false;
          while (pos < safeLength) {
            const ch = text.charCodeAt(pos);
            if (ch === 42 && text.charCodeAt(pos + 1) === 47) {
              pos += 2;
              commentClosed = true;
              break;
            }
            pos++;
            if (isLineBreak(ch)) {
              if (ch === 13 && text.charCodeAt(pos) === 10) {
                pos++;
              }
              lineNumber++;
              tokenLineStartOffset = pos;
            }
          }
          if (!commentClosed) {
            pos++;
            scanError = 1;
          }
          value = text.substring(start, pos);
          return token = 13;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
      // numbers
      case 45:
        value += String.fromCharCode(code);
        pos++;
        if (pos === len || !isDigit(text.charCodeAt(pos))) {
          return token = 16;
        }
      // found a minus, followed by a number so
      // we fall through to proceed with scanning
      // numbers
      case 48:
      case 49:
      case 50:
      case 51:
      case 52:
      case 53:
      case 54:
      case 55:
      case 56:
      case 57:
        value += scanNumber();
        return token = 11;
      // literals and unknown symbols
      default:
        while (pos < len && isUnknownContentCharacter(code)) {
          pos++;
          code = text.charCodeAt(pos);
        }
        if (tokenOffset !== pos) {
          value = text.substring(tokenOffset, pos);
          switch (value) {
            case "true":
              return token = 8;
            case "false":
              return token = 9;
            case "null":
              return token = 7;
          }
          return token = 16;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
    }
  }
  function isUnknownContentCharacter(code) {
    if (isWhiteSpace(code) || isLineBreak(code)) {
      return false;
    }
    switch (code) {
      case 125:
      case 93:
      case 123:
      case 91:
      case 34:
      case 58:
      case 44:
      case 47:
        return false;
    }
    return true;
  }
  function scanNextNonTrivia() {
    let result;
    do {
      result = scanNext();
    } while (result >= 12 && result <= 15);
    return result;
  }
  return {
    setPosition,
    getPosition: () => pos,
    scan: ignoreTrivia ? scanNextNonTrivia : scanNext,
    getToken: () => token,
    getTokenValue: () => value,
    getTokenOffset: () => tokenOffset,
    getTokenLength: () => pos - tokenOffset,
    getTokenStartLine: () => lineStartOffset,
    getTokenStartCharacter: () => tokenOffset - prevTokenLineStartOffset,
    getTokenError: () => scanError
  };
}
function isWhiteSpace(ch) {
  return ch === 32 || ch === 9;
}
function isLineBreak(ch) {
  return ch === 10 || ch === 13;
}
function isDigit(ch) {
  return ch >= 48 && ch <= 57;
}
var CharacterCodes;
(function(CharacterCodes2) {
  CharacterCodes2[CharacterCodes2["lineFeed"] = 10] = "lineFeed";
  CharacterCodes2[CharacterCodes2["carriageReturn"] = 13] = "carriageReturn";
  CharacterCodes2[CharacterCodes2["space"] = 32] = "space";
  CharacterCodes2[CharacterCodes2["_0"] = 48] = "_0";
  CharacterCodes2[CharacterCodes2["_1"] = 49] = "_1";
  CharacterCodes2[CharacterCodes2["_2"] = 50] = "_2";
  CharacterCodes2[CharacterCodes2["_3"] = 51] = "_3";
  CharacterCodes2[CharacterCodes2["_4"] = 52] = "_4";
  CharacterCodes2[CharacterCodes2["_5"] = 53] = "_5";
  CharacterCodes2[CharacterCodes2["_6"] = 54] = "_6";
  CharacterCodes2[CharacterCodes2["_7"] = 55] = "_7";
  CharacterCodes2[CharacterCodes2["_8"] = 56] = "_8";
  CharacterCodes2[CharacterCodes2["_9"] = 57] = "_9";
  CharacterCodes2[CharacterCodes2["a"] = 97] = "a";
  CharacterCodes2[CharacterCodes2["b"] = 98] = "b";
  CharacterCodes2[CharacterCodes2["c"] = 99] = "c";
  CharacterCodes2[CharacterCodes2["d"] = 100] = "d";
  CharacterCodes2[CharacterCodes2["e"] = 101] = "e";
  CharacterCodes2[CharacterCodes2["f"] = 102] = "f";
  CharacterCodes2[CharacterCodes2["g"] = 103] = "g";
  CharacterCodes2[CharacterCodes2["h"] = 104] = "h";
  CharacterCodes2[CharacterCodes2["i"] = 105] = "i";
  CharacterCodes2[CharacterCodes2["j"] = 106] = "j";
  CharacterCodes2[CharacterCodes2["k"] = 107] = "k";
  CharacterCodes2[CharacterCodes2["l"] = 108] = "l";
  CharacterCodes2[CharacterCodes2["m"] = 109] = "m";
  CharacterCodes2[CharacterCodes2["n"] = 110] = "n";
  CharacterCodes2[CharacterCodes2["o"] = 111] = "o";
  CharacterCodes2[CharacterCodes2["p"] = 112] = "p";
  CharacterCodes2[CharacterCodes2["q"] = 113] = "q";
  CharacterCodes2[CharacterCodes2["r"] = 114] = "r";
  CharacterCodes2[CharacterCodes2["s"] = 115] = "s";
  CharacterCodes2[CharacterCodes2["t"] = 116] = "t";
  CharacterCodes2[CharacterCodes2["u"] = 117] = "u";
  CharacterCodes2[CharacterCodes2["v"] = 118] = "v";
  CharacterCodes2[CharacterCodes2["w"] = 119] = "w";
  CharacterCodes2[CharacterCodes2["x"] = 120] = "x";
  CharacterCodes2[CharacterCodes2["y"] = 121] = "y";
  CharacterCodes2[CharacterCodes2["z"] = 122] = "z";
  CharacterCodes2[CharacterCodes2["A"] = 65] = "A";
  CharacterCodes2[CharacterCodes2["B"] = 66] = "B";
  CharacterCodes2[CharacterCodes2["C"] = 67] = "C";
  CharacterCodes2[CharacterCodes2["D"] = 68] = "D";
  CharacterCodes2[CharacterCodes2["E"] = 69] = "E";
  CharacterCodes2[CharacterCodes2["F"] = 70] = "F";
  CharacterCodes2[CharacterCodes2["G"] = 71] = "G";
  CharacterCodes2[CharacterCodes2["H"] = 72] = "H";
  CharacterCodes2[CharacterCodes2["I"] = 73] = "I";
  CharacterCodes2[CharacterCodes2["J"] = 74] = "J";
  CharacterCodes2[CharacterCodes2["K"] = 75] = "K";
  CharacterCodes2[CharacterCodes2["L"] = 76] = "L";
  CharacterCodes2[CharacterCodes2["M"] = 77] = "M";
  CharacterCodes2[CharacterCodes2["N"] = 78] = "N";
  CharacterCodes2[CharacterCodes2["O"] = 79] = "O";
  CharacterCodes2[CharacterCodes2["P"] = 80] = "P";
  CharacterCodes2[CharacterCodes2["Q"] = 81] = "Q";
  CharacterCodes2[CharacterCodes2["R"] = 82] = "R";
  CharacterCodes2[CharacterCodes2["S"] = 83] = "S";
  CharacterCodes2[CharacterCodes2["T"] = 84] = "T";
  CharacterCodes2[CharacterCodes2["U"] = 85] = "U";
  CharacterCodes2[CharacterCodes2["V"] = 86] = "V";
  CharacterCodes2[CharacterCodes2["W"] = 87] = "W";
  CharacterCodes2[CharacterCodes2["X"] = 88] = "X";
  CharacterCodes2[CharacterCodes2["Y"] = 89] = "Y";
  CharacterCodes2[CharacterCodes2["Z"] = 90] = "Z";
  CharacterCodes2[CharacterCodes2["asterisk"] = 42] = "asterisk";
  CharacterCodes2[CharacterCodes2["backslash"] = 92] = "backslash";
  CharacterCodes2[CharacterCodes2["closeBrace"] = 125] = "closeBrace";
  CharacterCodes2[CharacterCodes2["closeBracket"] = 93] = "closeBracket";
  CharacterCodes2[CharacterCodes2["colon"] = 58] = "colon";
  CharacterCodes2[CharacterCodes2["comma"] = 44] = "comma";
  CharacterCodes2[CharacterCodes2["dot"] = 46] = "dot";
  CharacterCodes2[CharacterCodes2["doubleQuote"] = 34] = "doubleQuote";
  CharacterCodes2[CharacterCodes2["minus"] = 45] = "minus";
  CharacterCodes2[CharacterCodes2["openBrace"] = 123] = "openBrace";
  CharacterCodes2[CharacterCodes2["openBracket"] = 91] = "openBracket";
  CharacterCodes2[CharacterCodes2["plus"] = 43] = "plus";
  CharacterCodes2[CharacterCodes2["slash"] = 47] = "slash";
  CharacterCodes2[CharacterCodes2["formFeed"] = 12] = "formFeed";
  CharacterCodes2[CharacterCodes2["tab"] = 9] = "tab";
})(CharacterCodes || (CharacterCodes = {}));

// node_modules/jsonc-parser/lib/esm/impl/string-intern.js
var cachedSpaces = new Array(20).fill(0).map((_, index) => {
  return " ".repeat(index);
});
var maxCachedValues = 200;
var cachedBreakLinesWithSpaces = {
  " ": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\n" + " ".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + " ".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r\n" + " ".repeat(index);
    })
  },
  "	": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\n" + "	".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + "	".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r\n" + "	".repeat(index);
    })
  }
};

// node_modules/jsonc-parser/lib/esm/impl/parser.js
var ParseOptions;
(function(ParseOptions2) {
  ParseOptions2.DEFAULT = {
    allowTrailingComma: false
  };
})(ParseOptions || (ParseOptions = {}));
function parse(text, errors = [], options = ParseOptions.DEFAULT) {
  let currentProperty = null;
  let currentParent = [];
  const previousParents = [];
  function onValue(value) {
    if (Array.isArray(currentParent)) {
      currentParent.push(value);
    } else if (currentProperty !== null) {
      currentParent[currentProperty] = value;
    }
  }
  const visitor = {
    onObjectBegin: () => {
      const object = {};
      onValue(object);
      previousParents.push(currentParent);
      currentParent = object;
      currentProperty = null;
    },
    onObjectProperty: (name) => {
      currentProperty = name;
    },
    onObjectEnd: () => {
      currentParent = previousParents.pop();
    },
    onArrayBegin: () => {
      const array = [];
      onValue(array);
      previousParents.push(currentParent);
      currentParent = array;
      currentProperty = null;
    },
    onArrayEnd: () => {
      currentParent = previousParents.pop();
    },
    onLiteralValue: onValue,
    onError: (error, offset, length) => {
      errors.push({ error, offset, length });
    }
  };
  visit(text, visitor, options);
  return currentParent[0];
}
function visit(text, visitor, options = ParseOptions.DEFAULT) {
  const _scanner = createScanner(text, false);
  const _jsonPath = [];
  let suppressedCallbacks = 0;
  function toNoArgVisit(visitFunction) {
    return visitFunction ? () => suppressedCallbacks === 0 && visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisit(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisitWithPath(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice()) : () => true;
  }
  function toBeginVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks++;
      } else {
        let cbReturn = visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice());
        if (cbReturn === false) {
          suppressedCallbacks = 1;
        }
      }
    } : () => true;
  }
  function toEndVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks--;
      }
      if (suppressedCallbacks === 0) {
        visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter());
      }
    } : () => true;
  }
  const onObjectBegin = toBeginVisit(visitor.onObjectBegin), onObjectProperty = toOneArgVisitWithPath(visitor.onObjectProperty), onObjectEnd = toEndVisit(visitor.onObjectEnd), onArrayBegin = toBeginVisit(visitor.onArrayBegin), onArrayEnd = toEndVisit(visitor.onArrayEnd), onLiteralValue = toOneArgVisitWithPath(visitor.onLiteralValue), onSeparator = toOneArgVisit(visitor.onSeparator), onComment = toNoArgVisit(visitor.onComment), onError = toOneArgVisit(visitor.onError);
  const disallowComments = options && options.disallowComments;
  const allowTrailingComma = options && options.allowTrailingComma;
  function scanNext() {
    while (true) {
      const token = _scanner.scan();
      switch (_scanner.getTokenError()) {
        case 4:
          handleError(
            14
            /* ParseErrorCode.InvalidUnicode */
          );
          break;
        case 5:
          handleError(
            15
            /* ParseErrorCode.InvalidEscapeCharacter */
          );
          break;
        case 3:
          handleError(
            13
            /* ParseErrorCode.UnexpectedEndOfNumber */
          );
          break;
        case 1:
          if (!disallowComments) {
            handleError(
              11
              /* ParseErrorCode.UnexpectedEndOfComment */
            );
          }
          break;
        case 2:
          handleError(
            12
            /* ParseErrorCode.UnexpectedEndOfString */
          );
          break;
        case 6:
          handleError(
            16
            /* ParseErrorCode.InvalidCharacter */
          );
          break;
      }
      switch (token) {
        case 12:
        case 13:
          if (disallowComments) {
            handleError(
              10
              /* ParseErrorCode.InvalidCommentToken */
            );
          } else {
            onComment();
          }
          break;
        case 16:
          handleError(
            1
            /* ParseErrorCode.InvalidSymbol */
          );
          break;
        case 15:
        case 14:
          break;
        default:
          return token;
      }
    }
  }
  function handleError(error, skipUntilAfter = [], skipUntil = []) {
    onError(error);
    if (skipUntilAfter.length + skipUntil.length > 0) {
      let token = _scanner.getToken();
      while (token !== 17) {
        if (skipUntilAfter.indexOf(token) !== -1) {
          scanNext();
          break;
        } else if (skipUntil.indexOf(token) !== -1) {
          break;
        }
        token = scanNext();
      }
    }
  }
  function parseString(isValue) {
    const value = _scanner.getTokenValue();
    if (isValue) {
      onLiteralValue(value);
    } else {
      onObjectProperty(value);
      _jsonPath.push(value);
    }
    scanNext();
    return true;
  }
  function parseLiteral() {
    switch (_scanner.getToken()) {
      case 11:
        const tokenValue = _scanner.getTokenValue();
        let value = Number(tokenValue);
        if (isNaN(value)) {
          handleError(
            2
            /* ParseErrorCode.InvalidNumberFormat */
          );
          value = 0;
        }
        onLiteralValue(value);
        break;
      case 7:
        onLiteralValue(null);
        break;
      case 8:
        onLiteralValue(true);
        break;
      case 9:
        onLiteralValue(false);
        break;
      default:
        return false;
    }
    scanNext();
    return true;
  }
  function parseProperty() {
    if (_scanner.getToken() !== 10) {
      handleError(3, [], [
        2,
        5
        /* SyntaxKind.CommaToken */
      ]);
      return false;
    }
    parseString(false);
    if (_scanner.getToken() === 6) {
      onSeparator(":");
      scanNext();
      if (!parseValue()) {
        handleError(4, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
    } else {
      handleError(5, [], [
        2,
        5
        /* SyntaxKind.CommaToken */
      ]);
    }
    _jsonPath.pop();
    return true;
  }
  function parseObject() {
    onObjectBegin();
    scanNext();
    let needsComma = false;
    while (_scanner.getToken() !== 2 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 2 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (!parseProperty()) {
        handleError(4, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      needsComma = true;
    }
    onObjectEnd();
    if (_scanner.getToken() !== 2) {
      handleError(7, [
        2
        /* SyntaxKind.CloseBraceToken */
      ], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseArray() {
    onArrayBegin();
    scanNext();
    let isFirstElement = true;
    let needsComma = false;
    while (_scanner.getToken() !== 4 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 4 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (isFirstElement) {
        _jsonPath.push(0);
        isFirstElement = false;
      } else {
        _jsonPath[_jsonPath.length - 1]++;
      }
      if (!parseValue()) {
        handleError(4, [], [
          4,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      needsComma = true;
    }
    onArrayEnd();
    if (!isFirstElement) {
      _jsonPath.pop();
    }
    if (_scanner.getToken() !== 4) {
      handleError(8, [
        4
        /* SyntaxKind.CloseBracketToken */
      ], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseValue() {
    switch (_scanner.getToken()) {
      case 3:
        return parseArray();
      case 1:
        return parseObject();
      case 10:
        return parseString(true);
      default:
        return parseLiteral();
    }
  }
  scanNext();
  if (_scanner.getToken() === 17) {
    if (options.allowEmptyContent) {
      return true;
    }
    handleError(4, [], []);
    return false;
  }
  if (!parseValue()) {
    handleError(4, [], []);
    return false;
  }
  if (_scanner.getToken() !== 17) {
    handleError(9, [], []);
  }
  return true;
}

// node_modules/jsonc-parser/lib/esm/main.js
var ScanError;
(function(ScanError2) {
  ScanError2[ScanError2["None"] = 0] = "None";
  ScanError2[ScanError2["UnexpectedEndOfComment"] = 1] = "UnexpectedEndOfComment";
  ScanError2[ScanError2["UnexpectedEndOfString"] = 2] = "UnexpectedEndOfString";
  ScanError2[ScanError2["UnexpectedEndOfNumber"] = 3] = "UnexpectedEndOfNumber";
  ScanError2[ScanError2["InvalidUnicode"] = 4] = "InvalidUnicode";
  ScanError2[ScanError2["InvalidEscapeCharacter"] = 5] = "InvalidEscapeCharacter";
  ScanError2[ScanError2["InvalidCharacter"] = 6] = "InvalidCharacter";
})(ScanError || (ScanError = {}));
var SyntaxKind;
(function(SyntaxKind2) {
  SyntaxKind2[SyntaxKind2["OpenBraceToken"] = 1] = "OpenBraceToken";
  SyntaxKind2[SyntaxKind2["CloseBraceToken"] = 2] = "CloseBraceToken";
  SyntaxKind2[SyntaxKind2["OpenBracketToken"] = 3] = "OpenBracketToken";
  SyntaxKind2[SyntaxKind2["CloseBracketToken"] = 4] = "CloseBracketToken";
  SyntaxKind2[SyntaxKind2["CommaToken"] = 5] = "CommaToken";
  SyntaxKind2[SyntaxKind2["ColonToken"] = 6] = "ColonToken";
  SyntaxKind2[SyntaxKind2["NullKeyword"] = 7] = "NullKeyword";
  SyntaxKind2[SyntaxKind2["TrueKeyword"] = 8] = "TrueKeyword";
  SyntaxKind2[SyntaxKind2["FalseKeyword"] = 9] = "FalseKeyword";
  SyntaxKind2[SyntaxKind2["StringLiteral"] = 10] = "StringLiteral";
  SyntaxKind2[SyntaxKind2["NumericLiteral"] = 11] = "NumericLiteral";
  SyntaxKind2[SyntaxKind2["LineCommentTrivia"] = 12] = "LineCommentTrivia";
  SyntaxKind2[SyntaxKind2["BlockCommentTrivia"] = 13] = "BlockCommentTrivia";
  SyntaxKind2[SyntaxKind2["LineBreakTrivia"] = 14] = "LineBreakTrivia";
  SyntaxKind2[SyntaxKind2["Trivia"] = 15] = "Trivia";
  SyntaxKind2[SyntaxKind2["Unknown"] = 16] = "Unknown";
  SyntaxKind2[SyntaxKind2["EOF"] = 17] = "EOF";
})(SyntaxKind || (SyntaxKind = {}));
var parse2 = parse;
var ParseErrorCode;
(function(ParseErrorCode2) {
  ParseErrorCode2[ParseErrorCode2["InvalidSymbol"] = 1] = "InvalidSymbol";
  ParseErrorCode2[ParseErrorCode2["InvalidNumberFormat"] = 2] = "InvalidNumberFormat";
  ParseErrorCode2[ParseErrorCode2["PropertyNameExpected"] = 3] = "PropertyNameExpected";
  ParseErrorCode2[ParseErrorCode2["ValueExpected"] = 4] = "ValueExpected";
  ParseErrorCode2[ParseErrorCode2["ColonExpected"] = 5] = "ColonExpected";
  ParseErrorCode2[ParseErrorCode2["CommaExpected"] = 6] = "CommaExpected";
  ParseErrorCode2[ParseErrorCode2["CloseBraceExpected"] = 7] = "CloseBraceExpected";
  ParseErrorCode2[ParseErrorCode2["CloseBracketExpected"] = 8] = "CloseBracketExpected";
  ParseErrorCode2[ParseErrorCode2["EndOfFileExpected"] = 9] = "EndOfFileExpected";
  ParseErrorCode2[ParseErrorCode2["InvalidCommentToken"] = 10] = "InvalidCommentToken";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfComment"] = 11] = "UnexpectedEndOfComment";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfString"] = 12] = "UnexpectedEndOfString";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfNumber"] = 13] = "UnexpectedEndOfNumber";
  ParseErrorCode2[ParseErrorCode2["InvalidUnicode"] = 14] = "InvalidUnicode";
  ParseErrorCode2[ParseErrorCode2["InvalidEscapeCharacter"] = 15] = "InvalidEscapeCharacter";
  ParseErrorCode2[ParseErrorCode2["InvalidCharacter"] = 16] = "InvalidCharacter";
})(ParseErrorCode || (ParseErrorCode = {}));

// service/skill-io.mjs
var SKILL_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
var PROJECT_SOURCES = [".claude/skills", ".agents/skills", ".opencode/skills"];
var SKIP_NAMES = /* @__PURE__ */ new Set([".git", "node_modules", ".DS_Store", "Thumbs.db"]);
function expandHome2(value) {
  const raw = String(value || "").trim();
  if (raw === "~") return process.env.USERPROFILE || process.env.HOME || raw;
  if (raw.startsWith("~/") || raw.startsWith("~\\")) {
    return path2.join(process.env.USERPROFILE || process.env.HOME || "~", raw.slice(2));
  }
  return raw;
}
function estimateTokens(text) {
  return Math.max(1, Math.round(String(text || "").length / 4));
}
function parseFrontmatterLite(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { fm: {}, body: raw };
  const fm = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value === ">" || value === ">-" || value === "|" || value === "|-") {
      const parts = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (!/^\s+/.test(lines[j])) break;
        parts.push(lines[j].trim());
        i = j;
      }
      value = parts.join(" ").trim();
    } else if (value.startsWith('"') && value.endsWith('"') || value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    fm[kv[1]] = value;
  }
  return { fm, body: raw.slice(match[0].length) };
}
function skillRecord(raw, id, source, displayPath) {
  const { fm, body } = parseFrontmatterLite(raw);
  const description = typeof fm.description === "string" ? fm.description : "";
  const name = typeof fm.name === "string" ? fm.name : id;
  return {
    id,
    name,
    description,
    descriptionTokens: estimateTokens(`${id}
${description}`),
    bodyTokens: estimateTokens(body),
    source,
    path: displayPath,
    broken: description.length > 1024 || !description,
    missingDescription: !description
  };
}
function scanSourceDirectory(sourceDir, sourceRel, map, unreadable) {
  if (!fs2.existsSync(sourceDir)) return false;
  let entries;
  try {
    entries = fs2.readdirSync(sourceDir, { withFileTypes: true });
  } catch {
    unreadable.push({ source: sourceRel, reason: "sin acceso o ruta no encontrada" });
    return false;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (!entry || entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const fullPath = path2.join(sourceDir, entry.name);
    let isDirectory = entry.isDirectory();
    let isFile = entry.isFile();
    try {
      const stat = fs2.statSync(fullPath);
      isDirectory = stat.isDirectory();
      isFile = stat.isFile();
    } catch {
      continue;
    }
    if (isDirectory) {
      const skillFile = path2.join(fullPath, "SKILL.md");
      try {
        const raw = fs2.readFileSync(skillFile, "utf8");
        map.set(entry.name, skillRecord(raw, entry.name, sourceRel, `${sourceRel}/${entry.name}/SKILL.md`));
      } catch {
      }
    } else if (isFile && entry.name.toLowerCase().endsWith(".md") && entry.name.toLowerCase() !== "skill.md") {
      try {
        const raw = fs2.readFileSync(fullPath, "utf8");
        const id = entry.name.replace(/\.md$/i, "");
        map.set(id, skillRecord(raw, id, sourceRel, `${sourceRel}/${entry.name}`));
      } catch {
      }
    }
  }
  return true;
}
function extractConfiguredSkillSources(root) {
  const candidates = [path2.join(root, ".opencode", "opencode.jsonc"), path2.join(root, ".opencode", "opencode.json")];
  const file = candidates.find((candidate) => fs2.existsSync(candidate));
  if (!file) return [];
  let text;
  try {
    text = fs2.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const errors = [];
  const parsed = parse2(text, errors, { allowTrailingComma: true, disallowComments: false });
  if (errors.length || !parsed || typeof parsed !== "object" || !Array.isArray(parsed.skills)) return [];
  return parsed.skills.filter((value) => typeof value === "string");
}
function scanProjectSkills(directory) {
  const map = /* @__PURE__ */ new Map();
  const unreadable = [];
  const root = path2.resolve(directory);
  if (!fs2.existsSync(root) || !fs2.statSync(root).isDirectory()) {
    throw new Error(`No existe el directorio del proyecto: ${directory}`);
  }
  const scannedDirs = /* @__PURE__ */ new Set();
  for (const sourceRel of PROJECT_SOURCES) {
    const sourceDir = path2.join(root, sourceRel);
    if (scanSourceDirectory(sourceDir, sourceRel, map, unreadable)) {
      scannedDirs.add(path2.resolve(sourceDir));
    }
  }
  for (const raw of extractConfiguredSkillSources(root)) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const normalized = raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
    if (!normalized || /^https?:\/\//i.test(normalized)) continue;
    if (normalized.endsWith("/opencode-skills/skills") || normalized === "opencode-skills/skills") continue;
    let sourceDir;
    if (normalized.startsWith("~/") || normalized.startsWith("~\\")) sourceDir = path2.join(expandHome2("~"), normalized.slice(2));
    else if (path2.isAbsolute(normalized)) sourceDir = path2.resolve(normalized);
    else sourceDir = path2.resolve(root, normalized.replace(/^\.\//, ""));
    const resolved = path2.resolve(sourceDir);
    if (scannedDirs.has(resolved)) continue;
    if (scanSourceDirectory(sourceDir, normalized, map, unreadable)) scannedDirs.add(resolved);
    else unreadable.push({ source: raw, reason: "sin acceso o ruta no encontrada" });
  }
  return {
    skills: [...map.values()].sort((a, b) => a.id.localeCompare(b.id)),
    unreadable
  };
}
function resolveSkillSource(directory, sourcePath) {
  const raw = String(sourcePath || "").trim();
  if (!raw) throw new Error("Indica una ruta de skill v\xE1lida.");
  const expanded = expandHome2(raw);
  let candidate;
  if (path2.isAbsolute(expanded)) candidate = expanded;
  else if (path2.isAbsolute(directory || "")) candidate = path2.resolve(directory, expanded);
  else {
    throw new Error("Sin proyecto abierto indica una ruta absoluta o que empiece por ~/.");
  }
  if (!fs2.existsSync(candidate)) throw new Error(`No existe la ruta: ${candidate}`);
  const lstat = fs2.lstatSync(candidate);
  const isLink = lstat.isSymbolicLink();
  let stat;
  try {
    stat = fs2.statSync(candidate);
  } catch {
    throw new Error(`No se puede leer la ruta: ${candidate}`);
  }
  let sourceDir;
  let flatFile = null;
  if (stat.isDirectory()) {
    sourceDir = candidate;
    if (!fs2.existsSync(path2.join(sourceDir, "SKILL.md"))) {
      throw new Error("La carpeta no contiene un archivo SKILL.md.");
    }
  } else if (stat.isFile() && candidate.toLowerCase().endsWith(".md")) {
    sourceDir = path2.dirname(candidate);
    if (path2.basename(candidate).toLowerCase() === "skill.md") {
      flatFile = null;
    } else {
      flatFile = candidate;
    }
  } else {
    throw new Error("La ruta debe ser una carpeta de skill o un archivo SKILL.md / .md.");
  }
  const id = flatFile ? path2.basename(flatFile, path2.extname(flatFile)) : path2.basename(sourceDir);
  return { candidate, sourceDir, flatFile, isLink, id };
}
function walkFiles(root, flatFile = null, prefix = "", depth = 0, acc = []) {
  if (flatFile) {
    const rel = "SKILL.md";
    acc.push({ rel, full: flatFile, size: fs2.statSync(flatFile).size });
    return acc;
  }
  if (depth > 12) return acc;
  const entries = fs2.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (!entry || SKIP_NAMES.has(entry.name)) continue;
    const full = path2.join(root, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    let stat;
    try {
      stat = fs2.statSync(full);
    } catch {
      continue;
    }
    if (stat.isDirectory()) walkFiles(full, null, rel, depth + 1, acc);
    else if (stat.isFile()) acc.push({ rel, full, size: stat.size });
  }
  return acc;
}
function treeSignature(root, flatFile = null) {
  const files = walkFiles(root, flatFile).sort((a, b) => a.rel.localeCompare(b.rel));
  const hash = crypto.createHash("sha256");
  let totalBytes = 0;
  for (const file of files) {
    const content = fs2.readFileSync(file.full);
    const fileHash = crypto.createHash("sha256").update(content).digest("hex");
    hash.update(file.rel);
    hash.update("\0");
    hash.update(fileHash);
    hash.update("\n");
    totalBytes += file.size;
  }
  return { files, totalBytes, checksum: hash.digest("hex") };
}
function isInside(parent, child) {
  const rel = path2.relative(path2.resolve(parent), path2.resolve(child));
  return rel === "" || !rel.startsWith("..") && !path2.isAbsolute(rel);
}
function normalizePathCase(value) {
  const resolved = path2.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function detectLicense(fm, sourceDir) {
  const declared = typeof fm.license === "string" && fm.license.trim() ? fm.license.trim() : "";
  let licenseFiles = [];
  try {
    licenseFiles = fs2.readdirSync(sourceDir, { withFileTypes: true }).filter((entry) => entry.isFile() && /^(licen[cs]e|copying|notice|third[_-]?party[_-]?notices)(\.|$)/i.test(entry.name)).map((entry) => entry.name).sort();
  } catch {
    licenseFiles = [];
  }
  const license = declared || (licenseFiles.length ? `ver archivo de licencia incluido (${licenseFiles[0]})` : "unverified");
  return { license, licenseFiles };
}
function inspectSkillImport({ directory = null, sourcePath, bankPath, id = null }) {
  const src = resolveSkillSource(directory, sourcePath);
  const requestedId = id && String(id).trim() ? String(id).trim() : src.id;
  if (!SKILL_ID_PATTERN.test(requestedId)) {
    throw new Error(
      `ID inv\xE1lido \xAB${requestedId}\xBB. Usa min\xFAsculas, n\xFAmeros y guiones (^[a-z0-9]+(-[a-z0-9]+)*$).`
    );
  }
  const bankRoot = path2.resolve(expandHome2(bankPath));
  if (!fs2.existsSync(bankRoot) || !fs2.statSync(bankRoot).isDirectory()) {
    throw new Error(`No existe la carpeta del banco: ${bankRoot}`);
  }
  if (isInside(bankRoot, src.sourceDir)) {
    throw new Error("La skill ya est\xE1 dentro del banco; no se puede importar sobre s\xED misma.");
  }
  const skillFile = src.flatFile || path2.join(src.sourceDir, "SKILL.md");
  const raw = fs2.readFileSync(skillFile, "utf8");
  const { fm } = parseFrontmatterLite(raw);
  const description = typeof fm.description === "string" ? fm.description : "";
  const name = typeof fm.name === "string" ? fm.name : requestedId;
  const { license, licenseFiles } = detectLicense(fm, src.sourceDir);
  const { files, totalBytes, checksum } = treeSignature(src.flatFile ? null : src.sourceDir, src.flatFile);
  const targetDir = path2.join(bankRoot, "skills", requestedId);
  let canMove = true;
  let moveReason = "";
  const outsideProject = Boolean(directory && !isInside(directory, src.sourceDir));
  try {
    const rootPath = path2.parse(src.sourceDir).root;
    const realSource = normalizePathCase(fs2.realpathSync(src.sourceDir));
    const lexicalSource = normalizePathCase(src.sourceDir);
    if (src.isLink || realSource !== lexicalSource) {
      canMove = false;
      moveReason = "El origen es o pasa por un enlace/junction; solo se permite copiar.";
    } else if (normalizePathCase(src.sourceDir) === normalizePathCase(rootPath)) {
      canMove = false;
      moveReason = "No se puede mover una ra\xEDz de disco.";
    }
  } catch {
    canMove = false;
    moveReason = "No se pudo verificar la ruta real del origen; usa Solo copiar.";
  }
  return {
    ok: true,
    id: requestedId,
    suggestedId: src.id,
    name,
    description,
    descriptionTokens: estimateTokens(`${requestedId}
${description}`),
    sourceInput: sourcePath,
    sourceDir: src.sourceDir,
    skillFile,
    flatFile: Boolean(src.flatFile),
    isLink: src.isLink,
    outsideProject,
    license,
    licenseFiles,
    filesCount: files.length,
    totalBytes,
    fileSample: files.slice(0, 20).map((file) => file.rel),
    checksum,
    targetPath: targetDir,
    targetExists: fs2.existsSync(targetDir),
    canMove,
    moveReason,
    bankPath: bankRoot
  };
}
function copyIntoStaging(src, stagingDir, flatFile) {
  fs2.mkdirSync(stagingDir, { recursive: true });
  if (flatFile) {
    fs2.copyFileSync(flatFile, path2.join(stagingDir, "SKILL.md"));
    return;
  }
  fs2.cpSync(src.sourceDir, stagingDir, {
    recursive: true,
    force: true,
    dereference: true,
    filter: (source) => {
      const name = path2.basename(source);
      return !SKIP_NAMES.has(name);
    }
  });
}
function importSkillToBank({
  directory = null,
  sourcePath,
  bankPath,
  id = null,
  mode = "copy",
  overwrite = false,
  backup = true
}) {
  if (mode !== "copy" && mode !== "move") throw new Error("Modo de importaci\xF3n inv\xE1lido.");
  const preview = inspectSkillImport({ directory, sourcePath, bankPath, id });
  if (mode === "move" && !preview.canMove) {
    throw new Error(preview.moveReason || "No se puede mover esta skill; usa Solo copiar.");
  }
  const src = resolveSkillSource(directory, sourcePath);
  const skillsDir = path2.join(preview.bankPath, "skills");
  fs2.mkdirSync(skillsDir, { recursive: true });
  const targetDir = preview.targetPath;
  const targetExisted = fs2.existsSync(targetDir);
  if (targetExisted && !overwrite) {
    return {
      ok: false,
      code: "conflict",
      id: preview.id,
      targetPath: targetDir,
      error: `Ya existe una skill \xAB${preview.id}\xBB en el banco.`
    };
  }
  const stagingDir = path2.join(skillsDir, `.import-${preview.id}-${process.pid}-${Date.now()}`);
  let swappedOutPath = null;
  let backupPath = null;
  try {
    copyIntoStaging(src, stagingDir, src.flatFile);
    const copied = treeSignature(stagingDir);
    if (copied.checksum !== preview.checksum) {
      throw new Error("La verificaci\xF3n de integridad de la copia fall\xF3; no se modific\xF3 el banco.");
    }
    if (targetExisted) {
      const backupsDir = path2.join(preview.bankPath, ".backups");
      fs2.mkdirSync(backupsDir, { recursive: true });
      const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
      let candidate = path2.join(backupsDir, `${preview.id}-${stamp}`);
      for (let i = 2; fs2.existsSync(candidate); i++) candidate = path2.join(backupsDir, `${preview.id}-${stamp}-${i}`);
      fs2.renameSync(targetDir, candidate);
      swappedOutPath = candidate;
    }
    try {
      fs2.renameSync(stagingDir, targetDir);
    } catch (renameError) {
      if (swappedOutPath && fs2.existsSync(swappedOutPath)) {
        try {
          if (fs2.existsSync(targetDir)) fs2.rmSync(targetDir, { recursive: true, force: true });
          fs2.renameSync(swappedOutPath, targetDir);
          swappedOutPath = null;
        } catch {
          try {
            fs2.cpSync(swappedOutPath, targetDir, { recursive: true, force: true });
          } catch {
          }
        }
      }
      throw renameError;
    }
    if (swappedOutPath && backup) backupPath = swappedOutPath;
    if (swappedOutPath && !backup) {
      fs2.rmSync(swappedOutPath, { recursive: true, force: true });
      swappedOutPath = null;
    }
  } catch (error) {
    try {
      if (fs2.existsSync(stagingDir)) fs2.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
    }
    throw error;
  }
  const removedSource = false;
  return {
    ok: true,
    id: preview.id,
    name: preview.name,
    description: preview.description,
    mode,
    pendingMove: mode === "move",
    targetPath: targetDir,
    backupPath,
    removedSource,
    filesCount: preview.filesCount,
    totalBytes: preview.totalBytes,
    checksum: preview.checksum,
    license: preview.license,
    licenseFiles: preview.licenseFiles,
    sourceInput: sourcePath,
    sourceDir: preview.sourceDir,
    overwritten: Boolean(backupPath) || overwrite
  };
}
function removeSkillSource({
  directory = null,
  sourcePath,
  bankPath,
  id = null,
  expectedChecksum = null
}) {
  if (!SKILL_ID_PATTERN.test(String(id || ""))) throw new Error("ID de skill inv\xE1lido para finalizar el movimiento.");
  if (typeof expectedChecksum !== "string" || !/^[a-f0-9]{64}$/i.test(expectedChecksum)) {
    throw new Error("Falta el checksum esperado para verificar la copia antes de eliminar el origen.");
  }
  const src = resolveSkillSource(directory, sourcePath);
  const bankRoot = path2.resolve(expandHome2(bankPath || "~/Documents/opencode-skills"));
  if (!fs2.existsSync(bankRoot) || !fs2.statSync(bankRoot).isDirectory()) {
    throw new Error(`No existe la carpeta del banco: ${bankRoot}`);
  }
  if (isInside(bankRoot, src.sourceDir)) {
    throw new Error("El origen est\xE1 dentro del banco; no se elimina.");
  }
  const targetDir = path2.join(bankRoot, "skills", id);
  if (!isInside(path2.join(bankRoot, "skills"), targetDir) || !fs2.existsSync(targetDir)) {
    throw new Error(`No existe la skill \xAB${id}\xBB en el banco; no se elimina el origen.`);
  }
  const targetStat = fs2.lstatSync(targetDir);
  if (targetStat.isSymbolicLink() || !targetStat.isDirectory()) {
    throw new Error(`La skill \xAB${id}\xBB del banco no es una carpeta v\xE1lida; no se elimina el origen.`);
  }
  const copied = treeSignature(targetDir);
  if (copied.checksum !== expectedChecksum.toLowerCase()) {
    throw new Error("La copia del banco no coincide con el checksum esperado; no se elimin\xF3 el origen.");
  }
  let realSource;
  try {
    realSource = normalizePathCase(fs2.realpathSync(src.sourceDir));
  } catch {
    throw new Error("No se pudo verificar la ruta real del origen; no se elimina.");
  }
  if (src.isLink || realSource !== normalizePathCase(src.sourceDir)) {
    throw new Error("El origen es o pasa por un enlace/junction; no se elimina autom\xE1ticamente.");
  }
  const rootPath = path2.parse(src.sourceDir).root;
  if (normalizePathCase(src.sourceDir) === normalizePathCase(rootPath)) {
    throw new Error("No se puede eliminar una ra\xEDz de disco.");
  }
  const current = treeSignature(src.flatFile ? null : src.sourceDir, src.flatFile);
  if (current.checksum !== expectedChecksum.toLowerCase()) {
    throw new Error("El origen cambi\xF3 despu\xE9s de la copia; no se elimin\xF3. Rev\xEDsalo y vuelve a importar si procede.");
  }
  if (src.flatFile) fs2.unlinkSync(src.flatFile);
  else fs2.rmSync(src.sourceDir, { recursive: true, force: true });
  return { ok: true, removedSource: true, checksum: current.checksum };
}
function rollbackImportedSkill({ bankPath, id, backupPath = null }) {
  if (!SKILL_ID_PATTERN.test(String(id || ""))) throw new Error("ID de skill inv\xE1lido para rollback.");
  const bankRoot = path2.resolve(expandHome2(bankPath || "~/Documents/opencode-skills"));
  if (!fs2.existsSync(bankRoot) || !fs2.statSync(bankRoot).isDirectory()) {
    throw new Error(`No existe la carpeta del banco: ${bankRoot}`);
  }
  const targetDir = path2.join(bankRoot, "skills", id);
  let resolvedBackup = null;
  if (backupPath) {
    const backupsRoot = path2.join(bankRoot, ".backups");
    resolvedBackup = path2.resolve(expandHome2(backupPath));
    if (!isInside(backupsRoot, resolvedBackup) || normalizePathCase(backupsRoot) === normalizePathCase(resolvedBackup)) {
      throw new Error("Ruta de backup inv\xE1lida.");
    }
    if (!fs2.existsSync(resolvedBackup) || !fs2.statSync(resolvedBackup).isDirectory()) {
      throw new Error("No existe el backup indicado; no se modific\xF3 el banco.");
    }
  }
  let stagingDir = null;
  if (resolvedBackup) {
    stagingDir = path2.join(bankRoot, "skills", `.rollback-${id}-${process.pid}-${Date.now()}`);
    fs2.mkdirSync(path2.dirname(stagingDir), { recursive: true });
    fs2.cpSync(resolvedBackup, stagingDir, { recursive: true, force: true });
  }
  try {
    if (fs2.existsSync(targetDir)) fs2.rmSync(targetDir, { recursive: true, force: true });
    if (stagingDir) {
      try {
        fs2.renameSync(stagingDir, targetDir);
        stagingDir = null;
      } catch {
        fs2.cpSync(resolvedBackup, targetDir, { recursive: true, force: true });
      }
    }
  } finally {
    try {
      if (stagingDir && fs2.existsSync(stagingDir)) fs2.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
    }
  }
  return { ok: true, restored: Boolean(backupPath), targetPath: targetDir };
}

// service/main.js
var HOST = "127.0.0.1";
var PORT = Number(process.env.OPENCHAMBER_SERVICE_PORT || 0);
var TOKEN = process.env.OPENCHAMBER_SERVICE_TOKEN || "";
var DEFAULT_BANK = "~/Documents/opencode-skills";
var ALLOWED_BANK_ROOTS = ["~/Documents/opencode-skills", "~/opencode-skills"];
var BACKFILL_OUT_PATH = "~/.opencode-skills-bank/usage/events-backfill.jsonl";
function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1e5) {
        reject(new Error("Cuerpo demasiado grande"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
async function readJsonBody(req) {
  const raw = await readBody(req);
  return raw ? JSON.parse(raw) : {};
}
function normalizeForCompare(value) {
  const resolved = path3.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function isExistingDirectory(value) {
  try {
    return fs3.statSync(value).isDirectory();
  } catch {
    return false;
  }
}
function createValidators(allowedBankRoots = null) {
  const roots = (Array.isArray(allowedBankRoots) && allowedBankRoots.length ? allowedBankRoots : ALLOWED_BANK_ROOTS).map(
    (root) => path3.resolve(expandHome(root))
  );
  function resolveBankPath(raw) {
    const expanded = expandHome(raw || DEFAULT_BANK);
    if (!expanded) throw new Error("Falta la ruta del banco.");
    const resolved = path3.resolve(expanded);
    const normalized = normalizeForCompare(resolved);
    if (!roots.some((root) => normalizeForCompare(root) === normalized)) {
      throw new Error("Ruta de banco no permitida para el servicio local.");
    }
    if (!isExistingDirectory(resolved)) throw new Error(`No existe la carpeta del banco: ${resolved}`);
    return resolved;
  }
  function resolveOptionalDirectory(raw) {
    if (raw === null || raw === void 0 || raw === "") return null;
    const expanded = expandHome(raw);
    if (!expanded || !path3.isAbsolute(expanded)) throw new Error("El directorio del proyecto debe ser una ruta absoluta.");
    const resolved = path3.resolve(expanded);
    if (!isExistingDirectory(resolved)) throw new Error(`No existe el directorio del proyecto: ${resolved}`);
    return resolved;
  }
  function resolveProjectDirectory(raw) {
    const directory = resolveOptionalDirectory(raw);
    if (!directory) throw new Error("Falta directory");
    return directory;
  }
  return { resolveBankPath, resolveOptionalDirectory, resolveProjectDirectory };
}
function createServiceServer(options = {}) {
  const token = options.token !== void 0 ? options.token : TOKEN;
  const validators = createValidators(options.allowedBankRoots);
  const defaultUsageOut = path3.resolve(expandHome(BACKFILL_OUT_PATH));
  return http.createServer(async (req, res) => {
    try {
      const auth = req.headers.authorization || "";
      if (!token || auth !== `Bearer ${token}`) return json(res, 401, { ok: false, error: "unauthorized" });
      const url = new URL(req.url, "http://127.0.0.1");
      if (req.method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true });
      if (req.method === "POST" && url.pathname === "/project-skills") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inv\xE1lido" });
        }
        try {
          const directory = validators.resolveProjectDirectory(payload.directory);
          const result = scanProjectSkills(directory);
          return json(res, 200, { ok: true, ...result });
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }
      if (req.method === "POST" && url.pathname === "/inspect-skill") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inv\xE1lido" });
        }
        try {
          const preview = inspectSkillImport({
            directory: validators.resolveOptionalDirectory(payload.directory),
            sourcePath: payload.sourcePath,
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id || null
          });
          return json(res, 200, preview);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }
      if (req.method === "POST" && url.pathname === "/import-skill") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inv\xE1lido" });
        }
        try {
          const result = importSkillToBank({
            directory: validators.resolveOptionalDirectory(payload.directory),
            sourcePath: payload.sourcePath,
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id || null,
            mode: payload.mode === "move" ? "move" : "copy",
            overwrite: Boolean(payload.overwrite),
            backup: payload.backup !== false
          });
          return json(res, result.ok ? 200 : 409, result);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }
      if (req.method === "POST" && url.pathname === "/finalize-skill-move") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inv\xE1lido" });
        }
        try {
          const result = removeSkillSource({
            directory: validators.resolveOptionalDirectory(payload.directory),
            sourcePath: payload.sourcePath,
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id || null,
            expectedChecksum: payload.expectedChecksum || null
          });
          return json(res, 200, result);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }
      if (req.method === "POST" && url.pathname === "/rollback-skill-import") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inv\xE1lido" });
        }
        try {
          const result = rollbackImportedSkill({
            bankPath: validators.resolveBankPath(payload.bankPath),
            id: payload.id,
            backupPath: payload.backupPath || null
          });
          return json(res, 200, result);
        } catch (error) {
          return json(res, 400, { ok: false, error: error?.message || String(error) });
        }
      }
      if (req.method === "POST" && url.pathname === "/backfill") {
        let payload;
        try {
          payload = await readJsonBody(req);
        } catch {
          return json(res, 400, { ok: false, error: "JSON inv\xE1lido" });
        }
        try {
          const bankDir = validators.resolveBankPath(payload.bankPath);
          const dbPath = expandHome(payload.dbPath || defaultDbPath());
          if (payload.dbPath && normalizeForCompare(dbPath) !== normalizeForCompare(defaultDbPath())) {
            throw new Error("dbPath no permitido para el servicio local.");
          }
          const outPath = expandHome(payload.outPath || BACKFILL_OUT_PATH);
          if (normalizeForCompare(outPath) !== normalizeForCompare(defaultUsageOut)) {
            throw new Error("outPath no permitido para el servicio local.");
          }
          const summary = await runBackfill({
            bankDir,
            dbPath: defaultDbPath(),
            outPath: defaultUsageOut,
            allSkills: Boolean(payload.allSkills),
            dryRun: Boolean(payload.dryRun)
          });
          return json(res, 200, { ok: true, ...summary });
        } catch (error) {
          const message2 = error?.message || String(error);
          const notFoundDb = /No se encontró la base de OpenCode|OpenCode database not found/.test(message2);
          return json(res, notFoundDb ? 500 : 400, { ok: false, error: message2 });
        }
      }
      return json(res, 404, { ok: false, error: "not found" });
    } catch (error) {
      return json(res, 500, { ok: false, error: error?.message || String(error) });
    }
  });
}
function isDirectRun() {
  try {
    const entry = process.argv[1] ? path3.resolve(process.argv[1]) : "";
    return Boolean(entry) && normalizeForCompare(entry) === normalizeForCompare(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}
if (isDirectRun()) {
  const server = createServiceServer();
  server.listen(PORT, HOST, () => {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : PORT;
    console.log(`skills-bank service listening on http://${HOST}:${port}`);
  });
  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
export {
  createServiceServer
};
