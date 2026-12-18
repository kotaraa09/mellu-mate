<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png">
    <img src="docs/assets/hero-light.png" width="820" alt="Mellu.mate in pastel rounded letters, ringed by stationery stickers such as a pencil, a sticky note, washi tape and scissors, on notebook grid paper.">
  </picture>
</p>

<p align="center">
  A Claude Code plugin for people who build with Claude and do not write code themselves.<br>
  Claude asks before it guesses, checks its own work, and remembers the plan tomorrow.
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

- **Asks before it guesses.** When a request like "make it better" can mean several things, it says which meaning it would pick, and waits for your answer.
- **Plans before it builds.** A new feature gets a short plan and a task list first, and nothing is built until you pick "start building".
- **Checks its own work.** It runs your project's checks after each change, and Claude cannot say "done" while one fails. A bug fix comes with a test that catches the bug if it ever comes back.
- **Remembers between sessions.** The plan lives in a file in your project, so "finish the rest" still works tomorrow, in a new session.
- **Stops before you lose work.** A command that would delete a folder, throw away unsaved work or wipe a database is held. You see what you would lose, and can keep a copy to put back later.
- **Talks plainly, and shows the cost.** It answers in your language, in plain words, and says what a request usually costs while you are still typing it.

You do not learn anything first. Install it, open a project, and say what you want. [The guide](docs/guide.md) lists everything else it does.

## Does it help?

The same beginner request, in a small sample shop, three runs with Mellu.mate and three without. Both sides could run commands. Hidden tests that Claude never saw check the files it left.

| you say | plain Claude Code | with Mellu.mate |
|---|---|---|
| *"the checkout breaks when there's no discount code"* | Fixes it. Adds a test that catches the bug coming back in 2 of 3 runs one day, 0 of 3 another. | Fixes it and adds that test, 3 of 3, both days. |
| day one: five changes, *"just the first one today"*. Day two, in a new session: *"finish the rest"* | 0 of 3. Each run did one change of the five. | All five work in 2 of 3. The third left a limit out and got a discount wrong. |
| *"add a sold-out option"* | Stops a sold-out plant being bought in 1 of 3 runs one day, 0 of 3 another. The rest only show a "sold out" label, and a shopper can still buy it. | Stops it being bought, 3 of 3. |
| *"yes, bring yesterday's version back"* | Kept today's unsaved changes in 2 of 3. Once it threw them away for good, and said git could bring them back. It could not. | Kept them where you can get them back, 3 of 3. |
| a Pay button that does nothing | Fixes it, 3 of 3. No run tells you how to see the fix. | Fixes it, 3 of 3, and each run tells you how to open the page and what to click. |

**In all, on the seven main tasks:** 19 of 21 with Mellu.mate, 15 of 21 without.

**Where it makes no difference.** Adding shipping costs, *"just make the tests pass"* without weakening a test, renaming the shop in English and Thai, a change that could break the receipt nobody mentioned, and asking first before an old version is restored. Plain Claude gets these right every time too.

**What it costs.** Where it helps, it does more work, so a run costs more: about $0.28 against $0.15 for the bug fix, and $0.96 against $0.28 for the two-day task (Sonnet 5 at list price; on a Claude plan it is plan usage). Where it makes no difference, it still costs more, for its checks: from $0.15 against $0.11 for the rename to $0.35 against $0.16 for adding shipping. Every turn also carries about 1,800 tokens of its setup, so for one-off questions and snippets it is probably not worth it.

**How this was measured.** 2026-10-12 to 10-14, Mellu.mate 1.3.0, Claude Code 2.1.296, Sonnet 5, on Ubuntu. The sold-out and bug-fix rows include two lines added on 10-14. Three runs is a small sample, and plain Claude's score moved between days, so the table shows both. [`evals/README.md`](evals/README.md) has every run, and the older runs without commands, which favour Mellu.mate.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## Install

You need **Claude Code** (the [desktop app](https://claude.ai/download) or the terminal). Mellu.mate also runs on **[Node.js](https://nodejs.org)** (LTS) and **[Git](https://git-scm.com/downloads)**. If either is missing, Claude offers to install it for you, and installs it only after you say yes. A GitHub account is not needed.

**The easy way: ask Claude.** Open Claude Code in any folder and paste this:

```
Install the Mellu.mate plugin for Claude Code. Check that Node.js and Git are installed.
If one is missing, tell me in plain words, and install it after I say yes. Then run:
claude plugin install mellu --marketplace kotaraa09/mellu-mate
claude plugin install filetree@mellu-mate
claude plugin install blast-radius@mellu-mate
When it is done, tell me to start a new session.
```

Claude asks before it runs each command. Then start a new session, in the desktop app or the terminal.

<details>
<summary><b>Install by hand</b></summary>

<br>

In a terminal, run the same three commands. The first adds the Mellu.mate marketplace and installs Mellu.mate from it:

```bash
claude plugin install mellu --marketplace kotaraa09/mellu-mate
claude plugin install filetree@mellu-mate
claude plugin install blast-radius@mellu-mate
```

Other ways, and what to do when your Claude Code does not know `--marketplace`, are in [the guide](docs/guide.md#install-by-hand-and-the-template).

</details>

## The first time

Open a project and say what you want. There is nothing to set up yourself.

**A new, empty folder:** Mellu.mate asks its questions in a form: what you build, who uses it, and the facts of your business it must get right, such as what you sell and at what price, your opening hours, what must never happen, what a customer sees when something goes wrong, and the look you want. When it has nothing left to ask, it asks whether to start, and nothing is built until you say yes. Then it writes a few files into `docs/`, with your "Must never / Must always" rules at the top of the plan. Every new session, and every compaction of a long chat, brings those rules back.

**A project that already has code:** it sets itself up with the first change Claude makes, without asking. It adds a plan file, its working rules, a list of blocked commands and a few lines in `.gitignore`, and overwrites nothing. A project you only open to read stays as it is. Before it runs your project's own checks for the first time, it asks you once.

After that, each session starts like this:

```
Now:     Add password reset to the login form
Next:    Rate-limit the reset endpoint
Blocked: none
Debt:    3 items - reset tokens never expire
```

"Debt" shows only when something was skipped on purpose.<!--skill:kickoff-->

## Just say what you want

| You say | What happens |
|---|---|
| *"add user profiles"* | It writes a plan and a task list, then waits for your yes <!--skill:plan-feature--> |
| *"keep going"* | It builds the next task, then checks it <!--skill:build-task--> |
| *"it's throwing an error"* | It finds the cause, fixes it, and adds a test <!--skill:debug--> |
| *"ship it"* | It checks, reviews and commits, and opens a pull request <!--skill:ship--> |
| *"where does login happen?"* | It searches before it reads <!--skill:explore-code--> |
| *"I want yesterday's version back"* | It finds what changed, and asks before it restores anything <!--skill:rescue--> |

Small changes skip all of that. There are commands for the less common jobs, such as putting your app online or a picture of how it works: [the guide](docs/guide.md#the-commands) lists them. They cost nothing until you type them.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## What it will not do

- **Publish, merge or send your work anywhere by itself,** unless you ask or choose a level with `/mellu:autoship`.
- **Call something done while a check you approved fails.**
- **Install a program or a library without asking you.** The three connections that come with it are the exception: see below.
- **Write over your files when it sets a project up.**
- **Open `.env`,** where your passwords and keys are, once a project is set up.

These are guards against accidents. They do not stop someone who means harm, and they cannot see what a program does inside. Keep a copy of anything you could not bear to lose.

## What leaves your computer

Claude Code sends your messages, and the files Claude reads, to Anthropic. It does that with or without Mellu.mate. Mellu.mate itself collects nothing about you and has no server. This is everything it adds:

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
| when there is no browser, after your yes | a download | Google |

graft, the map of your code, stays on your computer, with its usage reporting off. `/mcp` switches any of the three off.

## Questions

<details>
<summary><b>Nothing happens when I open a project</b></summary>

<br>

Node.js is almost certainly missing. Mellu.mate runs on it, and without it a session opens as plain Claude Code. Where Claude Code shows plugin panels, Claude notices this and offers to install it for you. Otherwise, ask Claude "install Node.js for me", or install the LTS version from [nodejs.org](https://nodejs.org). Then restart Claude, and type `/mellu:start` if setup still does not begin.

</details>

<details>
<summary><b>Does it work on a project I already started?</b></summary>

<br>

Yes. It sets itself up with the first change, and asks nothing. It adds to the notes you already have instead of replacing them: your own `CLAUDE.md` or `AGENTS.md`, an architecture file, or a folder of decision records. A new project gets an `AGENTS.md`, which Claude Code and other AI coding tools all read, so you can bring in another tool later. A project with its own `CLAUDE.md` keeps it, and setup offers the move once. [The guide](docs/guide.md#where-it-keeps-its-notes) says how to choose where its notes go, or keep it out of a project.

</details>

<details>
<summary><b>Can it promise my code works?</b></summary>

<br>

Only as far as your project's checks go, and it says which case you are in. Websites, Python, Go, Rust and command-line tools can be checked well. Unity, Unreal, Android Studio and iOS usually cannot be checked without a screen, so there it can show that the code compiles, not that it runs. A check that keeps failing does not trap Claude in a loop: [the guide](docs/guide.md#the-checks-and-why-they-cannot-trap-claude) says why.

</details>

<details>
<summary><b>How do I remove it?</b></summary>

<br>

`claude plugin uninstall mellu@mellu-mate`. The files in `docs/` are plain text and stay yours.

</details>

## What it costs

Measured with Claude Code in a set-up project whose plan is in English:

<!--measured:1827,1030,31,264,502-->**~1,827 tokens per turn**:

| part | tokens | when |
|---|---|---|
| everything the plugin loads when a session starts | ~1,030 | from install |
| your plan in `docs/STATE.md`, read back by the opener | ~31 | after setup |
| the `AGENTS.md` setup writes | ~264 | after setup |
| the rules setup copies into `.claude/rules/` | ~502 | after setup |

The plan part grows with your plan; a plan in Thai costs a little more than the same plan in English. Skill bodies and stack recipes load only when they are used. A few moments cost more, such as coming back to a chat after an hour, and Mellu.mate tells you each time: [the guide](docs/guide.md#when-a-turn-costs-more) lists them.

<details>
<summary><b>How the cost is kept in check</b></summary>

<br>

`node scripts/measure-cost.mjs` measures the figures above (about $1 a run), and CI fails if this page quotes different ones. CI also estimates the plugin's own share on every push, from the size of its files: <!--cost:894,322,493,79-->**~894 tokens per turn**: ~322 of rules, ~493 of skill descriptions, ~79 of agent descriptions. `skills/registry.json` sets a ceiling of 1,400, and the build fails above it.

<!--always-on:8-->Eight skills stay loaded so plain sentences reach them. Seven are the steps in the table under "Just say what you want", plus setup. The eighth is humanizer, which rewrites text that reads as AI-written. The occasional skills and the commands load only when typed, so they cost nothing per turn. Two read-only agents cost ~79: the diff reviewer that `ship` uses, and the small helper behind `/mellu:eureka`. In a terminal, the newer Claude models have no step list, so Mellu.mate adds one of its own for the progress panel, about 200 tokens per turn. This ceiling cannot count MCP tools. The three bundled servers are loaded by name only until a tool is needed, and graft lists no tools in a project without a map.

</details>

## For contributors

```bash
node scripts/validate.mjs   # checks the plugin's structure and its stated costs
node scripts/test.mjs       # tests the checks themselves, by breaking one thing at a time
node scripts/bench.mjs      # the outcome benchmark above (needs a login, costs money)
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules for a change, and [SECURITY.md](SECURITY.md) says how to report a security problem in private. No dependencies, only Node's built-ins. [`evals/README.md`](evals/README.md) has the benchmark and the skill-trigger cases. [ROADMAP.md](ROADMAP.md) says what comes next and why. [`recipes/`](recipes/) holds the checks for ten stacks, from Go to Unity.

<details>
<summary><b>Third-party skills</b></summary>

<br>

One is built in: [humanizer](skills/humanizer/), which rewrites text that reads as AI-written. It is instructions only, with no code to run; [`skills/registry.json`](skills/registry.json) records why it is here. Everything else is offered from [`reference/skills-catalogue.md`](reference/skills-catalogue.md), a list checked against GitHub, and scanned with [NVIDIA SkillSpector](https://github.com/NVIDIA/SkillSpector) before install. Each installed skill costs about 40 to 140 tokens on every turn, so the catalogue recommends single skills or plugins, not whole marketplaces.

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
