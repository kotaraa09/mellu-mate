// Copyright 2026 Anthropic PBC
// SPDX-License-Identifier: Apache-2.0
//
// Blast Radius: holds a risky Bash command and shows what it would change.
//
// tool.call (Bash): if the command is risky, work out its blast radius, open a
// pane with Proceed and Cancel, and hold the call until one is pressed.
// ui.render (Pane): draws the report. If the surface won't place the pane (a
// narrow terminal), the same report is drawn in the AbovePrompt band instead.
//
// Holding: a hook has 10 s of its own time, but time spent inside a `$` call is
// free. So the hold loop waits on a short `$.process.run` (see pause) until a
// button's onPress sets the decision.
//
// Changed for Mellu.mate (see PROVENANCE.md): it holds PowerShell commands too, and it
// measures with `$.fs` instead of bash and waits with Node instead of `sleep`. On
// Windows there is no `sleep`, and `bash` there can be WSL's, which sees other paths,
// so the original refused every risky command with an error. It also holds commands that
// wipe a database (data-risk.mjs), and offers a trash and a copy first (scripts/kept.mjs).
//
// The host reads `on(...)` and `$.noun.method(...)` from source, so they are
// spelled literally, and helpers that take `$` are top-level functions.

import { HARMLESS, dataConnector, dataText, dataTool, isDatabaseFile, scriptName, sqlErases } from "./data-risk.mjs";

const PANE_ID = "blast-radius";
const POLL_MS = 250;
const HOLD_LIMIT_MS = 10 * 60 * 1000;
const LIST_MAX = 10;
// Files counted before the measure stops and says "at least": a hold must not take minutes.
const WALK_MAX = 20000;

// The call being held, or null. One at a time: Bash calls in a turn run in order.
let held = null;
// False for a `-p` run and for every program that starts Claude Code itself, the desktop app
// included: there, someone is at the screen once it draws the session. See isSomeoneThere.
let isInteractive = true;

export function register(on) {
  on("session.start", async ($, e, next) => {
    isInteractive = e.isInteractive !== false;
    return next(e);
  });

  on("tool.call", async ($, e, next) => {
    const isShell = e.tool === "Bash" || e.tool === "PowerShell";
    if (!isShell && !String(e.tool).startsWith("mcp__")) {
      return next(e);
    }
    const shell = e.tool === "PowerShell" ? "powershell" : "bash";
    const command = String(e.command ?? "");
    const risk = await withFile($, isShell ? (classify(command, shell) ?? await hiddenRisk($, command, shell)) : dataConnector(e.tool, e));
    if (risk === null || !(await isSomeoneThere($))) {
      return next(e);
    }
    // One hold at a time. If another risky call is already held (a subagent's,
    // say), wait until it is answered. `held` is claimed with no await between
    // the check and the claim, so two waiting calls can't both get through.
    while (held !== null) {
      if (next.signal.aborted) {
        return { deny: "Blast Radius held this command and did not run it: the turn was interrupted. Do not retry it unless the user asks you to." };
      }
      await pause($);
    }
    const mine = { command: isShell ? command : risk.text, risk, report: null, decision: null, where: "pane", busy: null };
    held = mine;

    let opened = { isPlaced: false };
    let decision;
    let summary = risk.label;
    try {
      // Measure where the command will run: the session folder, moved by any
      // `cd dir &&` or `git -C dir` earlier in the same command line.
      const sessionCwd = await $.session.cwd();
      const cwd = risk.dir ? await resolveDir($, sessionCwd, risk.dir) : sessionCwd;
      mine.report = cwd === null
        ? { summary: `${risk.label} in ${risk.dir}`, lines: [], note: `Couldn't find the folder ${risk.dir}, so I couldn't measure what this would change.` }
        : await measure($, risk, cwd);
      summary = mine.report.summary;
      if (isSmall(risk, mine.report)) {
        mine.decision = "small";
      } else if (cwd !== null) {
        // An offer that cannot be made leaves the question as it is, not the command refused.
        await offerToKeep($, mine, cwd).catch(() => undefined);
      }

      if (mine.decision === null) {
        opened = await $.ui.open({ id: PANE_ID, title: "Blast Radius", focus: true, rows: paneRows(mine.report) });
        if (!opened.isPlaced) {
          mine.where = "band";
        }
        $.ui.invalidate("ui.render");
      }

      const startedAt = await $.clock.now();
      while (mine.decision === null) {
        if (next.signal.aborted) {
          mine.decision = "interrupted";
          break;
        }
        if ((await $.clock.now()) - startedAt > HOLD_LIMIT_MS) {
          mine.decision = "timeout";
          break;
        }
        await pause($);
        if (mine.decision === "keep") {
          // What is kept is finished before the command may run. A failure says why and asks
          // again: nothing has run, and the buttons that are left are still the user's choice.
          mine.busy = mine.keep.doing;
          $.ui.invalidate("ui.render");
          const kept = await keep($, mine.keep);
          mine.busy = null;
          if (kept.ok) {
            mine.kept = kept;
          } else {
            mine.report = { ...mine.report, problem: `${mine.keep.failed}: ${kept.why}. Nothing has run.` };
            mine.keep = null;
            mine.decision = null;
          }
          $.ui.invalidate("ui.render");
        }
      }
    } catch {
      mine.decision = "error"; // anything unexpected refuses the command
    } finally {
      decision = mine.decision;
      // Close this call's pane before releasing the hold, so the next call's
      // pane can't be the one that gets closed.
      try {
        if (opened.isPlaced) {
          await $.ui.close({ id: PANE_ID });
        }
      } catch {
        // the pane is already gone
      }
      if (held === mine) {
        held = null;
      }
      $.ui.invalidate("ui.render");
    }

    if (decision === "small") {
      return next(e);
    }
    if (decision === "proceed") {
      $.ui.toast("Blast Radius: running it");
      return next(e);
    }
    if (decision === "keep") {
      $.ui.toast(mine.keep.what === "trash" ? `Moved to the trash: ${mine.kept.name}` : `Saved a copy of ${mine.kept.name}. Running it`);
      // The files are gone from their place, so the command now finds nothing to delete and
      // does the rest of its work. A delete without -f stops at a missing file instead.
      if (mine.keep.what === "copy" || mine.keep.canRun) {
        return next(e);
      }
      return {
        deny: `The user chose to move it to the trash instead: ${mine.kept.name} is gone from its place, so treat the delete as done. ` +
          "The command itself did not run. If it did anything besides the delete, run that part alone.",
      };
    }
    const why = {
      cancel: "the user pressed Cancel",
      timeout: "no answer within 10 minutes",
      interrupted: "the turn was interrupted",
      error: "Blast Radius hit an error while holding it",
    }[decision] ?? "no answer was recorded";
    return {
      deny: `Blast Radius held this command and did not run it: ${why}. It would have: ${summary}. Do not retry it unless the user asks you to.`,
    };
  });

  on("ui.render", { component: "Pane" }, ($, e, next) => {
    if (e.requestId !== PANE_ID || held === null || held.report === null) {
      return next(e);
    }
    return draw($.ui.resolve(e), held);
  });

  on("ui.render", { component: "AbovePrompt" }, ($, e, next) => {
    if (held === null || held.report === null || held.where !== "band") {
      return next(e);
    }
    return draw($.ui.resolve(e), held);
  });
}

// Whether anyone can press a button. A run with no screen has no surface: holding it would only
// wait ten minutes and refuse.
async function isSomeoneThere($) {
  return isInteractive || (await $.session.surfaces().catch(() => [])).length > 0;
}

/**
 * One ordinary file, or nothing, and no doubt about it. Asking about those teaches people to
 * press without reading, and leaves Claude waiting over a leftover file. A database or a file
 * of keys is not ordinary: neither is in git. Nor is a second risk on the same line.
 */
function isSmall(risk, report) {
  if (risk.kind !== "rm" || !risk.isPlain || risk.also.length > 0) {
    return false;
  }
  if (report.isMeasured) {
    return report.files <= 1 && !report.isPrecious;
  }
  // "$TMPDIR/build.log": the folder is not known here, but without -r it is this one file.
  const name = risk.targets.length === 1 && !risk.parts[0].isRecursive ? risk.targets[0].split(/[\\/]/).pop() : "";
  return /^[^$`%*?[\]]+$/.test(name) && !isDatabaseFile(name) && !isKeyFile(name);
}

/** Keys and passwords. They are kept out of git, so nothing else brings one back. */
function isKeyFile(path) {
  return /(^|[\\/])\.env(\.(?!example$)[^\\/]*)?$|\.(pem|key|p12|pfx|jks|keystore)$|(^|[\\/])id_(rsa|ed25519)$/i.test(path);
}

// Waits POLL_MS inside a `$` call. Node, not `sleep`: Windows has none, and Mellu.mate
// needs Node anyway.
async function pause($) {
  await $.process.run(["node", "-e", `setTimeout(() => {}, ${POLL_MS})`], { timeoutMs: 5000 });
}

// ---- What counts as risky -------------------------------------------------

// sudo options that take a value, so the value isn't read as the command.
const SUDO_VALUE_OPTIONS = new Set(["-u", "-g", "-C", "-D", "-h", "-p", "-r", "-t", "-T", "-U"]);
// Commands that only read, so a bare word "migrate" in them isn't a migration.
const READ_ONLY = new Set(["ls", "cat", "echo", "printf", "grep", "rg", "find", "less", "head", "tail", "cd", "git"]);

/** A folder a later `cd arg` moves to, given the folder so far (null = the session folder). */
function joinDir(dir, arg) {
  if (arg === undefined || arg === "~" || /^(\/|~[\\/]|[A-Za-z]:[\\/])/.test(arg)) {
    return arg ?? "~";
  }
  return dir ? `${dir}/${arg}` : arg;
}

/**
 * What a shell command risks, or null. `shell`: "bash" or "powershell". Every delete in it is
 * one risk with several `parts`, so the report and the trash leave none out. Of other kinds
 * the first is measured, and `also` names the rest.
 */
function classify(command, shell = "bash") {
  const found = segmentsOf(command, shell);
  const data = dataText(command, found.heads);
  const risks = data && !found.risks.some((r) => r.kind === "data") ? [{ ...data, dir: found.dir }, ...found.risks] : found.risks;
  const deletes = risks.filter((r) => r.kind === "rm");
  // Wiping data comes first: it is the one that does not come back.
  const first = risks.find((r) => r.kind === "data") ?? risks.find((r) => r.kind !== "sql-file") ?? risks[0];
  if (first === undefined) {
    return null;
  }
  const also = [...new Set(risks.filter((r) => r !== first && !(first.kind === "rm" && r.kind === "rm")).map((r) => r.label))];
  return first.kind === "rm"
    ? { ...first, parts: deletes, targets: deletes.flatMap((d) => d.targets), isForced: shell === "bash" && deletes.every((d) => d.isForced), isPlain: deletes.every((d) => d.isPlain), also }
    : { ...first, also };
}

/**
 * The command without the texts it carries. `cat > notes.md <<EOF` writes the lines that
 * follow and runs none of them; a text handed to a shell is run, so it stays.
 */
function withoutTexts(command, shell) {
  if (shell === "powershell") {
    return command.replace(/@(['"])\r?\n[\s\S]*?\n\1@/g, "text");
  }
  return command.replace(/^(.*?)<<-?[ \t]*(['"]?)(\w+)\2([^\n]*)\n[\s\S]*?\n[ \t]*\3(?=[\s)]|$)/gm, (all, before, _quote, _end, after) =>
    (/(^|[\s;|&(/])(ba|z|da|k)?sh(\s+-\w+)*\s*$|\bssh\b/.test(before) || /\|\s*(sudo\s+)?(ba|z|da|k)?sh\b/.test(after) ? all : `${before} << ${after}`));
}

/**
 * Whether the words of a segment are the words the shell will see. With a backslash, braces or
 * a quote in the middle of a word they may not be: `rm -rf my\\ dir` reads as two names that
 * are not there, and deletes a folder.
 */
function isPlain(raw) {
  return !/[\\{}"'`(]/.test(raw.replace(/(^|\s)("[^"\\]*"|'[^']*')(?=\s|$)/g, " ").replace(/^\s*\(+|\)+\s*$/g, ""));
}

/** The risky commands on a line, the start of each command, and the folder it ends in. */
function segmentsOf(command, shell) {
  const risks = [];
  const heads = [];
  let dir = null; // where a `cd` earlier on the line moved to; null means the session folder
  const scopes = []; // dir to restore when a ( subshell ) closes
  const pushed = []; // pushd stack, for popd
  // A PowerShell block, `if (...) { Remove-Item ... }`, holds commands of its own.
  const separators = shell === "powershell" ? /&&|\|\||;|\||\n|\{|\}/ : /&&|\|\||;|\||\n/;
  for (const raw of withoutTexts(command, shell).split(separators)) {
    const opens = (raw.match(/^\s*\(+/)?.[0].trim().length) ?? 0;
    // Trailing redirects and & don't hide a closing ) : `(cd sub && make) > log`.
    const tail = raw.replace(/(?:\s*(?:\d*>>?|&>>?|<)\s*\S+|\s*&)+\s*$/, "");
    const closes = (tail.match(/\)+\s*$/)?.[0].trim().length) ?? 0;
    for (let k = 0; k < opens; k += 1) {
      scopes.push(dir);
    }
    const words = commandWords(raw);
    if (words.length > 0) {
      heads.push(words.join(" "));
    }
    const risk = classifySegment(words, dir, pushed, shell);
    if (risk !== null && risk.cd === undefined) {
      risk.isPlain = shell === "powershell" || isPlain(raw);
      risks.push(risk);
    } else if (risk !== null) {
      dir = risk.cd; // a cd, pushd or popd moved the folder
    }
    for (let k = 0; k < closes && scopes.length > 0; k += 1) {
      dir = scopes.pop(); // a cd inside ( ... ) doesn't outlive it
    }
  }
  return { risks, heads, dir };
}

// What an npm script runs, which the command line does not show.
// Only data is looked for in a script: `npm run build` deleting its own dist is no news.
async function hiddenRisk($, command, shell) {
  const { heads, dir } = segmentsOf(command, shell);
  const names = heads.map((h) => scriptName(h.split(" "))).filter(Boolean);
  if (names.length === 0) {
    return null;
  }
  try {
    const sessionCwd = await $.session.cwd();
    const cwd = dir ? await resolveDir($, sessionCwd, dir) : sessionCwd;
    const scripts = JSON.parse(String(await $.fs.read(`${cwd}/package.json`))).scripts ?? {};
    for (const name of names) {
      const risk = typeof scripts[name] === "string" ? classify(scripts[name], "bash") : null;
      if (risk !== null && (risk.kind === "data" || risk.kind === "sql-file")) {
        return { ...risk, label: `${name} (${risk.label})`, dir: dir && risk.dir ? `${dir}/${risk.dir}` : dir ?? risk.dir };
      }
    }
  } catch {
    // no package.json here, or not one that can be read
  }
  return null;
}

// Words that can come before the real command without changing what it does.
const PREFIXES = new Set(["command", "exec", "env", "nohup", "time", "then", "do", "else", "!"]);

// PowerShell's ways to delete: Remove-Item and its aliases. Its parameters may be shortened,
// so -Rec is -Recurse, and their case does not matter.
const PS_REMOVE = new Set(["remove-item", "ri", "rm", "del", "erase", "rd", "rmdir"]);
const PS_CD = new Set(["set-location", "sl", "chdir"]);
// Named parameters whose value is not a path to delete.
const PS_VALUE_OPTIONS = /^-(filter|include|exclude|stream|credential|erroraction|ea|warningaction|wa|informationaction|ia)$/i;

/** `psql -f reset.sql`: held when the file erases something, and only then. */
async function withFile($, risk) {
  if (risk === null || risk.kind !== "sql-file") {
    return risk;
  }
  let effect = null;
  try {
    const sessionCwd = await $.session.cwd();
    const cwd = risk.dir ? await resolveDir($, sessionCwd, risk.dir) : sessionCwd;
    effect = sqlErases(await $.fs.read(await absolute($, cwd ?? sessionCwd, risk.path)));
  } catch {
    // not there, or not text: the command will say so itself
  }
  return effect === null ? null : { ...risk, kind: "data", effect };
}

/** The words of one segment, from the command itself on: no VAR=value, sudo or the like. */
function commandWords(segment) {
  {
    const words = tokenize(segment.trim().replace(/^[({]+\s*/, "").replace(/\s*[)}]+$/, ""));
    while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) {
      words.shift(); // leading VAR=value
    }
    if (words[0] === "sudo") {
      words.shift();
      while (words.length > 0 && words[0].startsWith("-")) {
        const option = words.shift();
        if (SUDO_VALUE_OPTIONS.has(option)) {
          words.shift();
        }
      }
    }
    while (words.length > 0 && (PREFIXES.has(words[0]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]))) {
      words.shift();
    }
    if (words[0] === "nice") {
      words.shift();
      if (words[0] === "-n") {
        words.splice(0, 2);
      } else if (/^-\d+$/.test(words[0] ?? "")) {
        words.shift();
      }
    }
    return words;
  }
}

/** One segment: a risk, { cd } for a folder change, or null. */
function classifySegment(words, dir, pushed, shell = "bash") {
  {
    const [first, ...args] = words;
    if (first === undefined) {
      return null;
    }
    const cmd = first.replace(/^\\/, ""); // \rm skips aliases; it's still rm
    if (shell === "powershell" && PS_CD.has(cmd.toLowerCase())) {
      return { cd: joinDir(dir, args.find((a) => !a.startsWith("-"))) };
    }
    if (shell === "powershell" && PS_REMOVE.has(cmd.toLowerCase())) {
      const flags = args.filter((a) => a.startsWith("-"));
      const recursive = flags.some((f) => /^-r(e(c(u(r(s(e)?)?)?)?)?)?(:\$true)?$/i.test(f));
      const force = flags.some((f) => /^-fo(r(c(e)?)?)?(:\$true)?$/i.test(f));
      const targets = [];
      {
        for (let i = 0; i < args.length; i += 1) {
          if (PS_VALUE_OPTIONS.test(args[i])) {
            i += 1; // its value
          } else if (!args[i].startsWith("-")) {
            targets.push(...args[i].split(",").filter(Boolean)); // a, b is a list of two
          }
        }
      }
      // One file is not worth a question, unless it is a whole database.
      if (recursive || force || targets.some(isDatabaseFile)) {
        return { kind: "rm", label: `${cmd} ${flags.join(" ")}`.trim(), targets, dir, isRecursive: recursive };
      }
      return null;
    }
    if (cmd === "cd") {
      return { cd: args[0] === "-" ? "-" : joinDir(dir, args[0]) };
    }
    if (cmd === "pushd") {
      pushed.push(dir);
      return { cd: joinDir(dir, args[0]) };
    }
    if (cmd === "popd") {
      return { cd: pushed.length > 0 ? pushed.pop() : "-" };
    }
    if (cmd === "rm" || cmd.endsWith("/rm")) {
      const flags = args.filter((a) => a.startsWith("-"));
      const recursive = flags.some((f) => f === "--recursive" || (/^-[^-]/.test(f) && /[rR]/.test(f)));
      const force = flags.some((f) => f === "--force" || (/^-[^-]/.test(f) && f.includes("f")));
      const targets = args.filter((a) => !a.startsWith("-") || a === "-");
      if (recursive || force || targets.some(isDatabaseFile)) {
        return { kind: "rm", label: `rm ${flags.join(" ")}`.trim(), targets, dir, isForced: force, isRecursive: recursive };
      }
    }
    if (cmd === "git") {
      // Git's own options come before the subcommand; -C moves where it runs.
      let gitDir = dir;
      let i = 0;
      while (i < args.length && args[i].startsWith("-")) {
        if (args[i] === "-C" && i + 1 < args.length) {
          gitDir = joinDir(gitDir, args[i + 1]);
          i += 2;
        } else if (args[i] === "-c" && i + 1 < args.length) {
          i += 2;
        } else {
          i += 1;
        }
      }
      const sub = args[i];
      const rest = args.slice(i + 1);
      if (sub === "reset" && rest.includes("--hard")) {
        return { kind: "git-reset", label: "git reset --hard", args: rest, dir: gitDir };
      }
      if (sub === "clean") {
        return { kind: "git-clean", label: "git clean", args: rest, dir: gitDir };
      }
      if (sub === "push" && rest.some((a) => a === "--force" || a === "-f" || a.startsWith("--force-with-lease") || /^\+/.test(a))) {
        return { kind: "git-push-force", label: "git push --force", args: rest, dir: gitDir };
      }
      const stagedOnly = sub === "restore" && rest.includes("--staged") && !rest.includes("--worktree") && !rest.includes("-W");
      if ((sub === "checkout" || sub === "restore") && rest.includes(".") && !stagedOnly) {
        return { kind: "git-checkout", label: `git ${sub} -- .`, args: rest, dir: gitDir };
      }
    }
    const data = dataTool(words);
    if (data !== null) {
      return { ...data, dir };
    }
    const joined = words.join(" ");
    if (HARMLESS.test(joined)) {
      return null; // --help, --dry-run
    }
    if (/\balembic\s+upgrade\b/.test(joined)) {
      return { kind: "migrate", tool: "alembic", label: "alembic upgrade", dir };
    }
    if (/\bdb:migrate(?!:status\b)/.test(joined)) {
      return { kind: "migrate", tool: "rails", label: "db:migrate", dir };
    }
    if (/\bprisma\s+migrate\b/.test(joined)) {
      return { kind: "migrate", tool: "prisma", label: "prisma migrate", dir };
    }
    if (/\bmanage\.py\s+migrate\b/.test(joined)) {
      return { kind: "migrate", tool: "django", label: "manage.py migrate", dir };
    }
    if (/\bsupabase(@\S+)?\s+db\s+push\b(?!.*--dry-run)/.test(joined)) {
      return { kind: "migrate", tool: "supabase", label: "supabase db push", dir };
    }
    if (!READ_ONLY.has(cmd) && args.includes("migrate")) {
      return { kind: "migrate", tool: "unknown", label: "migrate", dir };
    }
  }
  return null;
}

// Resolves a `cd` target to an absolute folder, or null if it doesn't exist.
async function resolveDir($, sessionCwd, dir) {
  if (dir === "-") {
    return null; // `cd -` depends on the shell's history
  }
  const path = await absolute($, sessionCwd, dir);
  try {
    const found = await $.fs.stat(path, { resolve: true });
    return found.kind === "dir" ? (found.realPath ?? path) : null;
  } catch {
    return null;
  }
}

/** A path as `$.fs` reads it: ~ expanded, Git Bash's /c/ made C:/, relative ones under `base`. */
async function absolute($, base, p) {
  const home = (await $.env.get("HOME")) || (await $.env.get("USERPROFILE")) || "";
  if (p === "~" || p.startsWith("~/") || p.startsWith("~\\")) {
    return home + p.slice(1);
  }
  if ((await $.env.get("OS")) === "Windows_NT" && /^\/[A-Za-z](\/|$)/.test(p)) {
    return `${p[1]}:/${p.slice(3)}`;
  }
  if (/^([A-Za-z]:)?[\\/]/.test(p)) {
    return p;
  }
  return `${base.replace(/[\\/]+$/, "")}/${p.replace(/^\.[\\/]/, "")}`;
}

/** Splits one segment into words, honouring quotes. Good enough to read flags and paths. */
function tokenize(text) {
  const words = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    words.push(m[1] ?? m[2] ?? m[3]);
  }
  return words;
}

// ---- Measuring the blast radius -------------------------------------------

/** { summary, lines, note } for the pane. Never throws: a failed read is said, not hidden. */
async function measure($, risk, cwd) {
  try {
    if (risk.kind === "rm") {
      return await measureRm($, risk, cwd);
    }
    if (risk.kind === "migrate") {
      return await measureMigrations($, risk, cwd);
    }
    if (risk.kind === "data") {
      return { summary: risk.effect, lines: [], note: "" };
    }
    return await measureGit($, risk, cwd);
  } catch (error) {
    return { summary: `${risk.label} (could not measure it)`, lines: [], note: `Could not measure: ${String(error?.message ?? error).slice(0, 200)}` };
  }
}

/** The paths a target names: itself if it exists, or what a * ? [ pattern in its last part matches. */
async function expand($, cwd, target) {
  // A variable or a command the shell fills in: what it names is not known here.
  if (/[$`%]/.test(target)) {
    return null;
  }
  const windows = (await $.env.get("OS")) === "Windows_NT";
  // On Windows, /tmp and the like are Git Bash's own folders, which $.fs cannot find.
  if (windows && /^\/(?![A-Za-z](\/|$))/.test(target)) {
    return null;
  }
  const path = await absolute($, cwd, target);
  // A real name first: app/[id] is a folder, not a pattern.
  try {
    await $.fs.stat(path);
    return [path];
  } catch {
    // not there by that name
  }
  if (!/[*?[]/.test(target)) {
    return [];
  }
  const cut = Math.max(target.lastIndexOf("/"), target.lastIndexOf("\\"));
  if (/[*?[]/.test(target.slice(0, cut + 1))) {
    return null; // a pattern above the last part: not measured
  }
  const at = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  let dir = path.slice(0, at) || "/";
  if (/^[A-Za-z]:$/.test(dir)) {
    dir += "/"; // C: alone is the drive's current folder, not its root
  }
  // Windows matches names whatever their case.
  const re = new RegExp(`^${path.slice(at + 1).replace(/[.+^${}()|\\\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, windows ? "i" : "");
  try {
    return (await $.fs.list(dir)).filter((e) => re.test(e.name)).map((e) => `${dir.replace(/\/$/, "")}/${e.name}`);
  } catch {
    return [];
  }
}

/** Counts the files under `path` into `tally`, and keeps the first few names. A link is one file. */
async function walk($, path, tally, cwd) {
  const shown = (p) => p.replace(/\\/g, "/").replace(`${cwd.replace(/\\/g, "/").replace(/\/+$/, "")}/`, "");
  const count = (p, bytes) => {
    tally.files += 1;
    tally.bytes += bytes || 0;
    if (isDatabaseFile(p) && !/-(wal|journal)$/.test(p)) {
      tally.databases.push(shown(p));
    }
    tally.hasKeys ||= isKeyFile(p);
    if (tally.lines.length < LIST_MAX) {
      tally.lines.push(shown(p));
    }
  };
  let found;
  try {
    found = await $.fs.stat(path);
  } catch {
    return;
  }
  if (found.isLink || found.kind !== "dir") {
    count(path, found.isLink ? 0 : found.size);
    return;
  }
  const dirs = [path];
  while (dirs.length > 0) {
    if (tally.files >= WALK_MAX) {
      tally.isCut = true;
      return;
    }
    const dir = dirs.shift();
    let entries;
    try {
      entries = await $.fs.list(dir);
    } catch {
      tally.isCut = true; // its files are not counted, so the count is a floor
      continue;
    }
    for (const e of entries) {
      if (e.kind === "dir" && !e.isLink) {
        dirs.push(`${dir}/${e.name}`);
      } else {
        count(`${dir}/${e.name}`, e.kind === "file" ? e.size : 0);
      }
    }
  }
}

async function measureRm($, risk, cwd) {
  if (risk.targets.length === 0) {
    return { summary: "rm with no paths", lines: [], note: "No paths to expand." };
  }
  const paths = [];
  // Each delete in the folder its own command runs in. `cwd` is the first one's.
  for (const part of risk.parts) {
    const base = part.dir === risk.dir ? cwd : part.dir ? await resolveDir($, await $.session.cwd(), part.dir) : await $.session.cwd();
    for (const target of part.targets) {
      const matched = base === null ? null : await expand($, base, target);
      if (matched === null) {
        return { summary: `${risk.label} (could not measure it)`, lines: [], note: `I can't read what ${target} names, so I couldn't measure what this would change.` };
      }
      paths.push(...matched);
    }
  }
  if (paths.length === 0) {
    return { summary: `delete nothing: no file matches ${risk.targets.join(" ")}`, lines: [], note: "The paths don't exist, so it has nothing to remove.", files: 0, isMeasured: true };
  }
  const tally = { files: 0, bytes: 0, lines: [], databases: [], hasKeys: false, isCut: false };
  for (const path of paths) {
    await walk($, path, tally, cwd);
  }
  const found = paths.length;
  if (!tally.files) {
    return { summary: `delete ${found} ${found === 1 ? "path" : "paths"} with no files in ${found === 1 ? "it" : "them"}`, lines: [], note: `Paths: ${risk.targets.join(" ")}`, paths, files: 0, isMeasured: !tally.isCut };
  }
  const atLeast = tally.isCut ? "at least " : "";
  return {
    summary: `delete ${atLeast}${tally.files} ${tally.files === 1 ? "file" : "files"} (${atLeast || "about "}${size(tally.bytes)})`,
    lines: tally.lines,
    more: Math.max(0, tally.files - tally.lines.length),
    note: `Paths: ${risk.targets.join(" ")}`,
    ...(tally.databases.length > 0 ? { problem: `That includes a database: ${tally.databases.slice(0, 3).join(", ")}` } : {}),
    paths,
    files: tally.files,
    bytes: tally.bytes,
    isMeasured: !tally.isCut,
    isPrecious: tally.databases.length > 0 || tally.hasKeys,
  };
}

async function measureGit($, risk, cwd) {
  if (risk.kind === "git-push-force") {
    return await measurePush($, risk, cwd);
  }
  if (risk.kind === "git-clean") {
    const flags = [];
    const paths = [];
    for (let i = 0; i < risk.args.length; i += 1) {
      const a = risk.args[i];
      if (a === "--") {
        paths.push(...risk.args.slice(i + 1));
        break;
      }
      if (a === "-e" || a === "--exclude") {
        flags.push(a, risk.args[i + 1] ?? "");
        i += 1;
      } else if (a.startsWith("--exclude=") || /^-e./.test(a)) {
        flags.push(a);
      } else if (/^-[a-zA-Z]+$/.test(a)) {
        const kept = a.replace(/[finq]/g, ""); // -n is added below; -f, -i and -q would change the dry run
        if (kept !== "-") {
          flags.push(kept);
        }
      } else if (!a.startsWith("-")) {
        paths.push(a);
      }
    }
    const run = await $.process.run(["git", "clean", "-n", ...flags, "--", ...paths], { cwd, timeoutMs: 15000 });
    if (run.exitCode !== 0) {
      return { summary: "git clean (could not dry-run it)", lines: [], note: run.stderr.trim().slice(0, 200) };
    }
    const gone = run.stdout.split("\n").filter((l) => l.startsWith("Would remove ")).map((l) => l.slice(13));
    return {
      summary: gone.length === 0 ? "remove nothing: no untracked files match" : `remove ${gone.length} untracked ${gone.length === 1 ? "path" : "paths"}`,
      lines: gone.slice(0, LIST_MAX),
      more: Math.max(0, gone.length - LIST_MAX),
      note: "From git clean -n. Untracked files are not in git, so they can't be recovered.",
      // git quotes a name with unusual letters; those are left to git.
      ...(gone.length > 0 && !gone.some((g) => g.startsWith('"')) ? { paths: gone.map((g) => `${cwd.replace(/[\\/]+$/, "")}/${g.replace(/\/$/, "")}`) } : {}),
    };
  }
  const status = await $.process.run(["git", "status", "--porcelain"], { cwd, timeoutMs: 15000 });
  if (status.exitCode !== 0) {
    return { summary: `${risk.label} (not a git repo here?)`, lines: [], note: status.stderr.trim().slice(0, 200) };
  }
  const rows = status.stdout.split("\n").filter((l) => l.length > 3 && !l.startsWith("??"));
  // reset --hard drops staged and unstaged changes; checkout -- . drops unstaged ones.
  const lost = risk.kind === "git-reset" ? rows : rows.filter((l) => l[1] !== " ");
  const stat = await $.process.run(["git", "diff", "--shortstat", risk.kind === "git-reset" ? "HEAD" : "--"], { cwd, timeoutMs: 15000 });
  return {
    summary: lost.length === 0 ? "discard nothing: no uncommitted changes" : `discard uncommitted changes in ${lost.length} ${lost.length === 1 ? "file" : "files"}`,
    lines: lost.slice(0, LIST_MAX).map((l) => `${l.slice(0, 2)} ${l.slice(3)}`),
    more: Math.max(0, lost.length - LIST_MAX),
    note: stat.stdout.trim() !== "" ? `${stat.stdout.trim()}. Uncommitted changes can't be recovered.` : "From git status --porcelain.",
  };
}

async function measurePush($, risk, cwd) {
  const positional = risk.args.filter((a) => !a.startsWith("-"));
  const remote = positional[0] ?? "origin";
  // A refspec is src:dst. With no colon, the local branch of the same name is pushed.
  const spec = (positional[1] ?? "").replace(/^\+/, "");
  let [source, branch] = spec.includes(":") ? spec.split(":") : [spec, spec];
  branch = (branch ?? "").replace(/^refs\/heads\//, "");
  if (!branch) {
    const head = await $.process.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], { cwd, timeoutMs: 10000 });
    branch = head.stdout.trim();
    source = "HEAD";
  } else if (branch === "HEAD") {
    // `git push origin HEAD` pushes the current branch to its namesake.
    const head = await $.process.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], { cwd, timeoutMs: 10000 });
    branch = head.stdout.trim();
    source = "HEAD";
  }
  source = source || "HEAD";
  const ref = `${remote}/${branch}`;
  const known = await $.process.run(["git", "rev-parse", "--verify", "--quiet", ref], { cwd, timeoutMs: 10000 });
  if (known.exitCode !== 0) {
    return { summary: `force-push to ${ref}`, lines: [], note: `No local copy of ${ref}, so I can't tell which commits the push would drop. Run git fetch first.` };
  }
  const log = await $.process.run(["git", "log", "--oneline", "--no-decorate", `${source}..${ref}`], { cwd, timeoutMs: 15000 });
  const dropped = log.stdout.split("\n").filter((l) => l !== "");
  return {
    summary: dropped.length === 0 ? `force-push to ${ref}: drops no commits` : `force-push to ${ref}: drops ${dropped.length} ${dropped.length === 1 ? "commit" : "commits"}`,
    lines: dropped.slice(0, LIST_MAX),
    more: Math.max(0, dropped.length - LIST_MAX),
    note: `Commits on ${ref} that ${source} doesn't have, as of the last fetch.`,
  };
}

const MIGRATION_LISTERS = {
  django: { argv: ["python3", "manage.py", "showmigrations", "--plan"], pending: (l) => l.startsWith("[ ]"), strip: (l) => l.slice(4) },
  alembic: { argv: ["alembic", "history", "-r", "current:head"], pending: (l) => l.includes("->"), strip: (l) => l },
  rails: { argv: ["bin/rails", "db:migrate:status"], pending: (l) => /^\s*down\b/.test(l), strip: (l) => l.trim() },
  prisma: { argv: ["npx", "--no-install", "prisma", "migrate", "status"], pending: (l) => /^\s{2}\S/.test(l), strip: (l) => l.trim() },
};

async function measureMigrations($, risk, cwd) {
  const lister = MIGRATION_LISTERS[risk.tool];
  if (lister === undefined) {
    return { summary: "run migrations", lines: [], note: "I can't list the pending migrations for this tool, so the list is not shown." };
  }
  let run;
  try {
    run = await $.process.run(lister.argv, { cwd, timeoutMs: 20000 });
  } catch (error) {
    run = { exitCode: -1, stdout: "", stderr: String(error?.message ?? error) };
  }
  if (run.exitCode !== 0) {
    return { summary: `run ${risk.label}`, lines: [], note: `Couldn't list pending migrations (${lister.argv.join(" ")} failed).` };
  }
  const pending = run.stdout.split("\n").filter(lister.pending).map(lister.strip);
  return {
    summary: pending.length === 0 ? `run ${risk.label}: nothing pending` : `apply ${pending.length} pending ${pending.length === 1 ? "migration" : "migrations"}`,
    lines: pending.slice(0, LIST_MAX),
    more: Math.max(0, pending.length - LIST_MAX),
    note: `From ${lister.argv.join(" ")}.`,
  };
}

// ---- Keeping it first -----------------------------------------------------

// Runs scripts/kept.mjs. Its answer is one line of JSON, whatever happened.
async function ask($, what, input, timeoutMs = 60_000) {
  try {
    const run = await $.process.run(["node", `${$.plugin.root}/scripts/kept.mjs`, what], { stdin: JSON.stringify(input), timeoutMs });
    return JSON.parse(run.stdout);
  } catch (error) {
    return { ok: false, can: false, why: String(error?.message ?? error).slice(0, 200) };
  }
}

const MIGRATE_HINTS = { prisma: { tool: "prisma" }, rails: { tool: "rails" }, django: { tool: "django" } };

/** Adds `keep` to a held call when there is something to keep, and says what there is. */
async function offerToKeep($, mine, cwd) {
  const { risk, report } = mine;
  const root = await $.session.root();
  if (report.paths?.length > 0) {
    // With something else risky on the line, the command must not go on by itself afterwards.
    mine.keep = {
      what: "trash", label: "Move to trash", doing: "Moving it to the trash...", failed: "It could not be moved",
      canRun: risk.also?.length === 0 && (risk.kind === "git-clean" || risk.isForced === true),
      input: { root, paths: report.paths, files: report.files ?? null, bytes: report.bytes ?? null },
    };
    return;
  }
  if (risk.kind !== "data" && risk.kind !== "migrate") {
    return;
  }
  const hint = risk.kind === "migrate" ? MIGRATE_HINTS[risk.tool] ?? { tool: "env" } : risk.hint;
  const db = hint ? await ask($, "where", { root, cwd, hint }) : { can: false };
  const isRemote = risk.isRemote || db.isRemote;
  const name = db.found ? `${db.name} (${db.engine}${db.bytes ? `, ${size(db.bytes)}` : ""}, ${db.where})` : "";
  const lines = [
    name ? `Database: ${name}.` : "",
    isRemote ? "It is not on this computer, so it may be the one your users are on." : "",
  ];
  if (db.can) {
    mine.keep = {
      what: "copy", label: "Save a copy, then run", doing: `Saving a copy of ${db.name}...`, failed: "The copy failed",
      input: { root, cwd, hint },
    };
    lines.push("You can put the copy back from the control panel.");
  } else if (risk.kind === "data") {
    lines.push(db.why ? `I can't save a copy first: ${db.why}.` : "I can't save a copy of this one first.",
      "If the data matters, press Cancel and make a backup where the database lives.");
  }
  mine.report = { ...report, note: [report.note, ...lines].filter(Boolean).join(" ") };
}

/** Does it: { ok, name } or { ok: false, why }. A large database may take minutes. */
async function keep($, what) {
  const done = await ask($, what.what, what.input, 9 * 60_000);
  return done.ok ? done : { ok: false, why: done.why ?? "no reason was given" };
}

function size(bytes) {
  if (!Number.isFinite(bytes) || bytes < 1024) {
    return `${bytes || 0} B`;
  }
  const units = ["KB", "MB", "GB", "TB"];
  let n = bytes;
  let i = -1;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n.toFixed(n < 10 ? 1 : 0)} ${units[i]}`;
}

// ---- Drawing --------------------------------------------------------------

function paneRows(report) {
  return Math.min(24, 9 + report.lines.length + (report.more ? 1 : 0) + (report.problem ? 1 : 0) + Math.floor((report.note?.length ?? 0) / 80));
}

function draw(t, state) {
  const { Box, Text, Button } = t;
  const { report } = state;
  const list = report.lines.map((line, i) => Text({ key: `l${i}`, children: `  ${line}`, wrap: "truncate-end" }));
  if (report.more) {
    list.push(Text({ key: "more", dimColor: true, children: `  + ${report.more} more` }));
  }
  // The buttons answer the call this pane was drawn for, never whichever one is held now.
  const decide = (choice) => () => {
    if (state.decision === null) {
      state.decision = choice;
    }
  };
  return Box({
    flexDirection: "column",
    borderStyle: "round",
    borderColor: "yellow",
    paddingX: 1,
    children: [
      Text({ key: "title", bold: true, color: "yellow", children: `⚠ Blast Radius · ${state.risk.label}` }),
      Text({ key: "cmd", children: [Text({ dimColor: true, children: "Command  " }), Text({ bold: true, children: state.command })], wrap: "truncate-end" }),
      Text({ key: "sum", children: [Text({ dimColor: true, children: "Would    " }), Text({ color: "red", bold: true, children: report.summary })] }),
      state.risk.also?.length > 0 ? Text({ key: "also", children: [Text({ dimColor: true, children: "And      " }), Text({ color: "red", children: state.risk.also.join(", ") })] }) : null,
      Box({ key: "list", flexDirection: "column", marginTop: 1, children: list }),
      report.problem ? Text({ key: "problem", color: "red", children: report.problem, wrap: "wrap" }) : null,
      report.note ? Text({ key: "note", dimColor: true, italic: true, children: report.note, wrap: "wrap" }) : null,
      Box({
        key: "buttons",
        marginTop: 1,
        columnGap: 2,
        flexWrap: "wrap",
        // 1 and 2 keep their meaning whatever else is offered: someone may press them unread.
        children: state.busy ? [Text({ key: "busy", children: state.busy })] : [
          state.keep ? Button({ key: "keep", label: state.keep.label, hotkey: "3", plain: true, onPress: decide("keep") }) : null,
          Button({ key: "proceed", label: proceedLabel(state), hotkey: "1", plain: true, onPress: decide("proceed") }),
          Button({ key: "cancel", label: "Cancel", hotkey: "2", plain: true, autoFocus: true, onPress: decide("cancel") }),
          Text({ key: "hint", dimColor: true, children: "Claude is waiting on your answer" }),
        ],
      }),
    ],
  });
}

function proceedLabel(state) {
  if (!state.keep) {
    return "Proceed";
  }
  return state.keep.what === "trash" ? "Delete for good" : "Run without a copy";
}
