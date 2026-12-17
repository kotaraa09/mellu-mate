# Provenance

This plugin is **vendored third-party code**, not written for Mellu.mate.

| | |
|---|---|
| Source | https://github.com/data-goblin/claude-code-filetree |
| Pinned commit | `edfb9c84e49e43871c8c5830a1477b105a96f9ea` (version 0.13.1; Mellu.mate ships its changes below as 0.13.2) |
| Vendored | 2026-10-08, updated 2026-12-16 (from `da1da657`, 0.2.24) |
| License | MIT - see `LICENSE`; the icon map in `hooks/material.ts` is from material-icon-theme, MIT - see `third-party/material-icon-theme/LICENSE` |
| Contains | **executable code**: a Claude Code hooks module that runs `git`, `du`, `find`, `sh` and the system's open command |

Both `LICENSE` files must ship with this folder. The MIT licence requires its copyright and
permission notice to travel with every copy.

## Why it is a plugin of its own

Claude Code loads one hooks module per plugin and takes one hook per event from it. The file
tree hooks events Mellu.mate hooks too (`session.start`, `tool.call`, `prompt.submit`,
`turn.complete`), so it cannot live inside Mellu.mate's module without being rewritten. As a
plugin of its own it runs as its author wrote it. It ships in Mellu.mate's marketplace and is
installed beside Mellu.mate (not under `dependencies`; see CONTRIBUTING.md).

## What was vendored, and what was left behind

Taken: `.claude-plugin/plugin.json`, `hooks/` (all of it), `types/index.d.ts`,
`types/base64.d.ts`, `LICENSE` and `third-party/material-icon-theme/LICENSE`, with the line
endings changed to LF. `tsconfig.json` is Mellu.mate's own.

Left behind: `README.md`, `docs/` (with its GIFs), `tests/`, `scripts/`, `.githooks/`,
`.github/`, `types/engine/` (22,000 lines of engine types; Claude Code supplies its own),
`ACKNOWLEDGEMENTS.md`, `AGENTS.md`, `REVIEW.md` and the marketplace file.

## Changed from upstream

Each change is marked with a `Mellu.mate` comment.

- **Follow Claude is off unless set** (`plugin.json`, `hooks/options.ts`, `hooks/state.ts`),
  and with it off a file Claude touches inside a closed folder no longer opens that folder.
  The closed folder lights up instead (`shownAs` in `hooks/tree.ts`, used in `flash` in
  `hooks/activity.ts`, tested in `hooks/tree.test.ts`). Users read the folders opening on each
  edit as the tree zooming in. Upstream 0.13.1 still opens them with Follow Claude off.
- **Follow work is off unless set** (`plugin.json`, `hooks/options.ts`, `hooks/state.ts`,
  tested in `hooks/options.test.ts`). Upstream turns it on: when Claude writes in another git
  repo, the session runs `/cd` there at the end of the turn, from a `turn.complete` hook.
  Mellu.mate keeps its state and runs its checks per project, so the session must not move
  on its own. With it off the `turn.start` and `turn.complete` hooks only pass the turn on.
- **Reply links are off unless set** (a new `replies` setting in `plugin.json`, checked in
  `hooks/register.tsx`). Upstream's `ui.render` hook on `AssistantMessage` rewrites every
  reply in the terminal (narrowing wide emoji) and adds a row of file-tree links under replies
  that name files. With the setting off the hook is not registered.
- **`FiletreeOptions` in `hooks/buttons.ts`** is `Partial<PluginOptions>`. Upstream picks its
  keys from `plugin.json` by import, which `claude plugin validate` cannot resolve.

Dropped in 0.13.2, because upstream now does the same:

- The desktop-app check in `/filetree` (0.2.25): upstream asks `$.session.surfaces()` and
  applies the fullscreen and 110-column checks only in a terminal.
- The changes view under the tree (0.2.26): upstream's `d` key shows a changed file's diff
  against `HEAD` in the pane, drawn by Claude Code's own diff view. `hooks/changes.ts` and its
  test are gone.

- **The pane's tab reads "▤ File tree"** (`paneArgs` in `hooks/util.ts`), an icon and its name like
  Mellu.mate's other tabs. Upstream puts the folder's name there.

## Checked at this update (2026-12-16)

No network calls, no telemetry, no npm packages (only `claude-code` is imported), and still
one hooks module. New hooks since 0.2.24: `tool.check` on Edit, Write, NotebookEdit, Bash and
PowerShell, which refuses or asks only for paths the user guards with `x` in the tree;
`turn.start` and `turn.complete` (Follow work, off); `ui.render` on `AssistantMessage` (Reply
links, off); `session.end`, `ui.close` and `config.set`. `prompt.submit` still adds a line only
when the user selected or marked entries in the tree. The folder grew from 138 KB to about
2.1 MB, mostly the 700 KB icon map. Many new features shell out to `sh`, `find`, `du`,
`python3` or `zoxide`; on Windows most are skipped or fail quietly.

## What it does on a machine

It lists the project folder through Claude Code's own file calls, runs `git status`,
`git diff --numstat` and similar read-only git commands to colour the tree, and works out
folder sizes with `du` (or a listing on Windows). When the user double-clicks a file, it
opens it with the system's default app. When a file is selected in the tree, it adds one
line naming that file to the user's next message, so "this" in the message points at it, or
one line listing the entries the user marked. That line is the only text it adds to any
request. It writes preview images and scan marks to the temp folder and removes them when
the session ends.

It opens at session start unless Open at start is off. It shows in the sidebar, which in a terminal needs the fullscreen layout (`/tui fullscreen`)
and at least 110 columns.

## Updating

Copy the same files from a newer commit, apply the changes above again, update the commit
here, and read the diff of every file before accepting it. `scripts/preview-panels.mjs`
renames the plugin's pane, command and state for the preview; update its swaps when they no
longer match. Never track a branch.
