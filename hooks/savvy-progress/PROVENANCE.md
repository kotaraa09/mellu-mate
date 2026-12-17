# Provenance

This mod is **vendored third-party code**, adapted for Mellu.mate.

| | |
|---|---|
| Source | https://github.com/JohnnyVizz/claude-kit, folder `plugins/savvy-progress` |
| Pinned commit | `272a877f39b6971690e087b16a7cc3951b811e39` (version 1.2.0) |
| Vendored | 2026-10-08 |
| Compared with | `c871c153ead54ad9547cc717d0f3e5a676c73986` on 2026-12-16; fixes taken by hand, listed under "Taken from later commits" |
| License | MIT - see `LICENSE` |
| Contains | **executable code**: a Claude Code hooks module. It runs no commands and reads no files |

`LICENSE` must ship with this folder. The MIT licence requires its copyright and
permission notice to travel with every copy.

## Changed from upstream

The drawing is upstream's: the pixel bar, the crabs, the helper cards, the price table.
What feeds it changed.

- **The two tools are gone.** Upstream registers `progress` and `step`, tools the model
  calls to report a plan. A tool's description is sent with every message, so both would
  add to the cost of every request. The bar reads the request record that
  `hooks/panels.tsx` already keeps from Claude's own step list (TodoWrite and the Task
  tools; the Claude desktop app's task list feeds the bar, not the panel) instead, and adds nothing to any request.
- **The bar follows every request**, from the moment it is sent: its first words, the steps
  done out of the steps planned, and on the right the share done, the actions so far, or
  the time it took. Upstream showed it only for its own `savvy-flow` skill. Phases, which
  only that skill reported, were removed with it.
- **The panel is the progress panel.** Upstream listed the tasks its planning tool reported
  as dimmed crabs under the helpers. Here the request comes first: its cost, actions and
  time, then each step of Claude's own step list as a row in that style, or the latest
  actions when Claude keeps no list, then the helpers.
- **The panel opens on the session's first helper**, once; after that, `/mellu-helpers`
  or the Details button on the bar opens it. The button is on every request, with `×N` once
  helpers run. Upstream showed only `×N`, opened the panel for `savvy-` helpers only, and
  named the command `/agents-info`.
- **The picture bar is drawn on the desktop only.** Upstream drew it wherever the surface's
  table has `Svg`, which includes the terminal, and a plain terminal showed an empty row with
  only the close button. A terminal now gets upstream's text bar.
- English only. Upstream also spoke Russian, chosen by a `language` setting.
- The `$.state` values belong to Mellu.mate: `agents`, `agentsPanel` and `agentsNow`.
- `session.start` and `turn.complete` are hooked in `hooks/panels.tsx`, which registers
  `/mellu-helpers` and marks a helper done when its turn ends: Claude Code takes one
  hook per event from a plugin.

## Taken from later commits

Compared on 2026-12-16 with `c871c153` (2026-10-13), 33 commits past the pin. Taken:

- **Wide characters.** A Chinese, Japanese or Korean character, or an emoji, counts as
  1em when a title is fitted, so the bar no longer draws over such a title.
- **The estimate on the bar.** While the user types and nothing runs, the row says what a
  request like it usually costs. Upstream's bar has no estimate.
- **Job costumes.** Upstream dresses a helper for its model tier. Here it dresses for its job,
  from its type or the words of its task, with costumes of our own drawn on upstream's crab.
- **List prices.** Helper costs use the list prices of each release (Fable 5.1, Sonnet 5.5,
  Sonnet 5, Sonnet 4.6, Haiku 5.5 and Haiku 4.5 had been priced as their family), cache
  writes at the 1-hour rate Claude Code uses, and Haiku 5.5's higher price for a request
  whose prompt is over 100,000 tokens. Fable 5.2 ($8 / $40, cache reads $0.20) is
  Mellu.mate's own row: upstream has none and would price it as Fable 5.
- **Context window.** Haiku 5.5 has a 1M window; only Haiku 4.5 and Claude 3 models have 200K.
- **Tier lookup** uses `Object.hasOwn`, so a helper type such as `savvy-constructor` is not
  taken for a tier.
- **The bar keeps Claude Code's own placeholder out.** It still shows what other plugins
  draw above the prompt, but never nests Claude Code's `{ type: 'engine' }`, which the
  desktop drops along with the band that nests it.
- `cost.test.ts` is upstream's price test, adapted to this panel, with the Fable 5.2 row.

Left out:

- Everything about the `progress` and `step` tools: the brief added to savvy workers, the
  tools' input limits, main-session-only progress calls, `isDeferred`, and the "no panel
  row" answer to an unmatched step. The tools are gone here.
- Hebrew and right-to-left drawing, and translated tier, effort and `ctx` words. English only.
- The dotted grid behind the desktop panel. Decoration, and its height is a guess (24px a
  line) laid under content that is placed over it; this panel's rows differ from upstream's.
- `autoOpen: 'any'` and `/agents-info open`. The panel here already opens on any first
  helper, and the Details button opens it.
- The surface test for the terminal bar. The local bar already draws a picture on the
  desktop only.
- Type annotations, upstream's own tests of its tools, its README and plugin.json.

## Updating

Compare the drawing functions with a newer commit and take their fixes by hand. The feed
is Mellu.mate's own and stays. Update the "Compared with" commit here, and list what was
taken and what was left out.
