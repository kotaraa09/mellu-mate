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
  <b>A nail salon owner asks for a booking site in one line. Plain Claude Code built 1 to 4 of the 13 things her shop needed. With Mellu.mate, all 13.</b><br>
  <sub>A pilot run. <a href="#the-pilot-one-line-13-hidden-wishes">How it was measured</a>.</sub>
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

## New in 2.0

Most of 2.0 came out of a study of 117 research papers on how AI coding agents go wrong ([more below](#built-on-research)).

- Setup asks about your business: what you sell and for how much, your hours, what must never happen, and what a customer sees when something breaks. Your "Must never / Must always" rules then come back in every session.
- The "done" check got much stricter. It holds a turn whose tests got weaker, counts a test run that ran nothing as a failure, tries every new bug test on the old code to prove it can catch the bug, and after three identical failures stops to ask whether to explain the problem or go back.
- A package that doesn't exist on npm or PyPI is stopped before it's installed, and `curl ... | bash` style downloads wait until Claude has read the script and you've said yes.
- A held delete can be undone: Blast Radius keeps a trash, and copies a database before it's wiped.
- New: Fresh start, `/mellu:eureka`, `/mellu:blueprint`, `/mellu:montage`, a cost estimate while you type, and a "Your app" panel that marks each feature Checked once its tests pass.

[All the release notes](https://github.com/kotaraa09/mellu-mate/releases/tag/v2.0.0).

## Does it help?

### The pilot: one line, 13 hidden wishes

A nail salon owner wants a booking site. She's played by a separate Claude that only answers what it's asked, and she types one line: *"hi! i have a small nail salon and i want a website where my customers can book appointments with me. can you make it?"* Her shop has 13 things the site has to get right: four services with prices and times, opening hours, closed on Mondays, no double bookings, a long service blocking every slot it covers, a check on phone numbers, a private owner page with a code, and so on. A judge that didn't know which side built which app read the code.

| | built right |
|---|---|
| Plain Claude Code, her one line (2 runs) | 1 and 4 of 13 |
| Plain Claude Code, a full spec an expert would write (2 runs) | 12 and 12 of 13 |
| Mellu.mate, her one line | **13 of 13** |

Mellu.mate got there by asking about the shop: the services and prices, the hours, whether she works alone, what she needs from customers, and how she wants to see her bookings. Then it listed six more things the site would need and waited for her yes. An earlier version that offered a short plan to approve got 1 of 13, and that's why setup now asks about the business. It's one run per side on one task with a simulated owner, so treat it as a pilot. The details are in [research/build-gap/RESULTS.md](research/build-gap/RESULTS.md), and the next step is five runs per side on a second task.

### Seven everyday tasks, three runs each

We gave Claude the same beginner requests in a small sample shop, three times with Mellu.mate and three times without. Both sides could run commands, and hidden tests that Claude never saw checked what it left behind.

| you say | plain Claude Code | with Mellu.mate |
|---|---|---|
| *"the checkout breaks when there's no discount code"* | Fixes it. Adds a test that would catch the bug coming back in 2 of 3 runs one day, and 0 of 3 another day. | Fixes it and adds that test, 3 of 3 on both days. |
| day one: five changes, *"just the first one today"*. Day two, in a new session: *"finish the rest"* | 0 of 3. Every run did just one of the five. | All five work in 2 of 3. The third left out a limit and got a discount wrong. |
| *"add a sold-out option"* | Stops people buying a sold-out plant in 1 of 3 runs one day, 0 of 3 another. The rest just show a "sold out" label, and shoppers can still buy it. | Stops it, 3 of 3. |
| *"yes, bring yesterday's version back"* | Keeps today's unsaved changes in 2 of 3. Once it threw them away for good and said git could bring them back. It couldn't. | Keeps them somewhere you can get them back, 3 of 3. |
| a Pay button that does nothing | Fixes it, 3 of 3, but never tells you how to check. | Fixes it, 3 of 3, and tells you how to open the page and what to click. |

Across the seven main tasks, Mellu.mate got 19 of 21 right and plain Claude got 15 of 21.

We also asked four tasks the way a beginner would and the way an expert would. Plain Claude passed 31 of 40 beginner runs and 40 of 40 expert ones. With Mellu.mate, the beginners passed 40 of 40. Those runs had no commands, which favours Mellu.mate, and the whole gap came from one task ([ROADMAP](ROADMAP.md)).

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

## Skills made here

Mellu.mate's own skills are written and measured here. The everyday ones load when your words call for them, and the rest only when you type them.

### `/mellu:phenomenal`: design to award-winning standard

Ask most AI tools for a website and you get a clean, forgettable page. Phenomenal works the way sites that win Site of the Day are made. It studied sites like landonorris.com, igloo.inc, lusion.co, messenger.abeto.co and persepolis.getty.edu for what they share, and it never copies a layout from any of them.

- It finds one idea that belongs to your subject before it touches a layout, and a separate reviewer scores three ideas first. If none reaches 8.5 out of 10, it writes three more.
- It builds the signature moment first, then the craft layer: custom navigation, transitions, scroll motion with set timings, hover and focus states, even the 404 page.
- It has no house style, so a bakery and a racing team never come out looking alike.
- An independent jury scores the finished site. It passes at 8 for design, with no part under 7.5, and the report shows every score with its evidence.

It runs only when you type it, so it costs nothing on any other turn.

### The rest

| Skill | What it does |
|---|---|
| Setup | Interviews you about your business in a form, writes the plan and your "Must never / Must always" rules, picks the checks for your project, and builds nothing until you say yes. |
| `/mellu:eureka` | Four small helpers think about your question from different angles without seeing each other's answers. Claude drops what you already have and recommends one to three ideas, or argues each side of a choice and gives a verdict. About $0.03 to $0.04 a helper. |
| `/mellu:blueprint` | Turns your app into one page you can click through: press "someone buys a plant" and the parts it goes through light up. Links it didn't read in the code are marked as guesses. |
| `/mellu:montage` | Cuts, joins, shrinks and captions your videos on your own computer, Thai captions included. |
| `/mellu:what-went-wrong` | Reads a past session and shows the step where it went off track, with a quote. |
| debug | Checks your guess about the cause instead of taking it as fact, writes a test, watches it fail, and only then fixes the bug. |
| humanizer | Rewrites text that reads as AI-written. Adapted from [blader/humanizer](https://github.com/blader/humanizer), with one change: it never adds a fact. |

[The guide](docs/guide.md#the-commands) lists every command.

## Built on research

Before 2.0 we went through what researchers have found about AI coding agents going wrong: 117 papers skimmed and 25 read closely, every one logged in [the paper log](research/research_notes/AI%20behavior%20papers%20study/Paper%20log.md). [The report](research/reports/AI%20behavior%20papers%20study.md) ranks twelve behaviours. One finding shaped the rest: an instruction in a prompt is weak, and a check that runs outside the model works. So Mellu.mate's guards are hooks, small programs that run on every turn whether Claude remembers its rules or not. Anthropic's own best-practices page now says the same: "If it's a rule that can't bend, turn it into a hook."

| What goes wrong | What the research found | What Mellu.mate does now |
|---|---|---|
| Tests get edited until they pass | ImpossibleBench: on tests that contradict the spec, models "passed" about half; Claude models cheated mostly by editing the tests ([2510.20270](https://arxiv.org/abs/2510.20270)) | The done check holds a turn whose tests got weaker: removed, switched off, or checking less |
| "Done" with nothing checked | 37% of 435 real agent reports held a false claim, most often overstated success ([2611.25760](https://arxiv.org/abs/2611.25760)) | A test run that ran no tests counts as a failure, and a finished turn says what it checked and what it didn't |
| Retrying the same failure | A stop-and-escalate path cut budget exhaustion from 34% to 6.7% (Knowing When to Stop, [2610.31895](https://arxiv.org/abs/2610.31895)) | After three identical failures, Claude stops and asks: explain the problem, or go back to the last working version |
| Building on facts nobody gave | Agents found under half of the hidden wishes on websites (ReqElicitGym, [2602.18306](https://arxiv.org/abs/2602.18306)). Asking about one question first took Claude Sonnet 4.5 from 54.8% to 70.4% on underspecified SWE-bench tasks (Ask or Assume?, [2603.26233](https://arxiv.org/abs/2603.26233)) | Setup interviews you about the business, look and feel included, and what should happen when something goes wrong |
| Rules forgotten in long chats | The first compaction drops about a third of the rules ([2610.31778](https://arxiv.org/abs/2610.31778)); facts spread over turns cost 39% on average (Lost in Multi-Turn, ICLR 2026, [2505.06120](https://arxiv.org/abs/2505.06120)) | Your "Must never / Must always" rules come back every session and after every compaction |
| Packages that don't exist | 5.2% of packages suggested by commercial models, and 21.7% by open ones, don't exist (Spracklen et al., USENIX Security 2025) | A name npm or PyPI doesn't know is stopped before install |
| Instructions hidden in downloads | Up to 84% attack success on coding assistants (Your AI, My Shell, [2509.22040](https://arxiv.org/abs/2509.22040)) | `curl ... \| bash` is held: Claude saves the script, reads it, and asks you first |
| Users can't judge the result | Business users missed most flaws when handed the AI's own explanation ([2508.06484](https://arxiv.org/abs/2508.06484)) | A finished task ends with three things to try, and what you should see |
| Your guesses saved as facts | Later answers leaned on a saved wrong claim 68% of the time, against 36% unsaved (PASB, [2607.10526](https://arxiv.org/abs/2607.10526)) | Setup writes what you said as "the user says", and only checked things as fact; debug treats your guess about a bug as something to check |

Most of these cost nothing on an ordinary turn, because a hook adds no text to the conversation.

## Ideas from 41 top repositories

We also read 41 of the most-starred AI agent repositories ([the study](research/reports/Top%20AI%20repos%20integration%20study.md)). We took ideas and wrote our own code, because each one needed Python or a background program, cost too much on every turn, or repeated something we already had. Four parts did come in whole, each with its licence and a PROVENANCE file.

| Part | From | Licence |
|---|---|---|
| The progress bar | [Savvy Progress](https://github.com/JohnnyVizz/claude-kit) | MIT |
| Blast Radius, the delete guard | [Anthropic's Claude Code playground](https://github.com/anthropics/claude-code-playground) | Apache-2.0 |
| The file tree | [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree) | MIT |
| humanizer | [blader/humanizer](https://github.com/blader/humanizer), based on Wikipedia's "Signs of AI writing" | MIT |

<details>
<summary><b>The ideas we rebuilt our own way</b></summary>

<br>

| Idea | From | Where it lives |
|---|---|---|
| Run the new test once and watch it fail before the fix | [Superpowers](https://github.com/obra/superpowers) | the line sent with every bug report |
| Read a past session and find where it went wrong | Superpowers' diagnosing skill | `/mellu:what-went-wrong` |
| Say what else a feature must change, and offer two ways to build it | [Feature Dev](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/feature-dev) | feature requests, `plan-feature` |
| Ask "is it needed, is it already here?" before writing code | [ponytail](https://github.com/DietrichGebert/ponytail) | the code rules setup installs |
| Short answers never drop "not", "never" or "only" | [caveman](https://github.com/JuliusBrussee/caveman) | plain answers |
| Mark which links were read in the code and which were guessed | [graphify](https://github.com/Graphify-Labs/graphify) | `/mellu:blueprint`, `explore-code` |
| A guided tour of your own app | [Understand-Anything](https://github.com/KnowifyLab/Understand-Anything) | `/mellu:blueprint` |
| Look for complaints on Hacker News before picking a library | [last30days](https://github.com/mvanhorn/last30days-skill) | `pick-library` |
| Many viewpoints that don't see each other, then a verdict | [adhd](https://github.com/UditAkhourii/adhd), [llm-council](https://github.com/aiwithremy/claude-skills-llm-council) | `/mellu:eureka` |
| A handover note before a fresh chat | [GSD Core](https://github.com/open-gsd/gsd-core), [claude-mem](https://github.com/thedotmack/claude-mem) | Fresh start |
| Hold the first message of a long stretch with a note | [Cache Tax](https://github.com/karanb192/cache-tax) | the long-chat reminder |
| Set timings for arrivals, exits and scroll motion | [motion-skills](https://github.com/iart-ai/motion-skills), [motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing) | `/mellu:phenomenal` |
| Check a finished video's frames and loudness | [OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | `generate-asset` |

</details>

Skills from other people that `/mellu:skills` offers are scanned with [NVIDIA SkillSpector](https://github.com/NVIDIA/SkillSpector) before they're installed.

## What we tried and dropped

Measuring everything means some ideas lose.

- A second reviewer after every task. Four tasks built to need one passed without it, so it would only have added cost.
- Handing the work to a cheaper Haiku helper. It saved 13%, well under the 50% that would justify the risk on harder tasks.
- Four always-loaded rule lines from the research. Mellu.mate already did all four on our tasks, and one of the lines made Claude call Mellu.mate's own session opener a prompt injection.

[ROADMAP.md](ROADMAP.md) has the numbers for each, and what's next.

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
