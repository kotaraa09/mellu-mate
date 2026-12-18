---
name: kickoff
description: Set up a project for Mellu.mate with a short interview, then write its state file, checks and rules. Use when the session opener says to, or when the user asks to set up Mellu.mate or start a new project.
allowed-tools: Read, Write, Edit, Bash, Glob, Grep, AskUserQuestion
---

# Kickoff

Sets up the project so every later session starts oriented. Runs once.

**Tone:** most users here are beginners. Ask few questions at a time, in plain language, and make the obvious call yourself rather than presenting a menu. Never ask about anything you can detect. Every word you write reaches the user, so write no notes to yourself, such as "Next question: must-have", and write everything in the language the user writes in.

## 1. Decide the mode

- **Greenfield** — no source files. Interview, then scaffold.
- **Adopt** — source files already exist. Skip the scaffold. Detect everything you can, and ask only what the code cannot tell you (who it's for, what's next).

**In adopt mode, scan before you write anything.** If the session opener already sent
kickoff's scans, follow those and run nothing. Otherwise run
`node ${CLAUDE_PLUGIN_ROOT}/scripts/adopt-scan.mjs` and follow its report in steps 4 to 6. It
says where each file goes, which files exist and must only be added to, how to treat an
existing `CLAUDE.md` or `AGENTS.md`, and whether to write `.claude/easyclaude.json`. Where it
names a path, use it in place of the `docs/` path in this skill. Without it, setup put
planning notes on a project's public documentation site, started a second decision log beside
the real one, and replaced a `CLAUDE.md` that someone wrote on purpose. If it moved anything,
tell the user in one plain line where their project notes will live, and why.

**Check the tools.** The session opener sends a line that starts "Tools check:", and says there
what this computer is missing. If it sent none, the opener never ran, which almost always means
Node.js is not installed. Then run `node --version` and `git --version`. For each that fails, tell
the user in plain words what they lose, in their language, and offer to install it for them:

- Node.js runs Mellu.mate's memory between sessions and its checks after each change. Without it,
  neither happens. Windows: `winget install --id OpenJS.NodeJS.LTS -e`. Elsewhere: the LTS
  installer from https://nodejs.org.
- Git keeps the saved versions that "go back to yesterday" needs. Windows: `winget install --id
  Git.Git -e`. Mac: `xcode-select --install`. Linux: the system's package manager.

Run an install only after a clear yes. Then carry on with setup, and tell the user to reopen
Claude when it is done: the files it writes start working once the tool is installed.

## 2. Interview — in the question form, until the user says start

Ask with the `AskUserQuestion` form, not in chat. Each question gets two to four short
options, with your recommendation first and marked as recommended; the form adds "Other" for
anything else. Ask only what you cannot detect:

1. What are you building, in a sentence? *(skip it when their first message says)*
2. Who uses it?
3. The facts of their world that the app must get right. An expert's request spells these
   out and a beginner's does not, so ask until you could write the expert's request yourself.
   Ask about each that fits, with a likely answer as the recommended option:
   - **What it offers:** the things, services or items, with their prices, sizes or durations.
   - **When and where:** opening hours, closed days, deadlines, places, limits on amounts.
   - **What must never happen:** two people taking the same slot or item, a booking in the
     past, an order over the stock, a wrong phone number or email getting through.
   - **Who sees and changes what:** an owner or admin view, what customers must not see,
     how the owner gets in (a code or password), what the owner can edit or cancel.
   - **What must be kept:** what has to still be there tomorrow.
   - **When something goes wrong:** what a customer should see when a payment fails, the slot
     was just taken, or the internet drops, and who hears about it.
   - **How it looks and feels:** calm or lively, plain or playful, and a site or shop they like
     the look of. Skip it when there is no screen.
4. Is there anything else it absolutely must do to count as working? *(this and 3 become the
   first milestone)*
5. Only if greenfield and undetectable: what are you building it with? Recommend one.

Never offer a small plan for them to approve in place of question 3. A test on 2026-12-18:
for a nail salon's booking site, kickoff asked who uses it and what it must do, offered "pick
a service, pick a time, leave your name", the owner said yes, and the site got 1 of her 13
wishes, with made-up services and prices. When Claude asked her about services, prices and
opening hours instead, one answer gave about 10 of the 13.

Do not ask about architecture, testing philosophy, or deployment. Decide those and record them in `docs/DECISIONS.md`.

**Write what they told you as what they told you.** In every file setup writes, a claim from
the user that you have not checked, such as "the old page gets no visitors" or "the server is
already set up", reads "The user says ...". Write as fact only what you checked yourself, in
the code or by running something. A later session cannot tell a guess from a fact otherwise.

**The first form also asks about plain answers:** should your answers be short and in plain
words, without file names or code terms? Options "Yes" (recommended) and "No", with "Yes"
first. They can switch it later with `/mellu:plain`. Plain answers are on unless they pick
"No": most people here do not read code. Write the setting as soon as they answer, as step 6
says, so the rest of setup is already in plain words. It works from the next message. A
user who tested 1.1.2 went through all of setup in technical words: the offer was one easy
line to miss, and the setting came only at the end.

**The first form that knows what kind of project this is asks about skills.** Usually that
is the first form, since their first message says what they are building. Pick the skills as
step 7 says, and ask one question with `multiSelect`: one option for each pick, named, with
what it adds and its cost on every turn in tokens in the description, and a last option for
none. Leave it out when no entry fits. A user in testing never heard this offer: it sat at the
end of setup, and setup ran straight into building.

In adopt mode with nothing to ask, the form holds only these and the ready question.

**Ask in rounds of up to four questions, and the ready question only once nothing is left to
ask.** While you still have questions, use every slot of the form for them: no Ready?
question in that round, and the next round follows by itself. In the first form, one
question's description says once that the user can type "start building" at any time to skip
the rest. A user in testing could not tell whether Claude had more to ask, picked "sure" on a
ready question at the end of a round, and the build started with questions still open.

The ready question has the header exactly `Ready?`, in English, whatever language the rest is
in. It says you have nothing more to ask, sums the plan up in one line, and asks whether to set
the project up and start building. The first option means "yes, start" and the second "not
yet, I have more to say", both in the user's language. In the first option's description, say
that Claude Code will then ask a few times to save settings files, which hold the working
rules, the safety blocks and the list of checks, and that yes is safe.

You never decide that the questions are over. The user does, with that first option. Until
then Mellu.mate holds every change outside `docs/` and `.claude/`, and every command that
creates or installs a project. When they pick "not yet" or write their own answer, take what
they said, and ask about what it opened, ending with the ready question again once nothing is
left. A user in testing answered for three rounds and more, still thought the plan was
unclear, and Claude started building anyway because it judged it had enough.

If the form cannot be shown, ask the same questions in chat, one message at a time, and once
nothing is left to ask, end with the ready question in words. A short typed "start building"
or "go ahead" opens the gate as the first option does.

## 3. Detect the stack

Look for markers before asking anything:

`package.json` · `next.config.*` · `vite.config.*` · `index.html` *(with no `package.json` — a plain static site)* · `pyproject.toml` · `requirements.txt` · `go.mod` · `Cargo.toml` · `build.gradle*` · `pom.xml` · `*.csproj` · `Package.swift` · `pubspec.yaml` · `Gemfile` · `composer.json` · `CMakeLists.txt` · `*.sln` · `ProjectSettings/` *(Unity)*

Every marker a shipped recipe detects on is in that list, and CI checks that it stays that way. `index.html` and `vite.config.*` were missing, so a plain website and a Vite project both fell through to "write a new recipe" past a finished one sitting in the folder.

Then read the matching recipe from `${CLAUDE_PLUGIN_ROOT}/recipes/`. If none matches, use `${CLAUDE_PLUGIN_ROOT}/recipes/README.md` to write a new one and tell the user it can be contributed back.

**In adopt mode, look for more than one app.** Unless the opener already sent the list, run `node ${CLAUDE_PLUGIN_ROOT}/scripts/find-apps.mjs`.
If it lists apps, follow it: a recipe for each app, and that app's steps in step 4 with `"dir"`
set to its folder. Tell the user in one plain line which apps you found. Markers at the root
alone missed a front end and a back end side by side, and one root `npm test` checked
whichever app it happened to reach.

## 4. Establish the verify contract — the important step

Every project needs one command per check that exits non-zero on failure. Write `.claude/verify.json`:

```json
{
  "steps": [
    { "name": "typecheck", "cmd": "npx tsc --noEmit" },
    { "name": "test",      "cmd": "npm test", "tier": "full" }
  ]
}
```

Rules:
- **Run every step once before writing the file.** A verify contract that has never passed is worse than none — it teaches the gate to be ignored.
- **Time each step while you run it, and set `"tier": "full"` on anything slower than about 30 seconds.** Untagged steps are `fast` and run at the end of every turn; `full` steps run when a task is finished and when shipping. You have just measured these commands, so tier them on what you observed rather than on what you assume — a two-second typecheck belongs in the per-turn gate and a four-minute browser suite does not. If everything is quick, tag nothing; a single-tier contract is the stricter arrangement and there is no reason to give that up.
- **A Vitest or Jest test step gets a `"related"` command**, which runs after each change in place of `"cmd"`, on only the tests that use the changed files. The whole `"cmd"` still runs when a task is finished and at ship, and after any change Mellu.mate cannot narrow safely, such as a config file or `package.json`. Vitest: `"related": "npx vitest related --run --passWithNoTests {files}"`. Jest: `"related": "npx jest --findRelatedTests --passWithNoTests {files}"`. pytest cannot find related tests itself, so Mellu.mate follows the imports and puts the test files in `{tests}`: `"related": "python -m pytest -q {tests}"`, with the interpreter the project already uses. With it, the test step stays `fast` however many tests the project grows; tier `full` only what cannot be narrowed: a build, a browser test. On a 200-feature sample, the wait after a one-file change fell from 49 seconds to 8 with Vitest, and from 45 to under 2 with pytest. Run the related command once on one source file before writing it, as for every step; for pytest, run it on one test file.
- **Approve the contract once it is written.** Tell the user in one line which commands will run after each change, then run `node ${CLAUDE_PLUGIN_ROOT}/scripts/verify.mjs --trust`. Mellu.mate runs no command from this file until it is approved on this computer, because a repository can ship one. They said yes to setup and you chose these commands, so approve the ones you wrote; a contract that came with the code waits for the user's own yes.
- If a step can't run because the toolchain is missing, say so plainly, tell the user exactly what to install, and omit that step. Do not invent a step you couldn't execute.
- **Be honest about weak verification.** GUI-centric stacks (Unity, Unreal, Android Studio, iOS) often can't be verified headlessly. If so, write what you can (a compile step at minimum), and tell the user in one line: *"On this stack I can verify it compiles, but not that it works — you'll need to run it yourself."* Never imply a guarantee you can't deliver.

## 5. Wire the gate — writing step 4 already did it

The plugin's Stop hook runs `.claude/verify.json` itself, so there is nothing further to wire.
**Do not add a Stop hook to the project's `.claude/settings.json`** — a second one would run the
same commands twice, and slow gates are the ones people delete.

Say in one line what the gate now covers, and be exact about it. A contract that is only a
typecheck catches type errors and nothing else; it does not prove the thing works. That gap is
the honest argument for `/mellu:write-tests`, which widens the contract — not a promise the
gate already keeps. Mention it once and don't push it.

Add the guardrails from `${CLAUDE_PLUGIN_ROOT}/rules/permissions.json` into `permissions.deny`.

`permissions.deny` stops *you* reading `.env`; it does nothing about git. So make sure
`.gitignore` covers these three, adding them if the file is missing or short:

```
.env
.env.*
!.env.example
.claude/autoship.json
.claude/cheap-session
```

The last two are per-person authorisation — one lets a session push on that person's behalf,
the other lowers the standard of every turn. Committing either hands one person's choice to
everyone who clones the repo.

## 6. Write the files

Copy `${CLAUDE_PLUGIN_ROOT}/rules/*.md` into `.claude/rules/`, then create:

- `AGENTS.md` — Claude Code reads it by itself, and so do other AI coding tools, so the user can bring one in later. Run `claude --version` first: below 2.1.277, Claude Code reads only `CLAUDE.md`, so write that name instead and tell the user in one line that updating Claude Code lets other AI tools share the file. Never write a `CLAUDE.md` or `CLAUDE.local.md` beside an `AGENTS.md`: either one makes Claude skip it. **Five lines at most**, because it loads on every turn of every session: a title, one line on what this is and who it is for, one line naming the language the user writes in (replies and `docs/STATE.md` use it), and one line on the stack and how to run or preview it. Write it in English whatever the user writes in: only Claude reads it, and English takes the fewest tokens. No list of files and no pointer to the rules: `docs/` is easy to find, and `.claude/rules/` loads without one. Measured, a 30-line version cost ~490 tokens on every turn. In adopt mode, the scan says which file to add to, and whether to offer the move to `AGENTS.md`.
- `docs/PRD.md` — the interview answers. One page.
- `docs/ARCHITECTURE.md` — stack and where things live.
- `docs/DECISIONS.md` — seed with the choices you made for them, each with a one-line reason.
- `docs/STATE.md` — from the template below. Fill its **Must never / Must always** block from
  question 3: at most three lines each, in the user's words, only what they said or picked. Keep
  the heading exactly as written, in English, whatever language the rest is in: every session
  finds the block by that name. In adopt mode the code cannot tell you these, so ask what must
  never happen and what must always hold; add the block to an existing plan file rather than
  replacing anything, and leave it out if they have nothing to add.
- `design/tokens.md` — colors, type scale, spacing, radii. Only if the project has a UI.
- `.claude/settings.local.json` with `{ "outputStyle": "mellu:plain" }` — unless they said
  no to plain answers, and right after the first form rather than here. Keep any other key the
  file has. Add `.claude/settings.local.json` to `.gitignore`: it is one person's choice.

If git works and the folder is not a git repository yet, run `git init`: without history there
is no version to go back to. In greenfield, when git has a name and email, also commit what setup
wrote as the first saved version, once `git status` shows no installed packages and no `.env`. In adopt mode, commit nothing: their folder may hold files
that do not belong in history. Say it in one plain line at the close.

`docs/STATE.md` starts as:

```markdown
# State
<!-- Every session opens by reading Now, Next, Blocked and Debt back to the user. Write
     entries in the language the user writes in, and in their words: what they will see
     or be able to do. File names and technical terms go after a dash, if at all. -->

## Must never / Must always
<!-- The rules of the user's world, from setup. Every change keeps them. -->
- Must never: <such as two bookings for one time slot>
- Must always: <such as a confirmation the customer can keep>

## Now
(nothing in progress)

## Next
- [ ] <first milestone from questions 3 and 4, split into 3-5 tasks>

## Blocked
none

## Debt
<!-- Deliberately skipped work, specific enough to act on later. Read back at plan
     time: anything here touching the area being planned becomes a candidate task. -->

## Done
<!-- The ten most recent. Older entries move to docs/CHANGELOG.md, newest first -
     never deleted, just moved. This file is read at the start of every session. -->
```

Keep those comments. The one under **Must never / Must always** tells every later session the
block is binding. The one under the title is what keeps the opener readable to the person it is read to. The ones under Debt and Done are the only thing stopping the file that every session reads first from growing without bound. The next session has no other way to know these rules.

## 7. Close

Three lines: what you set up, what the verify command is, and the single next action. Then stop — do not start building unless asked.

If the project obviously wants a browser or live library docs, mention in **one line** that `/mellu:connect` wires those up from an API-key form — then drop it. It is an advanced option, not part of setup, and a project works fine with none.

Mellu.mate ships no always-on design skill (`/mellu:phenomenal` runs only when typed), no game skill, and no deep security or testing skill,
because bundling one picks it for every project that installs it. You know what this project
is now, so pick for the user instead of sending them to a list. Read
`reference/skills-catalogue.md` under `${CLAUDE_PLUGIN_ROOT}`, and choose **at most two** entries
that fit what they told you and what you detected: the engine's own plugin for a game, a design
pick for a website or app, a testing pick when the verify contract is weak. Never a design skill
for a game.

Step 2 asks this in the form. Only if no form asked it, offer them in the closing message,
after the three lines: each by name, what it adds in one plain line, and what it costs on
every turn from then on, as a number of tokens. Use the
catalogue's measured figure. Where it has none, work it out at 40 to 140 tokens a skill. "A little" is not a
cost: in testing it was the word two replies of three used, and nobody can compare it. Ask one yes-or-no question. On a
yes, or for each skill picked in the form, follow steps 5 and 6 of `commands/skills.md` under `${CLAUDE_PLUGIN_ROOT}`: scan, then
install. Install nothing without that yes, and nothing they did not pick. If no entry fits, say
nothing about skills.

A user who installs fifty skills pays more per turn than this whole framework, so the cost is
said before the choice, not after the bill.
