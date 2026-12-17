# Provenance

This mod is **vendored third-party code**, adapted for Mellu.mate.

| | |
|---|---|
| Source | https://github.com/anthropics/claude-code-playground, folder `claude-code/mods/blast-radius` |
| Pinned commit | `569c5283d9a0a7ee7938df85bb32e4f48cbb8c86` (version 0.1.0) |
| Vendored | 2026-10-08 |
| License | Apache-2.0 - see `LICENSE` |
| Contains | **executable code**: a Claude Code hooks module that runs `git` and migration tools in dry-run form, and Mellu.mate's `scripts/kept.mjs`, which moves files and runs `pg_dump`, `pg_restore` and `psql` |

`LICENSE` must ship with this folder, and the copyright header at the top of
`blast-radius.mjs` must stay. Apache-2.0 section 4 also asks that a changed file says it
was changed: the header comment does, and the list below says how.

## What it does

When Claude is about to run a risky command - `rm -rf`, `git reset --hard`, `git clean`,
`git checkout -- .`, a force push, a database migration - it holds the command, works out
what it would delete or change, and asks the user to press Proceed or Cancel. Cancel
refuses the command and tells Claude not to retry it.

## Changed from upstream

- **It works on Windows.** Upstream waits with `sleep` and measures with `bash`. Windows
  has no `sleep`, and its `bash` can be WSL's, which sees other paths, so upstream refused
  every risky command there with an error. The wait is now a short Node process, and the
  folders are measured through Claude Code's own file calls (`$.fs`). Git Bash paths such
  as `/c/Users` are read as `C:/Users`.
- **It holds PowerShell commands too:** `Remove-Item` and its aliases (`rm`, `del`, `rd`,
  `ri`, `erase`, `rmdir`) with `-Recurse` or `-Force`, however shortened or written
  (`-Rec`, `-Recurse:$true`), also inside a block such as `if (...) { ... }`, and the same
  git commands as in Bash.
- **Nothing is held when nobody is at the screen** (a `-p` run). Upstream would wait ten
  minutes and then refuse. Claude Code's own permission rules still apply there. The desktop
  app counts as someone there once it shows the session; up to 0.1.1 it did not, so nothing
  was held in it.
- **A very large folder is counted to 20,000 files**, then the report says "at least". A
  folder it cannot list makes the count "at least" too.
- **A path it cannot read is said, not guessed.** A target with a variable (`$HOME`,
  `$env:TEMP`), or a Git Bash folder such as `/tmp` on Windows, reports "could not measure
  it" instead of "delete nothing". A real name with brackets, such as `app/[id]`, is
  measured as that folder, not read as a pattern, and on Windows a pattern ignores case.

## Added by Mellu.mate

None of this is in the original mod.

- **It holds commands that wipe data** (`hooks/data-risk.mjs`): resets by Supabase, Prisma,
  Rails, Laravel, Django and others, Docker volumes, SQL that drops, truncates, or deletes
  with no `WHERE`, the same in an npm script or a `.sql` file, a delete of a database file,
  and SQL sent through a database connector (MCP). It says in plain words what would be lost,
  and when the database is not on this computer.
- **One ordinary file is not asked about**, nor a delete that finds nothing: asking about a
  leftover file teaches people to press without reading, and once left a command waiting ten
  minutes. A database, `.env` or a key file is still held, and so is anything it cannot read
  for certain.
- **Deletes that do not name their files** (`hooks/many-files.mjs`): `find` with `-delete` or
  `-exec rm`, `xargs rm`, `Get-ChildItem | Remove-Item`, `rm *.jpg`, and a delete in a loop.
  It works out which files a `find` means without running it. With a condition it cannot
  read, or names from another command, it still holds and says it could not measure.
- **More ways git throws work away:** `checkout` and `restore` of named files or a folder,
  `checkout -f`, `switch --discard-changes`, `stash drop` and `clear`, `branch -D`, and
  deleting a branch on the server. It asks only when there is something to lose: one edited
  file, or a branch whose commits are also elsewhere, is not asked about.
- **Files a program writes again by itself** (`__pycache__`, `.DS_Store`) do not count.
- **A trash.** "Move to trash" moves the files instead, for `rm`, `Remove-Item` and
  `git clean`. Several deletes on one line are measured and moved together.
- **A copy first.** "Save a copy, then run" copies a SQLite file, or a PostgreSQL database
  where `pg_dump` is installed or runs in the database's own Docker container. The command
  waits until the copy is done, and does not run when it fails.
- **Where they are kept:** `~/.claude/mellu-kept/`, readable by the user only. Files on
  another drive stay on it, in the project's `.claude/mellu-kept/`, which git ignores.
  Nothing is deleted from there until the user empties it. The control panel puts things back.

What it cannot do: see what a program does inside (`node wipe.js` runs unheld), or copy a
MySQL, MongoDB or hosted database it has no tool for. It says so and offers no copy.

A connection address is read from the project's `.env` by the script, handed to `pg_dump`
through its environment, and never printed, stored, or sent to Claude.

## Why it is a plugin of its own

Claude Code loads one hooks module per plugin and takes one hook per event from it, and
Mellu.mate hooks `tool.call` itself. As a plugin of its own, Blast Radius keeps its own
hooks. Mellu.mate lists it under `dependencies`, so it installs and updates with Mellu.mate.

`hooks/blast-radius.test.ts` is Mellu.mate's: it checks the changes and additions with
`claude plugin test plugins/blast-radius`. `tests/kept.test.mjs` in Mellu.mate checks the
trash and the copies on real files and databases. `tests/held.test.mjs` runs each delete for
real and compares what is gone with what the report said.

## Updating

Compare `classify`, the git measures and the drawing with a newer commit and take their
fixes by hand. Keep the changes above. Update the commit here.
