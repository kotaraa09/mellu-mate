# Provenance

This skill is **vendored third-party prose**, not written for Mellu.mate.

| | |
|---|---|
| Source | https://github.com/blader/humanizer |
| Pinned commit | `a7d8ee075f06e624024beac0d4485b179a5e16ab` (skill version 5.0.0) |
| Vendored | 2026-12-16 (first vendored 2026-10-11 at 3.1.0) |
| License | MIT - see `LICENSE` |
| Author | Siqi Chen |
| Contains | **no executable code.** One Markdown file of instructions |

## Attribution obligations - do not strip these files

`LICENSE` must ship with this directory. The MIT licence requires the copyright notice and
permission notice to travel with any redistribution, which is what publishing this plugin
does. The skill credits its own source, Wikipedia's "Signs of AI writing", inside `SKILL.md`.

## What was vendored, and what was left behind

Taken: `SKILL.md` and `LICENSE`, both stored with LF line endings, as `.gitattributes` asks.
`LICENSE` matches upstream (git blob `625297fb`) apart from that. `SKILL.md` matched too
(`70deea4a`) before two changes.

- Its frontmatter is folded to plain `key: value` lines, because `scripts/validate.mjs` reads
  no other form. The description keeps every word; the `license: MIT` line and the
  `metadata: version: "5.0.0"` block are dropped (the licence is in `LICENSE`), and the
  version is recorded above instead.
- **It never adds facts.** Since 4.0.0, upstream lets the rewrite add a fact the model
  believes is true even when the draft and its sources do not give it. Mellu.mate's users
  are often beginners publishing a README, a landing page or release notes, and they cannot
  catch a confident detail that is slightly wrong. Three sentences are changed back to the
  rule 3.1.0 had: step 2 of "How to edit" (no fact, name, number, date, quote or citation
  unless the draft, its sources or the user gave it; fiction exempt), pattern 14 (name the
  relationship only when the draft or its sources give it) and pattern 17 (name a source
  only when the draft or its sources give it). The rest of the body is unchanged.

On the next update, read the new upstream text for any other place that allows adding facts,
and apply the same three changes again.

Left behind: `README.md`, `CHANGELOG.md`, `AGENTS.md`, `agents/`, `scripts/`, `.github/`, and
the `.claude-plugin/` and `.cursor-plugin/` manifests. The skill refers to none of them.

## Why it replaced slopmonster

slopmonster sat here from 2026-09-19 to 2026-10-11, kept by request against the registry bar:
it needed Python, which nothing else in Mellu.mate uses, and its cleanse step sent the draft
to a second model provider and billed for it. humanizer does the same job, rewriting text so
it does not read as AI-written, as instructions alone. It needs no runtime, sends nothing
anywhere, and passes the bar on every line. The owner asked for the swap.

What is lost: slopmonster's linter gave a score out of 5 that a person could check. humanizer
has no score; Claude judges the text against its numbered patterns.

## Updating it

Re-vendor from a new commit only after reading the diff. Update the pinned commit here and in
`skills/registry.json`, and run the two trigger cases in `evals/` that name it.

## Added by Mellu.mate

One sentence at the start of `SKILL.md` (2026-12-18) sends Thai text to `reference/thai.md`.
The patterns here are about English.
