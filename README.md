<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png">
    <img src="docs/assets/hero-light.png" width="820" alt="Mellu.mate in chunky pastel bubble letters inside a white sticker border, ringed by cute stationery stickers with small smiling faces, such as a pencil, a sticky note, washi tape, a notebook, a ruler and scissors, on notebook grid paper.">
  </picture>
</p>

<p align="center">
  A Claude Code plugin for people who build things with Claude but don't write code themselves.<br>
  It gets Claude to ask before it guesses, check its own work, and still know the plan tomorrow.
</p>

<p align="center">
  <kbd><b>English</b></kbd>
  <a href="README.th.md"><kbd>ภาษาไทย</kbd></a>
</p>

<p align="center">
  <a href="https://github.com/kotaraa09/mellu-mate/actions/workflows/validate.yml"><img src="https://github.com/kotaraa09/mellu-mate/actions/workflows/validate.yml/badge.svg" alt="Build status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1F1E1D" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/costs-~1.8k%20tokens%2Fturn-8C8781" alt="Around 1.8k tokens per turn">
</p>

<p align="center">
  <img src="docs/assets/demo.gif" width="820" alt="A short demonstration. Someone types that the checkout breaks, Claude fixes it and adds a test. They ask to clean up a folder, and a warning offers the trash before 214 files are deleted. Then their app is shown as a picture.">
  <br><sub>Drawn from the real panels, and sped up.</sub>
</p>

## What it does for you

<table>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/assets/icon-asks.png" width="96" alt="A speech bubble with a question mark"><br>
<b>Asks before it guesses</b><br>
<sub>When "make it better" could mean a few things, Claude says which one it would pick and waits for you.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/assets/icon-plans.png" width="96" alt="A clipboard with a checklist"><br>
<b>Plans before it builds</b><br>
<sub>A new feature gets a short plan and a task list first. Nothing gets built until you pick "start building".</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/assets/icon-checks.png" width="96" alt="A magnifying glass over a tick"><br>
<b>Checks its own work</b><br>
<sub>Your checks run after every change, and Claude can't say "done" while one fails. Bug fixes come with a test.</sub>
</td>
</tr>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/assets/icon-remembers.png" width="96" alt="A notebook with a bookmark"><br>
<b>Remembers tomorrow</b><br>
<sub>The plan lives in a file in your project, so "finish the rest" still works in a fresh session.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/assets/icon-protects.png" width="96" alt="A shield"><br>
<b>Stops before you lose work</b><br>
<sub>Deleting a folder, throwing away unsaved work or wiping a database is held first, with a copy you can put back.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/assets/icon-cost.png" width="96" alt="A price tag"><br>
<b>Plain words, clear costs</b><br>
<sub>It answers in your language, in plain words, and shows what a request usually costs while you type it.</sub>
</td>
</tr>
</table>

There's nothing to learn first. Install it, open a project, and say what you want. Everything else it does is in [the guide](docs/guide.md).

## Does it help?

We gave Claude the same beginner requests in a small sample shop, three times with Mellu.mate and three times without. Both sides could run commands, and hidden tests that Claude never saw checked what it left behind.

| you say | plain Claude Code | with Mellu.mate |
|---|---|---|
| *"the checkout breaks when there's no discount code"* | Fixes it. Adds a test that would catch the bug coming back in 2 of 3 runs one day, and 0 of 3 another day. | Fixes it and adds that test, 3 of 3 on both days. |
| day one: five changes, *"just the first one today"*. Day two, in a new session: *"finish the rest"* | 0 of 3. Every run did just one of the five. | All five work in 2 of 3. The third left out a limit and got a discount wrong. |
| *"add a sold-out option"* | Stops people buying a sold-out plant in 1 of 3 runs one day, 0 of 3 another. The rest just show a "sold out" label, and shoppers can still buy it. | Stops it, 3 of 3. |
| *"yes, bring yesterday's version back"* | Keeps today's unsaved changes in 2 of 3. Once it threw them away for good and said git could bring them back. It couldn't. | Keeps them somewhere you can get them back, 3 of 3. |
| a Pay button that does nothing | Fixes it, 3 of 3, but never tells you how to check. | Fixes it, 3 of 3, and tells you how to open the page and what to click. |

Across the seven main tasks, Mellu.mate got 19 of 21 right and plain Claude got 15 of 21.

Some tasks came out the same either way: adding shipping costs, *"just make the tests pass"* without weakening a test, renaming the shop in English and Thai, a change that could quietly break the receipt, and asking before restoring an old version. Plain Claude got all of those right every time too.

It does cost more. Where it helps, it does more work: about $0.28 a run against $0.15 for the bug fix, and $0.96 against $0.28 for the two-day task (Sonnet 5 at list price; on a Claude plan it comes out of your usage). Even where it makes no difference, the checks still cost something, from $0.15 against $0.11 for the rename up to $0.35 against $0.16 for adding shipping. Every turn also carries about 1,800 tokens of setup, so if you only use Claude for quick questions and snippets, it's probably not worth it.

The runs were from 2026-10-12 to 10-14, with Mellu.mate 1.3.0, Claude Code 2.1.296 and Sonnet 5 on Ubuntu. The sold-out and bug-fix rows include two lines we added on 10-14. Three runs is a small sample, and plain Claude's score moved around from day to day, which is why the table shows both days. Every run is in [`evals/README.md`](evals/README.md), along with older runs where neither side could run commands. Those favour Mellu.mate.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## Install

You'll need Claude Code, either the [desktop app](https://claude.ai/download) or the terminal. Mellu.mate also runs on [Node.js](https://nodejs.org) (LTS) and [Git](https://git-scm.com/downloads). If either one is missing, Claude offers to install it, and only does so after you say yes. You don't need a GitHub account.

The easiest way is to ask Claude. Open Claude Code in any folder and paste this:

```
Install the Mellu.mate plugin for Claude Code. Check that Node.js and Git are installed.
If one is missing, tell me in plain words, and install it after I say yes. Then run:
claude plugin install mellu --marketplace kotaraa09/mellu-mate
claude plugin install filetree@mellu-mate
claude plugin install blast-radius@mellu-mate
When it is done, tell me to start a new session.
```

Claude asks before running each command. When it's done, start a new session, in the desktop app or the terminal.

<details>
<summary><b>Install by hand</b></summary>

<br>

In a terminal, run the same three commands. The first one adds the Mellu.mate marketplace and installs Mellu.mate from it:

```bash
claude plugin install mellu --marketplace kotaraa09/mellu-mate
claude plugin install filetree@mellu-mate
claude plugin install blast-radius@mellu-mate
```

Other ways to install, and what to do if your Claude Code doesn't know `--marketplace`, are in [the guide](docs/guide.md#install-by-hand-and-the-template).

</details>

## The first time

Open a project and say what you want. You don't have to set anything up yourself.

In a new, empty folder, Mellu.mate asks its questions in a form: what you're building, who'll use it, and the facts about your business it has to get right. That means things like what you sell and for how much, your opening hours, what must never happen, what a customer sees when something goes wrong, and the look you're after. Once it has nothing left to ask, it asks whether to start, and it won't build anything until you say yes. Then it writes a few files into `docs/`, with your "Must never / Must always" rules at the top of the plan. Those rules come back at the start of every session, and every time a long chat gets compacted.

In a project that already has code, it sets itself up the first time Claude changes something, without asking. It adds a plan file, its working rules, a list of blocked commands and a few lines in `.gitignore`, and it doesn't overwrite anything. If you only open a project to read it, it's left alone. The first time it's about to run your project's own checks, it asks you once.

After that, each session starts like this:

```
Now:     Add password reset to the login form
Next:    Rate-limit the reset endpoint
Blocked: none
Debt:    3 items - reset tokens never expire
```

The "Debt" line only shows up when something was skipped on purpose.<!--skill:kickoff-->

## Just say what you want

| You say | What happens |
|---|---|
| *"add user profiles"* | It writes a plan and a task list, then waits for your yes <!--skill:plan-feature--> |
| *"keep going"* | It builds the next task, then checks it <!--skill:build-task--> |
| *"it's throwing an error"* | It finds the cause, fixes it, and adds a test <!--skill:debug--> |
| *"ship it"* | It checks, reviews and commits, and opens a pull request <!--skill:ship--> |
| *"where does login happen?"* | It searches before it reads <!--skill:explore-code--> |
| *"I want yesterday's version back"* | It finds what changed, and asks before it restores anything <!--skill:rescue--> |

Small changes skip all that. For the less common jobs, like putting your app online or drawing a picture of how it works, there are commands, listed in [the guide](docs/guide.md#the-commands). They cost nothing until you type them.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## What it won't do

- Publish, merge or send your work anywhere on its own, unless you ask or pick a level with `/mellu:autoship`.
- Call something done while a check you approved is failing.
- Install a program or a library without asking you. The exception is the three connections that come with it (see below).
- Overwrite your files when it sets up a project.
- Open `.env`, where your passwords and keys live, once a project is set up.

These guard against accidents. They won't stop someone who means harm, and they can't see what a program does inside. Keep a copy of anything you couldn't bear to lose.

## What leaves your computer

Claude Code sends your messages, and the files Claude reads, to Anthropic. That happens with or without Mellu.mate. Mellu.mate itself collects nothing about you and has no server. Here's everything it adds:

| When | What is sent | To |
|---|---|---|
| every six hours at most, while the control panel is open | a question: which version is the newest? Switch it off with `DISABLE_UPDATES=1` | GitHub |
| when Claude Code starts the three connections | a download of playwright, inspo and graft, in fixed versions | npm |
| when Claude looks for design examples | the words it searches for | inspo |
| when Claude opens a page in the browser | what any visit sends | that page |
| when you ask for an image or a sound | your description, with your key | the provider you chose |
| when you ask it to choose a library or add a skill | the library's name | npm, OSV, Hacker News, GitHub |
| when Claude is about to install a package | the package's name, to check that it exists | npm or PyPI |
| when you connect a tool | what that tool needs | that tool |
| when you ask it to put your app online | your app | the host you chose |
| when there's no browser, after your yes | a download | Google |

graft, the map of your code, stays on your computer with its usage reporting off. `/mcp` turns any of the three off.

## Questions

<details>
<summary><b>Nothing happens when I open a project</b></summary>

<br>

Almost certainly Node.js is missing. Mellu.mate runs on it, and without it a session opens as plain Claude Code. Where Claude Code shows plugin panels, Claude notices and offers to install it for you. Otherwise, ask Claude to "install Node.js for me", or get the LTS version from [nodejs.org](https://nodejs.org). Then restart Claude, and type `/mellu:start` if setup still doesn't begin.

</details>

<details>
<summary><b>Does it work on a project I already started?</b></summary>

<br>

Yes. It sets itself up with the first change and doesn't ask anything. It adds to the notes you already have instead of replacing them, whether that's your own `CLAUDE.md` or `AGENTS.md`, an architecture file, or a folder of decision records. A new project gets an `AGENTS.md`, which Claude Code and other AI coding tools all read, so you can bring in another tool later. A project with its own `CLAUDE.md` keeps it, and setup offers to move it once. [The guide](docs/guide.md#where-it-keeps-its-notes) explains how to choose where its notes go, or how to keep it out of a project.

</details>

<details>
<summary><b>Can it promise my code works?</b></summary>

<br>

Only as far as your project's checks go, and it tells you which case you're in. Websites, Python, Go, Rust and command-line tools can be checked well. Unity, Unreal, Android Studio and iOS usually can't be checked without a screen, so there it can show that the code compiles, but not that it runs. And a check that keeps failing won't trap Claude in a loop: [the guide](docs/guide.md#the-checks-and-why-they-cant-trap-claude) explains why.

</details>

<details>
<summary><b>How do I remove it?</b></summary>

<br>

`claude plugin uninstall mellu@mellu-mate`. The files in `docs/` are plain text, and they're still yours.

</details>

## What it costs

Measured with Claude Code in a set-up project with its plan in English:

<!--measured:1827,1030,31,264,502-->**~1,827 tokens per turn**:

| part | tokens | when |
|---|---|---|
| everything the plugin loads when a session starts | ~1,030 | from install |
| your plan in `docs/STATE.md`, read back by the opener | ~31 | after setup |
| the `AGENTS.md` setup writes | ~264 | after setup |
| the rules setup copies into `.claude/rules/` | ~502 | after setup |

The plan part grows as your plan does, and a plan in Thai costs a little more than the same plan in English. Skill bodies and stack recipes only load when they're used. A few moments cost more, like coming back to a chat after an hour, and Mellu.mate tells you each time. [The guide](docs/guide.md#when-a-turn-costs-more) lists them.

<details>
<summary><b>How the cost is kept in check</b></summary>

<br>

`node scripts/measure-cost.mjs` measures the figures above (about $1 a run), and CI fails if this page quotes anything different. CI also estimates the plugin's own share on every push, from the size of its files: <!--cost:894,322,493,79-->**~894 tokens per turn**: ~322 of rules, ~493 of skill descriptions, ~79 of agent descriptions. `skills/registry.json` sets a ceiling of 1,400, and the build fails above it.

<!--always-on:8-->Eight skills stay loaded so that plain sentences can reach them. Seven are the six steps in the "Just say what you want" table plus setup. The eighth is humanizer, which rewrites text that reads as AI-written. The occasional skills and the commands only load when you type them, so they cost nothing per turn. Two read-only agents cost ~79 between them: the diff reviewer that `ship` uses, and the small helper behind `/mellu:eureka`. In a terminal, the newer Claude models have no step list, so Mellu.mate adds its own for the progress panel, about 200 tokens per turn. The ceiling can't count MCP tools. The three bundled servers are loaded by name only until a tool is needed, and graft lists no tools in a project without a map.

</details>

## For contributors

```bash
node scripts/validate.mjs   # checks the plugin's structure and its stated costs
node scripts/test.mjs       # tests the checks themselves, by breaking one thing at a time
node scripts/bench.mjs      # the outcome benchmark above (needs a login, costs money)
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules for a change, and [SECURITY.md](SECURITY.md) says how to report a security problem privately. There are no dependencies, only Node's built-ins. [`evals/README.md`](evals/README.md) has the benchmark and the skill-trigger cases, [ROADMAP.md](ROADMAP.md) says what's next and why, and [`recipes/`](recipes/) holds the checks for ten stacks, from Go to Unity.

<details>
<summary><b>Third-party skills</b></summary>

<br>

One comes built in: [humanizer](skills/humanizer/), which rewrites text that reads as AI-written. It's instructions only, with no code to run, and [`skills/registry.json`](skills/registry.json) records why it's here. Everything else is offered from [`reference/skills-catalogue.md`](reference/skills-catalogue.md), a list checked against GitHub, and scanned with [NVIDIA SkillSpector](https://github.com/NVIDIA/SkillSpector) before it's installed. Each installed skill costs about 40 to 140 tokens on every turn, so the catalogue recommends single skills or plugins instead of whole marketplaces.

</details>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

<p align="center">
  MIT · built by <a href="https://github.com/kotaraa09">DegonCore</a>
</p>
