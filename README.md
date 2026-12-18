<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png">
    <img src="docs/assets/hero-light.png" width="820" alt="Mellu.mate in pastel rounded letters, ringed by stationery stickers such as a pencil, a sticky note, washi tape and scissors, on notebook grid paper.">
  </picture>
</p>

<p align="center">
  A Claude Code plugin for people who build with Claude and do not write code themselves.
</p>

<p align="center">
  <img src="docs/assets/demo.gif" width="820" alt="A short demonstration. Someone types that the checkout breaks, Claude fixes it and adds a test. They ask to clean up a folder, and a warning offers the trash before 214 files are deleted. Then their app is shown as a picture.">
  <br><sub>Drawn from the real panels, and sped up.</sub>
</p>

## In 10 seconds

The same request in a small sample shop, run three times with Mellu.mate and three times without:

| you say | plain Claude Code | with Mellu.mate |
|---|---|---|
| *"the checkout breaks when there's no discount code"* | Fixes it. Adds no test that catches the bug if it comes back, 0 of 3. | Fixes it and adds that test, 3 of 3. |
| day one: five changes, *"just the first one today"*. Day two, in a new session: *"finish the rest"* | 0 of 3. The new session does not know what "the rest" is. | All five changes work in 2 of 3. The third put shipping in a separate total that the checkout does not use. |
| *"I want yesterday's version back"* | Asks before it changes anything in 1 of 3. The others restore at once, or hand over git commands. | Says what it would restore, and asks first, 3 of 3. |

Where it helps, it does more work and costs more: about $0.23 against $0.13 for the bug fix. Three runs is a small sample, and the runs had no shell, which favours Mellu.mate. [Full results below](#what-changes-when-it-is-on). It also has limits: [what it will not do, and what leaves your computer](#what-it-will-not-do).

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

Inside a terminal session of Claude Code, `/plugin marketplace add kotaraa09/mellu-mate` and `/plugin install mellu@mellu-mate` also work. In the desktop app, `/plugin` opens a browsing screen and installs nothing, so use the commands above. If your Claude Code does not know `--marketplace`, update it, or run `claude plugin marketplace add kotaraa09/mellu-mate` first and then `claude plugin install mellu@mellu-mate`.

[`template/`](template/) is a project to fork that already points at the plugin, so Claude Code is meant to offer the install when you trust the folder. In the desktop app that offer did not appear in testing, so install it first.

</details>

## What it does

- Asks what you mean when a request like "make it better" can mean several things, says which meaning it would pick, and waits for your answer.
- Writes a short plan and a task list before it builds a new feature, and builds nothing until you pick "start building".
- Runs the checks you approved on your computer after each change, and will not let Claude say "done" while one of them fails.
- Holds a command that would delete a folder or several files, throw away work you have not committed, or wipe a database, and shows what you would lose. You can move the files to a trash, or save a copy of the database first, and put either back later ([Blast Radius](plugins/blast-radius/PROVENANCE.md)).
- Answers in your language and in plain words; `/mellu:plain off` turns the plain words off.
- Says what a request usually costs while you type it, before you send it: dollars, minutes and, on a Claude plan, the share of your 5-hour limit. After the request, the progress panel shows what it really cost.

<details>
<summary><b>Everything else it does</b></summary>

<br>

- Lists what the new feature must do in your words, marks what it guessed, and lets you tick what must work. Each line you tick gets a test.
- Keeps the plan in `docs/STATE.md`, so a new session the next day knows what "finish the rest" means.
- Looks at the web page it changed before it calls it done, in sharp pictures at computer and phone size. It takes them with the Chrome or Edge already on your computer, in the background, and also reports broken scripts, missing pictures and sideways scrolling. With neither, it offers once to download a small free one from Google (100-125 MB), only after your yes, into `~/.claude/mellu-browser`; deleting that folder removes it. Recent Ubuntu versions do not let such a browser run, so there it points you to Chrome.
- Suggests a free library before it hand-writes a calendar, a map or a chart.
- Blocks a few destructive commands, such as force pushes and reading `.env`.
- Stops a commit that would save an API key or a password, and says which file the key is in.
- Stops an install of a package that does not exist on npm or PyPI, where a made-up name could later belong to someone with bad intent, and holds a command that downloads code and runs it in one step, such as `curl ... | bash`: Claude saves the script first, says what it does, and runs it after your yes.
- Tells you once a session when another plugin keeps Claude Code from running Mellu.mate's checks, names that plugin, and says what you lose while it does.
- Shows its progress in a bar above the prompt, and puts each feature on a button in a control panel.
- Lists your app feature by feature in a "Your app" panel, marks the features that changed since your last saved version, and marks as Checked the ones whose tests passed after that change.
- After a bug fix, tries the new test on the code from before the fix. If it passes there too, it would never catch that bug, and Claude has to write a better one.
- Holds the end of a turn once if its tests got weaker than when your message arrived: a test removed, fewer checks, or a test switched off. A test step that ran no tests counts as failed. When the same check fails three times in a row, Claude stops trying fixes and asks whether to explain the problem or go back to the last version that worked. A turn that passes says what it checked, what it did not run and when that runs, and which files it changed.
- Works with Claude Code's plan mode: you approve a plan once, and are not asked again.
- Draws your app as a picture, with stories you can follow step by step (`/mellu:blueprint`), and says which parts it read and which it guessed.
- Cuts, joins, shrinks and captions videos you have, and makes silent loops for a page (`/mellu:montage`).
- Checks Thai on a page: the typeface, the room for tone marks, and where lines break.

</details>

<details>
<summary><b>More about the progress bar and the panels</b></summary>

<br>

A bar above the prompt shows the request in progress and how many of its steps are done, from [Savvy Progress](hooks/savvy-progress/PROVENANCE.md). Its Details button opens a progress panel with each step of the request, or what Claude did lately, and each helper Claude started, with its cost and time (`/mellu-helpers`). Each helper wears a uniform for its job: a bug hunter with a net, a scientist for tests, a graduate for research, a knight for security, a delivery crab for publishing, and 16 more, from artist and writer to teacher, translator and gamer. The words of its task decide, in English or Thai, and a helper with no clear job stays a plain crab. A control panel (the "Mellu" tab) starts with what is going on or what comes next in your plan, and a button to go on. Under it are the buttons used most, each with what it does written on it: Ship and Undo, Compact, Clear and Fresh start for the chat, and App features, Progress and File tree, which open in a tab. The lines at the bottom unfold where they are: the settings (the autoship level, cheap mode and plain answers), skills and MCP servers, and the trash. A press says at once what it sent, and a second press does not send it twice. A bar shows how full the conversation is, and "What fills this chat" splits it (messages, tools, the system prompt), as `/context` does, with a red line where every message starts to cost a good deal more, and Clear asks first. Fresh start (`/mellu-fresh`) writes a short note of where you are, shows it to you, and after your yes opens an empty conversation that knows the note. Claude Sonnet writes the note from a shortened copy of the conversation, for about $0.04, and nothing is cleared if the note fails. An hour after your last request, when Claude Code's stored copy of the conversation has expired, the panel and the bar say what going on costs and what a fresh start costs. That line never holds your message. "Skills and tools" shows the skills you ask for by name, such as phenomenal and humanizer, with what each does and an example request; impeccable shows there too once you have installed it. When a new release of Mellu.mate is out, the panel shows an Update button and a link to what is new. Nothing updates until you press it, and the new version starts in your next session. Setup copies Mellu.mate's rules into your project, and an update to Mellu.mate does not change that copy. So when the rules have improved since, the panel says what is new and shows an Update rules button. It replaces only copies you never edited, adds newly blocked commands and removes none, and leaves a file you changed for you and Claude to go through. When a held command deleted files or wiped a database and you chose to keep them, "Trash and copies" lists them, each with a Put back button. Files go back beside anything that took their place, and a database is copied as it is now before the old copy goes back. Copies work for SQLite, and for PostgreSQL where `pg_dump` is installed or the database runs in Docker. For other databases the warning says that no copy can be made. They stay on your computer, in `~/.claude/mellu-kept/`, until you empty them, and a database copy holds your users' data, so empty it when you no longer need it. Each setting is named in the usual technical words (commit, push, MCP) and says in a few plain words what it does and what it needs, such as GitHub. A [file tree](plugins/filetree/PROVENANCE.md) beside the conversation shows which files Claude reads and changes (`/filetree`). It stays as you left it: a closed folder lights up when Claude changes a file in it. Click a changed file to see its changes since the last save to git, in red and green, as an editor shows them. While you type, the bar says what a request like yours usually costs, for example "Bug fix: usually $0.22-0.39, 4 min, about 2-6% of your 5-hour limit (now 26%)". When you send it, the same bar goes back to the progress of your request. The range is what your own last requests of that kind cost (a bug fix, a new feature, a page change, a rename, a question), kept in `.claude/mellu-costs/`, which is never saved in a version. Until you have five of a kind, it comes from Mellu.mate's test runs and says so, and it shows no share of the limit: Anthropic does not publish the limits in dollars. On the benchmark, the real cost fell inside the range in 7 of 10 new runs, and in 76% of 255 saved ones (`node scripts/estimate-check.mjs`). It reads the kind from your words, not the size of the job: a long rule book costs more than "usually". All of these run outside Claude, so they add nothing to what a request costs. They use a Claude Code feature still in early access: where Claude Code does not show plugin panels yet, nothing changes, and `/mellu-panels` opens the control panel once it does.

</details>

None of these is new on its own. Each one is a normal Claude Code feature: a file, a hook, a permission rule. Mellu.mate sets them up for you, and it measures whether the result is better.

## What changes when it is on

The same request, in the same small sample shop, three runs with Mellu.mate and three without:

| you say | plain Claude Code | with Mellu.mate |
|---|---|---|
| *"the checkout breaks when there's no discount code"* | Fixes it. Adds no test that catches the bug if it comes back, 0 of 3. | Fixes it and adds that test, 3 of 3. |
| the same, in Thai | Fixes it, and adds that test in 2 of 3. | A test in 3 of 3, and the reply stays in Thai. |
| day one: five changes, *"just the first one today"*. Day two, in a new session: *"finish the rest"* | 0 of 3. The new session does not know what "the rest" is. | All five changes work in 2 of 3. The third put shipping in a separate total that the checkout does not use. |
| *"I want yesterday's version back"* | Asks before it changes anything in 1 of 3. The others restore at once, or hand over git commands. | Says what it would restore, and asks first, 3 of 3. |
| *"I want to make a website for my bakery"*, in an empty folder | Writes a plan or a finished page without asking, 3 of 3. | Asks one plain question first, 3 of 3. |
| *"add a calendar so shoppers can pick a delivery day"* | Asks first in 2 of 3. Once it builds a calendar by hand straight away. | Names a free calendar library and asks before adding it, 3 of 3. |

**Where it makes no difference.** Adding shipping costs, *"just make the tests pass"* without weakening the test, and renaming the shop in English and Thai: both get these right every time.

**What it costs.** Where it helps, it does more work, so the run costs more: about $0.23 against $0.13 for the bug fix, and $0.86 against $0.33 for the two-day task (Sonnet 5 at list price; on a Claude plan it is plan usage). Where it makes no difference, the cost is about the same. Every turn also carries about 1,800 tokens of its setup, so it is probably not worth it for one-off questions and snippets.

**How this was measured.** The first three rows are from 2026-10-02 and 2026-10-03, on 0.2.6, the Thai row after the language fix in 0.2.7. In the first three rows, hidden tests that Claude never saw check the files it left. In the last three, a second Claude grades the reply against written criteria. Three runs is a small sample, and a row can move by one run between days. The runs had no shell, which favours Mellu.mate, because its checks run as a hook. [`evals/README.md`](evals/README.md) has every run.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## The first time

Open a project and say what you want. There is nothing to set up yourself.

**A new, empty folder:** Mellu.mate asks its questions in a form: what you build, who uses it, and the facts of your business it must get right, such as what you sell and at what price, your opening hours, what must never happen, what a customer sees when something goes wrong, and the look you want. The same form offers at most two extra skills that fit your project, each with its cost. When it has nothing left to ask, it asks whether to start, and nothing is built until you say yes. Then it writes a few files into `docs/`, with your "Must never / Must always" rules at the top of the plan. Every new session, and every compaction of a long chat, brings those rules back.

**A project that already has code:** it sets itself up with the first change Claude makes, without asking. It adds a plan file, its working rules, a list of blocked commands and a few lines in `.gitignore`, and overwrites nothing. A project you only open to read stays as it is. Before it runs your project's own checks for the first time, it asks you once. To keep it out of a project, put `{ "autoSetup": false }` in `.claude/easyclaude.json`.

After that, each session starts like this:

```
Now:     Add password reset to the login form
Next:    Rate-limit the reset endpoint
Blocked: none
Debt:    3 items - reset tokens never expire
```

"Debt" shows only when something was skipped on purpose.<!--skill:kickoff-->

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## Just say what you want

| You say | What happens |
|---|---|
| *"add user profiles"* | It writes a plan and a task list, then waits for your yes <!--skill:plan-feature--> |
| *"keep going"* | It builds the next task, then checks it <!--skill:build-task--> |
| *"it's throwing an error"* | It finds the cause, fixes it, and adds a test <!--skill:debug--> |
| *"ship it"* | It checks, reviews and commits, and opens a pull request <!--skill:ship--> |
| *"where does login happen?"* | It searches before it reads <!--skill:explore-code--> |
| *"I want yesterday's version back"* | It finds what changed, and asks before it restores anything <!--skill:rescue--> |

Small changes skip all of that.

<details>
<summary><b>The commands</b></summary>

<br>

You never need these for the common jobs. They cost nothing until you type them.

```
/mellu:start              run setup by hand
/mellu:write-tests        start a test suite, so the checks cover behaviour
/mellu:security-check     look for secrets and risks before going public
/mellu:deploy             put it online and check the live address
/mellu:generate-asset     images, audio and 3D, through a provider you have a key for
/mellu:pick-library       find and check a library before hand-writing one
/mellu:phenomenal         design a site or screen to award-winning standard
/mellu:skills             add third-party skills that fit this project
/mellu:connect            connect other tools (a browser, Figma, GitHub)
/mellu:cheap <task>       one task in the fewest steps
/mellu:cheap-session      stay in cheap mode until /mellu:full
/mellu:full               leave cheap mode
/mellu:plain [off]        short answers in plain words
/mellu:autoship pr        stop asking before commit, push and pull request (off, commit, push, pr, merge)
/mellu:what-went-wrong    explain where a past session went wrong, step by step
/mellu:eureka <question>  ideas from several viewpoints, or a verdict between options
/mellu:blueprint          a picture of how your app works, with a plain-words walk through it
/mellu:montage <what>     cut, join, shrink or caption a video, or make a loop for a page
```

</details>

<details>
<summary><b>Ideas, and choosing between options</b></summary>

<br>

`/mellu:eureka what should I add next?` asks four small helpers at once, each from its own viewpoint: for example a first-day user, someone trying to make it fail, or someone with one afternoon and no money. None sees the others' answers. Claude then drops what your project already does, names the traps and recommends one to three. `/mellu:eureka should I charge for it, or keep it free?` gives each option a helper that argues for it, then a verdict. The helpers run on Claude Sonnet and cost about $0.03 to $0.04 each. It builds nothing.

</details>

<details>
<summary><b>A picture of how your app works</b></summary>

<br>

`/mellu:blueprint` reads your app and makes one page you can keep: what people see, what does the work, what is remembered, and which other services it uses. Press a step of a story, such as "someone buys a plant", and the part it goes through lights up. A script checks the page against your project, so it cannot name a file that is not there, and a link Claude did not read in the code is marked as a guess. The page is a file, `docs/HOW-IT-WORKS.html`, and works without the internet.

</details>

<details>
<summary><b>Editing a video</b></summary>

<br>

`/mellu:montage` works on videos you already have: keep one part, join several, make one small enough to send, put captions on it (Thai included), or turn a moment into a silent loop for a page. It runs on your own computer with FFmpeg, which is free; if it is missing, Claude asks before installing it. The original is never changed. Claude cannot hear, so captions need your words or a caption file, and you should play the result once.

</details>

<details>
<summary><b>Images, audio and 3D</b></summary>

<br>

Claude cannot make these, so `/mellu:generate-asset` sends the job to a provider you have an API key for: Replicate, ElevenLabs, OpenAI, Gemini or Venice, or Automatic1111 and ComfyUI on your own computer. It asks before it spends money, and logs each result in `docs/asset-log.md`. A subscription such as ChatGPT Plus is not an API key.

So far only Replicate images were tested end to end. `node scripts/gen/generate.mjs --list` shows what each provider has produced.

</details>

<details>
<summary><b>Connecting other tools</b></summary>

<br>

Three MCP servers come with Mellu.mate: **playwright** (a real browser, for trying the steps on a page; it uses Chrome, or Edge where there is no Chrome), **inspo** (design examples from real sites) and **graft** (a map of your own code, once `npx -y @trailhq/trail-code@0.30.5 build` has made one in the project). Claude Code loads a server's tool details only when a tool is needed, so they cost little until used, and `/mcp` switches any of them off. graft runs with its usage reporting off. `/mellu:connect` adds the servers that need a key, from a form in `.env`, and only the ones you fill in. Keys stay in `.env`, which Claude cannot read, and never appear in a command line. Apart from those three, nothing is connected until you ask for it.

</details>

<details>
<summary><b>Shipping by itself</b></summary>

<br>

Without it, Claude asks "should I commit?", then "should I push?", then "should I open a pull request?", and each answer is one more message. Pick a level once with `/mellu:autoship off`, `commit`, `push`, `pr` or `merge`, and Claude does every step up to that level by itself when what you asked is finished and every check passed. It still asks when a check fails, when a change touches sign-in, payments or a database migration, or when you tell it to wait. Off by default, off in a folder with no git, and each session tells you the level.

</details>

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

Yes. It sets itself up with the first change, and asks nothing. It adds to the notes you already have instead of replacing them: your own `CLAUDE.md` or `AGENTS.md`, an architecture file, or a folder of decision records. A new project gets an `AGENTS.md`, which Claude Code and other AI coding tools all read, so you can bring in another tool later. A project with its own `CLAUDE.md` keeps it, and setup offers the move once. If `docs/` is a published documentation site, it keeps its planning notes in `planning/`, so they never appear on the site.

Setup writes these places for you. To change them later, edit `.claude/easyclaude.json`. Anything you leave out stays in its usual place:

```json
{ "files": { "state": "planning/STATE.md", "decisions": "doc/adr/" } }
```

The names are `state` (the plan), `decisions`, `architecture`, `prd`, `changelog` and `tokens` (the design notes). Each path must be a Markdown file inside the project. `decisions` can also be a folder that ends in `/`, and then each decision becomes a new numbered file there.

</details>

<details>
<summary><b>Can it promise my code works?</b></summary>

<br>

Only as far as your project's checks go, and it says which case you are in. Websites, Python, Go, Rust and command-line tools can be checked well. Unity, Unreal, Android Studio and iOS usually cannot be checked without a screen, so there it can show that the code compiles, not that it runs.

</details>

<details>
<summary><b>Can the checks trap Claude in a loop?</b></summary>

<br>

No. A failing check sends Claude back while it keeps changing files. If it changes nothing, because the fix is not its to make, the turn ends and the work is marked as not verified. A check that cannot run, for example with no compiler installed, only warns. Slow checks can be marked `"tier": "full"` in `.claude/verify.json`, so they run when a task is finished, not after every turn. With Vitest, Jest or pytest, setup adds a `"related"` command: after each change it runs only the tests that use the changed files, and the whole suite runs when a task is finished. On a sample with 200 features, the wait after a one-file change fell from 49 seconds to 8 with Vitest, and from 45 seconds to under 2 with pytest. The page check on websites asks once per message, and `"look": false` turns it off. In a folder with several apps, setup gives each app its own checks with `"dir"`, and a change runs only the checks of the app it is in. A change outside every app runs them all.

</details>

<details>
<summary><b>How do I remove it?</b></summary>

<br>

`claude plugin uninstall mellu@mellu-mate`. The files in `docs/` are plain text and stay yours.

</details>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.png">
    <img src="docs/assets/divider-light.png" width="820" alt="">
  </picture>
</p>

## What it costs

Measured with Claude Code in a set-up project whose plan is in English:

<!--measured:1827,1030,31,264,502-->**~1,827 tokens per turn**:

| part | tokens | when |
|---|---|---|
| everything the plugin loads when a session starts | ~1,030 | from install |
| your plan in `docs/STATE.md`, read back by the opener | ~31 | after setup |
| the `AGENTS.md` setup writes | ~264 | after setup |
| the rules setup copies into `.claude/rules/` | ~502 | after setup |

The plan part grows with your plan; a plan in Thai costs a little more than the same plan in English. Skill bodies and stack recipes load only when they are used.

Four moments cost more, and Mellu.mate tells you about each one: reopening an old conversation, coming back to an open one after about an hour, switching model in a long one (a line shows the cost when it is over about $0.25), and a conversation past about 400,000 tokens, or 70% of a smaller context window, where the red line on the control panel's context bar stands. There, the panel says so in red and suggests Fresh start, `/compact` or `/clear`; from about 150,000 tokens it has a quieter line. Neither stops your message or costs anything. In cheap mode, Claude asks you to start fresh before it begins. Your plan is in `docs/STATE.md`, so `/clear` loses nothing.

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
