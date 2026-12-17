---
name: plan-feature
description: Turn a feature request into a short written spec and a numbered task list before any code is written. Use whenever the user asks for a new feature, page, screen, endpoint, integration, or capability and there is no matching task already in docs/STATE.md.
allowed-tools: Read, Write, Edit, Glob, Grep, AskUserQuestion
---

# Plan a feature

Writing beats guessing. This step is cheap; a wrong build is not.

**Skip this entirely** for bug fixes, copy changes, styling tweaks, or anything under roughly 30 lines. Ceremony on small work is how frameworks get deleted. When in doubt, just do the work.

## 1. Understand before proposing

Read the relevant existing code first. A plan that ignores what's already there produces duplicate implementations — the most common failure in a long-running vibe-coded project.

Then read `## Debt` in `docs/STATE.md` and pull out anything that touches the area you are about to plan. **This is the moment debt is cheap.** A stub you are about to build three tasks on top of costs one task to fix now and a rewrite later — and planning time is the only point where that trade is still visible. Fold what's relevant into the task list and say which entries you took.

Leave the rest alone. This is a readback, not a cleanup: turning a feature request into a debt-paydown plan the user didn't ask for is how the ceremony becomes the thing people delete.

## 2. Name the parts you should not be writing

Before listing tasks, mark any that are long-solved problems. Two kinds:

- **Logic:** dates and timezones, money, auth, crypto, parsing a file format, validation, retries.
- **Big pieces of interface or engine:** a calendar or date picker, a map, charts, a rich text
  editor, drag and drop, a video or audio player, a carousel, file upload, a game's physics,
  pathfinding or tweening. A hand-built calendar is weeks of fixing edge cases and restyling;
  a mature one has had those fixed by thousands of users already.

For each, name one free, open-source library in the plan, with its licence (MIT, BSD or
Apache-2.0 first), and say in one line why it fits. Prefer one that is widely used and still
maintained, and one the project's stack already uses if there is one. Never a paid library, and
never one that needs an account or an API key, unless the user agrees to it. Each becomes its own
"add <library>" task, not a "build" task. Deciding this at plan time is far cheaper than
discovering it halfway through an implementation.

## 3. Ask what you cannot decide - more when the request is short

Count the user's words first. **A short request**, a sentence or less like "add a booking page",
leaves most of the feature unsaid, and a user who writes little usually answers only what is
asked. Defaults you pick in silence are guesses about their project. So ask three questions
in the `AskUserQuestion` form, each with two to four short options and your default first,
marked as recommended:

- who uses it, and when
- what must happen for it to count as working - the one thing it must not get wrong
- what it looks like, or where it sits among what already exists
- what it keeps or remembers, if anything
- what it should **not** do in this first version

Skip any question the code, `docs/STATE.md` or `docs/PRD.md` already answers. Ask about what the
user sees and does, never about frameworks or file layout.

**When two ways to build it differ in what the user gets**, ask which way, as its own question:
two options in plain words, each with the time it takes and what it makes easier or harder later,
the one you recommend first. Saved data, accounts, payments, and a piece many pages use are the
usual cases: "keep it on this computer only (an hour; lost if they clear the browser)" against
"save it on a server (a day; works on every device)". A small feature has one sensible way; do
not invent a second. This is Feature Dev's design step, cut to two options a beginner can weigh.

**Agree what it must do.** Write two to six short lines that start "You can..." or "A shopper
can...", each one thing the user will be able to see or do when the feature is done, in their
words. Include what must be **refused** or **kept**, not only what is shown: in the sold-out
benchmark task, beginners got a "sold out" label that a shopper could still buy past. Mark
each line the user did not say with "(my guess)". Ask about them as one question in the form,
`multiSelect`, one option a line, header `Must work`: "Which of these must work? Tick every one
you want." More than four lines go in two questions. Skip this question for a request that
already lists what it must do. A line the user does not tick goes under **Not doing**; a line
they add through "Other" is agreed like the rest.

**Ask in rounds of up to four questions, and the ready question only once nothing is left to
ask.** While you still have questions, use every slot for them: no Ready? question in that
round, and the next round follows. The ready question, header exactly `Ready?` in English,
says you have nothing more to ask, sums the plan up in one line, and asks whether to start
building. First option "yes, start", second "not yet, I have more to say", in the user's
language. Only the user ends the questions, with that first option, or by typing "start
building". On any other answer Mellu.mate holds every change outside `docs/` and `.claude/`;
take what they said and ask about what it opened. If the form cannot be shown, ask in chat and,
once nothing is left, end with the same question in words.

**A detailed request** already answers most of that. Ask at most two questions, and only where
two readings lead to materially different builds. Pick sensible defaults for everything else and
state them.

## 4. Write the spec

Append to `docs/STATE.md` under `## Next` — not a separate file, so it stays where the next session will actually look:

```markdown
### <feature name>
**Goal:** <one sentence, in user terms>
**Must work:** (agreed <date>)
- <each line the user kept from the form, in their words>
**Not doing:** <explicit non-goals, so scope can't drift>

- [ ] <task 1 — a vertical slice that runs>
- [ ] <task 2>
- [ ] <task 3>
```

If `docs/FEATURES.md` exists, add the feature there too, as the panel "Your app" shows it: a
`## <feature name>` section in the user's words, one plain line on what it does, `- icon:`
with one emoji that shows it, and `- files:` and `- tests:` lines once you know them. A change to a feature that is already listed adds
nothing.

Rules for the task list:
- **Write it in the user's language and in their words.** The next session reads `## Now` and `## Next` back to them as its first lines. "Photos open full screen when tapped" is a task a beginner can follow; "lightbox modal in `gallery.js`" is not. Technical detail goes after a dash, if it is needed at all.
- Each task is a **vertical slice that runs when it's done** — not "write the model", "write the view", "wire it up".
- Three to six tasks. More means the feature needs splitting.
- If a task can't be verified, say how it will be checked by hand.
- Every **Must work** line belongs to one task. build-task turns each line into a test.

## 5. Stop

In Claude Code's plan mode, show the plan with ExitPlanMode instead: its yes is the ready question,
so do not ask that too. Once they approve, write the spec above into `docs/` before you build.

Otherwise, show the plan, then the form with only the ready question. **Do not start building in the same
turn** unless they pick its first option. The point of separating these is that the user gets
a cheap chance to say "no, not like that".
