// SPDX-License-Identifier: Apache-2.0
// Deletes that do not name their files: `find -delete`, `find -exec rm`, `... | xargs rm` and
// PowerShell's `Get-ChildItem | Remove-Item`. Reads which files each one means, so they can be
// counted without running it: on Windows, `find` started from here would be another program.
// Mellu.mate's, not part of the original mod. Nothing here touches the disk.

/** Stands for the `\;` that ends -exec. segmentsOf puts it in, or the line would be cut there. */
export const END = "\u0001";

// A spec is { starts, test, min, max, isExact, isFilesOnly }. test(node, ctx) sets ctx.hit for
// what is deleted and ctx.prune for a folder not to look into. A node is { name, shown, kind,
// isLink, size, mtimeMs }. isExact is false when a condition here is not one this can read;
// that condition then counts as met, so the files found are the most it could delete.

const isRm = (word) => /^(.*\/)?(rm|unlink)$/.test(word ?? "");
const isRecursiveRm = (words) => words.some((w) => w === "--recursive" || /^-[a-zA-Z]*[rR]/.test(w));
const isForcedRm = (words) => words.some((w) => w === "--force" || /^-[a-zA-Z]*f/.test(w));
const runsRm = (words) => /^(.*\/)?(ba|z|da)?sh$/.test(words[0] ?? "") && /\brm\b/.test(words.join(" "));

/** A shell pattern as a test. In -path a star passes a slash too, so one form does for both. */
function glob(pattern, ignoreCase) {
  let out = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    const end = c === "[" ? pattern.indexOf("]", i + 2) : -1;
    if (c === "*") {
      out += "[\\s\\S]*";
    } else if (c === "?") {
      out += "[\\s\\S]";
    } else if (end > 0) {
      out += `[${pattern.slice(i + 1, end).replace(/^!/, "^").replace(/\\/g, "\\\\")}]`;
      i = end;
    } else {
      out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  const re = new RegExp(`^${out}$`, ignoreCase ? "i" : "");
  return (text) => re.test(text);
}

/** `+30`, `-7` or `3`, against a whole number. */
function amount(text) {
  const m = /^([+-]?)(\d+)$/.exec(text ?? "");
  if (m === null) {
    return null;
  }
  const n = Number(m[2]);
  return (value) => (m[1] === "+" ? value > n : m[1] === "-" ? value < n : value === n);
}

const NO_VALUE_OPTIONS = new Set(["-depth", "-d", "-xdev", "-mount", "-noleaf", "-daystart", "-follow", "-ignore_readdir_race"]);
const PRINTS = new Set(["-print", "-print0", "-ls"]);
// Conditions this does not work out, with a value after them.
const UNREAD_WITH_VALUE = /^-(i?regex|size|perm|user|group|uid|gid|newer\w*|anewer|cnewer|atime|ctime|amin|cmin|inum|links|samefile|i?lname|fstype|used|xtype|context)$/;

/**
 * What `find` with these arguments deletes, or null when it deletes nothing. `isPiped`: what
 * it prints is deleted by the next command, so what it prints is what counts.
 */
export function readFind(args, isPiped = false) {
  const words = args.filter((w) => w !== "\\").map((w) => (/^\\[()!]$/.test(w) ? w.slice(1) : w));
  let i = 0;
  while (/^-([LHP]|O\d)$/.test(words[i] ?? "")) {
    i += 1;
  }
  const starts = [];
  while (i < words.length && !/^[-(!]/.test(words[i])) {
    starts.push(words[i]);
    i += 1;
  }
  const spec = { starts: starts.length > 0 ? starts : ["."], test: null, min: 0, max: Infinity, isExact: true, isFilesOnly: true };
  let hasAction = false;
  let label = null;
  const hit = (_node, ctx) => {
    ctx.hit = true;
    return true;
  };
  const unread = (_node, ctx) => {
    spec.isExact = false;
    ctx.isUnread = true;
    return true;
  };
  const value = () => words[++i] ?? "";
  // A value the shell fills in is not known here.
  const named = (make) => {
    const v = value();
    return /[$`]/.test(v) ? (spec.isExact = false, unread) : make(v);
  };

  function primary() {
    const w = words[i];
    if (w === "(") {
      i += 1;
      const inside = either();
      if (words[i] === ")") {
        i += 1;
      }
      return inside;
    }
    if (w === "!" || w === "-not") {
      i += 1;
      const inside = i < words.length ? primary() : unread;
      return (node, ctx) => {
        const mine = { isUnread: false };
        const is = inside(node, mine);
        ctx.hit ||= mine.hit;
        ctx.prune ||= mine.prune;
        ctx.isUnread ||= mine.isUnread;
        return mine.isUnread || !is;
      };
    }
    const test = condition(w);
    i += 1;
    return test;
  }

  function condition(w) {
    if (w === "-depth" || w === "-d") {
      spec.isDepthFirst = true;
    }
    if (NO_VALUE_OPTIONS.has(w) || w === "-true") {
      return () => true;
    }
    if (w === "-false") {
      return () => false;
    }
    if (PRINTS.has(w) || w === "-printf") {
      if (w === "-printf") {
        value();
      }
      hasAction = true;
      return isPiped ? hit : () => true;
    }
    switch (w) {
      case "-maxdepth": case "-mindepth": {
        const n = Number(value());
        if (!Number.isInteger(n)) {
          spec.isExact = false;
        } else if (w === "-maxdepth") {
          spec.max = n;
        } else {
          spec.min = n;
        }
        return () => true;
      }
      case "-name": case "-iname": return named((v) => {
        const is = glob(v, w === "-iname");
        return (node) => is(node.name);
      });
      case "-path": case "-wholename": case "-ipath": case "-iwholename": return named((v) => {
        const is = glob(v, w.startsWith("-i"));
        return (node) => is(node.shown);
      });
      case "-type": return named((v) => {
        const kinds = v.split(",");
        return (node) => kinds.includes(node.isLink ? "l" : node.kind === "dir" ? "d" : node.kind === "file" ? "f" : "?");
      });
      case "-mtime": case "-mmin": {
        const is = amount(value());
        const unit = w === "-mtime" ? 86_400_000 : 60_000;
        if (is === null) {
          spec.isExact = false;
          return unread;
        }
        return (node, ctx) => is(Math.floor((ctx.now - node.mtimeMs) / unit));
      }
      // Whether a folder is empty is not looked up: one that is has no files to lose.
      case "-empty": return (node, ctx) => {
        if (node.kind === "dir" && !node.isLink) {
          ctx.isEmpty = true;
          return true;
        }
        return node.size === 0;
      };
      case "-prune": return (_node, ctx) => {
        ctx.prune = true;
        return true;
      };
      case "-delete":
        hasAction = true;
        label ??= "find -delete";
        spec.isDepthFirst = true; // what is inside a folder goes first, so -prune skips nothing
        return isPiped ? () => true : hit;
      case "-exec": case "-execdir": {
        const run = [];
        while (i + 1 < words.length && words[i + 1] !== END && !(words[i + 1] === "+" && words[i] === "{}")) {
          run.push(value());
        }
        i += 1; // the END or the +
        hasAction = true;
        if (run[0] === "sudo") {
          run.shift();
        }
        if (isRm(run[0])) {
          label ??= "find -exec rm";
          spec.isFilesOnly = !isRecursiveRm(run.slice(1));
          const what = run.slice(1).filter((r) => !r.startsWith("-"));
          if (what.length !== 1 || !/^\{\}?$/.test(what[0])) {
            spec.isExact = false; // {}/cache, say: something inside what was found
          }
          return hit;
        }
        if (runsRm(run)) {
          label ??= "find -exec rm";
          spec.isFilesOnly = false;
          spec.isExact = false;
          return hit;
        }
        spec.isExact = false;
        return unread; // another command's answer decides what comes after it
      }
      default:
        spec.isExact = false;
        if (UNREAD_WITH_VALUE.test(w)) {
          value();
        }
        return unread;
    }
  }

  function both() {
    let left = primary();
    while (i < words.length && words[i] !== ")" && words[i] !== "-o" && words[i] !== "-or") {
      if (words[i] === "-a" || words[i] === "-and") {
        i += 1;
        continue;
      }
      const before = left;
      const after = primary();
      left = (node, ctx) => before(node, ctx) && after(node, ctx);
    }
    return left;
  }

  function either() {
    let left = i < words.length ? both() : () => true;
    while (words[i] === "-o" || words[i] === "-or") {
      i += 1;
      const before = left;
      const after = i < words.length ? both() : unread;
      left = (node, ctx) => {
        // A condition that cannot be read may be false too: then the other side decides.
        const was = ctx.isUnread;
        ctx.isUnread = false;
        const is = before(node, ctx);
        const doubt = ctx.isUnread;
        ctx.isUnread ||= was;
        return is && !doubt ? true : after(node, ctx) || is;
      };
    }
    return left;
  }

  const test = either();
  if (i < words.length) {
    spec.isExact = false; // something left over that does not belong
  }
  if (label === null && !isPiped) {
    return null;
  }
  spec.label = label;
  spec.test = isPiped && !hasAction ? (node, ctx) => test(node, ctx) && hit(node, ctx) : test;
  return spec;
}

/** What `xargs ...` deletes: { isFilesOnly, isForced, isExact }, or null when it runs no rm. */
export function readXargs(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) {
    const takesValue = /^-[InPLdsEa]$|^--(replace|max-args|max-procs|max-lines|delimiter|max-chars|arg-file)$/.test(args[i]);
    i += takesValue ? 2 : 1;
  }
  const run = args.slice(i);
  if (run[0] === "sudo") {
    run.shift();
  }
  if (isRm(run[0])) {
    return { isFilesOnly: !isRecursiveRm(run.slice(1)), isForced: isForcedRm(run.slice(1)), isExact: !run.slice(1).some((w) => /[{}%]./.test(w.replace(/^\{\}?$/, ""))) };
  }
  return runsRm(run) ? { isFilesOnly: false, isForced: false, isExact: false } : null;
}

const PS_LIST = new Set(["get-childitem", "gci", "ls", "dir"]);

/** The files PowerShell's Get-ChildItem lists, as a spec, or null when it is another command. */
export function readChildItems(words) {
  if (!PS_LIST.has((words[0] ?? "").toLowerCase())) {
    return null;
  }
  const spec = { starts: [], test: null, min: 1, max: 1, isExact: true, isFilesOnly: true, isListing: true };
  const tests = [];
  const positional = [];
  const named = (text, isWanted) => {
    const list = text.split(",").filter(Boolean).map((p) => glob(p.trim(), true));
    tests.push((node) => list.some((is) => is(node.name)) === isWanted);
  };
  for (let i = 1; i < words.length; i += 1) {
    const w = words[i].toLowerCase();
    const isParam = (name, least) => w.startsWith("-") && name.startsWith(w) && w.length >= least;
    if (!w.startsWith("-")) {
      positional.push(words[i]);
    } else if (isParam("-recurse", 2)) {
      spec.max = Infinity;
    } else if (isParam("-file", 4)) {
      tests.push((node) => node.kind !== "dir");
    } else if (isParam("-directory", 4) || w === "-ad") {
      tests.push((node) => node.kind === "dir");
    } else if (isParam("-filter", 4)) {
      named(words[++i] ?? "", true);
    } else if (isParam("-include", 3)) {
      named(words[++i] ?? "", true);
    } else if (isParam("-exclude", 3)) {
      named(words[++i] ?? "", false);
    } else if (isParam("-path", 2) || isParam("-literalpath", 2)) {
      spec.starts.push(...(words[++i] ?? "").split(",").filter(Boolean));
    } else if (isParam("-depth", 3)) {
      spec.max = Number(words[++i]) + 1 || Infinity;
    } else if (w === "-ea" || isParam("-erroraction", 3)) {
      i += 1;
    } else if (w !== "-force" && w !== "-name") {
      spec.isExact = false;
    }
  }
  // The second one without a name is the filter.
  if (positional.length > 0 && spec.starts.length === 0) {
    spec.starts.push(...positional.shift().split(",").filter(Boolean));
  }
  if (positional.length > 0) {
    named(positional.shift(), true);
  }
  if (spec.starts.length === 0) {
    spec.starts.push(".");
  }
  if (spec.starts.some((s) => /[$`]/.test(s.replace(/^\$(env:\w+|PWD)/i, "")))) {
    spec.isExact = false;
  }
  if (spec.max > 1 && spec.starts.some((s) => /[*?[]/.test(s))) {
    spec.isExact = false; // *.log -Recurse looks for the pattern in every folder
  }
  spec.test = (node, ctx) => {
    ctx.hit = tests.every((is) => is(node));
    return ctx.hit;
  };
  return spec;
}
