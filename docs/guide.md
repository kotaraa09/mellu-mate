# Mellu.mate guide

<p>
  <kbd><b>English</b></kbd>
  <a href="guide.th.md"><kbd>ภาษาไทย</kbd></a>
</p>

Everything the [README](../README.md) leaves out: each feature, the panels, the commands and
the settings. You do not need any of it to start. Install, open a project, and say what you want.

## Everything it does

- Asks what you mean when a request like "make it better" can mean several things, says which meaning it would pick, and waits for your answer.
- Writes a short plan and a task list before it builds a new feature, and builds nothing until you pick "start building".
- In a new project, the setup form also offers at most two extra skills that fit it, each with its cost.
- Lists what the new feature must do in your words, marks what it guessed, and lets you tick what must work. Each line you tick gets a test.
- Keeps the plan in `docs/STATE.md`, so a new session the next day knows what "finish the rest" means.
- Runs the checks you approved on your computer after each change, and will not let Claude say "done" while one of them fails.
- After a bug fix, tries the new test on the code from before the fix. If it passes there too, it would never catch that bug, and Claude has to write a better one.
- Holds the end of a turn once if its tests got weaker than when your message arrived: a test removed, fewer checks, or a test switched off. A test step that ran no tests counts as failed. When the same check fails three times in a row, Claude stops trying fixes and asks whether to explain the problem or go back to the last version that worked. A turn that passes says what it checked, what it did not run and when that runs, and which files it changed.
- Looks at the web page it changed before it calls it done, in sharp pictures at computer and phone size. It takes them with the Chrome or Edge already on your computer, in the background, and also reports broken scripts, missing pictures and sideways scrolling. With neither, it offers once to download a small free one from Google (100-125 MB), only after your yes, into `~/.claude/mellu-browser`; deleting that folder removes it. Recent Ubuntu versions do not let such a browser run, so there it points you to Chrome.
- Holds a command that would delete a folder or several files, throw away work you have not committed, or wipe a database, and shows what you would lose. You can move the files to a trash, or save a copy of the database first, and put either back later ([Blast Radius](../plugins/blast-radius/PROVENANCE.md)).
- Blocks a few destructive commands, such as force pushes and reading `.env`.
- Stops a commit that would save an API key or a password, and says which file the key is in.
- Stops an install of a package that does not exist on npm or PyPI, where a made-up name could later belong to someone with bad intent, and holds a command that downloads code and runs it in one step, such as `curl ... | bash`: Claude saves the script first, says what it does, and runs it after your yes.
- Tells you once a session when another plugin keeps Claude Code from running Mellu.mate's checks, names that plugin, and says what you lose while it does.
- Suggests a free library before it hand-writes a calendar, a map or a chart.
- Answers in your language and in plain words; `/mellu:plain off` turns the plain words off.
- Says what a request usually costs while you type it, before you send it: dollars, minutes and, on a Claude plan, the share of your 5-hour limit. After the request, the progress panel shows what it really cost.
- Shows its progress in a bar above the prompt, and puts each feature on a button in a control panel.
- Lists your app feature by feature in a "Your app" panel, marks the features that changed since your last saved version, and marks as Checked the ones whose tests passed after that change.
- Works with Claude Code's plan mode: you approve a plan once, and are not asked again.
- Draws your app as a picture, with stories you can follow step by step (`/mellu:blueprint`), and says which parts it read and which it guessed.
- Cuts, joins, shrinks and captions videos you have, and makes silent loops for a page (`/mellu:montage`).
- Checks Thai on a page: the typeface, the room for tone marks, and where lines break.

None of these is new on its own. Each one is a normal Claude Code feature: a file, a hook, a permission rule. Mellu.mate sets them up for you, and it measures whether the result is better.

## The progress bar and the panels

All of these run outside Claude, so they add nothing to what a request costs. They use a Claude Code feature still in early access: where Claude Code does not show plugin panels yet, nothing changes, and `/mellu-panels` opens the control panel once it does.

**The progress bar.** A bar above the prompt shows the request in progress and how many of its steps are done, from [Savvy Progress](../hooks/savvy-progress/PROVENANCE.md). While you type, the same bar says what a request like yours usually costs, for example "Bug fix: usually $0.22-0.39, 4 min, about 2-6% of your 5-hour limit (now 26%)". When you send it, it goes back to the progress of your request. The range is what your own last requests of that kind cost (a bug fix, a new feature, a page change, a rename, a question), kept in `.claude/mellu-costs/`, which is never saved in a version. Until you have five of a kind, it comes from Mellu.mate's test runs and says so, and it shows no share of the limit: Anthropic does not publish the limits in dollars. On the benchmark, the real cost fell inside the range in 7 of 10 new runs, and in 76% of 255 saved ones (`node scripts/estimate-check.mjs`). It reads the kind from your words, not the size of the job: a long rule book costs more than "usually".

**The progress panel.** The bar's Details button opens it, with each step of the request, or what Claude did lately, and each helper Claude started, with its cost and time (`/mellu-helpers`). Each helper wears a uniform for its job: a bug hunter with a net, a scientist for tests, a graduate for research, a knight for security, a delivery crab for publishing, and 16 more, from artist and writer to teacher, translator and gamer. The words of its task decide, in English or Thai, and a helper with no clear job stays a plain crab.

**The control panel** (the "Mellu" tab) starts with what is going on or what comes next in your plan, and a button to go on. Under it are the buttons used most, each with what it does written on it: Ship and Undo, Compact, Clear and Fresh start for the chat, and App features, Progress and File tree, which open in a tab. The lines at the bottom unfold where they are: the settings (the autoship level, cheap mode and plain answers), skills and MCP servers, and the trash. A press says at once what it sent, and a second press does not send it twice. Each setting is named in the usual technical words (commit, push, MCP) and says in a few plain words what it does and what it needs, such as GitHub.

**How full the chat is.** A bar shows how full the conversation is, and "What fills this chat" splits it (messages, tools, the system prompt), as `/context` does, with a red line where every message starts to cost a good deal more, and Clear asks first. Fresh start (`/mellu-fresh`) writes a short note of where you are, shows it to you, and after your yes opens an empty conversation that knows the note. Claude Sonnet writes the note from a shortened copy of the conversation, for about $0.04, and nothing is cleared if the note fails. An hour after your last request, when Claude Code's stored copy of the conversation has expired, the panel and the bar say what going on costs and what a fresh start costs. That line never holds your message.

**Skills and updates.** "Skills and tools" shows the skills you ask for by name, such as phenomenal and humanizer, with what each does and an example request; impeccable shows there too once you have installed it. When a new release of Mellu.mate is out, the panel shows an Update button and a link to what is new. Nothing updates until you press it, and the new version starts in your next session. Setup copies Mellu.mate's rules into your project, and an update to Mellu.mate does not change that copy. So when the rules have improved since, the panel says what is new and shows an Update rules button. It replaces only copies you never edited, adds newly blocked commands and removes none, and leaves a file you changed for you and Claude to go through.

**Trash and copies.** When a held command deleted files or wiped a database and you chose to keep them, "Trash and copies" lists them, each with a Put back button. Files go back beside anything that took their place, and a database is copied as it is now before the old copy goes back. Copies work for SQLite, and for PostgreSQL where `pg_dump` is installed or the database runs in Docker. For other databases the warning says that no copy can be made. They stay on your computer, in `~/.claude/mellu-kept/`, until you empty them, and a database copy holds your users' data, so empty it when you no longer need it.

**The file tree.** A [file tree](../plugins/filetree/PROVENANCE.md) beside the conversation shows which files Claude reads and changes (`/filetree`). It stays as you left it: a closed folder lights up when Claude changes a file in it. Click a changed file to see its changes since the last save to git, in red and green, as an editor shows them.

## The commands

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

### Ideas, and choosing between options

`/mellu:eureka what should I add next?` asks four small helpers at once, each from its own viewpoint: for example a first-day user, someone trying to make it fail, or someone with one afternoon and no money. None sees the others' answers. Claude then drops what your project already does, names the traps and recommends one to three. `/mellu:eureka should I charge for it, or keep it free?` gives each option a helper that argues for it, then a verdict. The helpers run on Claude Sonnet and cost about $0.03 to $0.04 each. It builds nothing.

### A picture of how your app works

`/mellu:blueprint` reads your app and makes one page you can keep: what people see, what does the work, what is remembered, and which other services it uses. Press a step of a story, such as "someone buys a plant", and the part it goes through lights up. A script checks the page against your project, so it cannot name a file that is not there, and a link Claude did not read in the code is marked as a guess. The page is a file, `docs/HOW-IT-WORKS.html`, and works without the internet.

### Editing a video

`/mellu:montage` works on videos you already have: keep one part, join several, make one small enough to send, put captions on it (Thai included), or turn a moment into a silent loop for a page. It runs on your own computer with FFmpeg, which is free; if it is missing, Claude asks before installing it. The original is never changed. Claude cannot hear, so captions need your words or a caption file, and you should play the result once.

### Images, audio and 3D

Claude cannot make these, so `/mellu:generate-asset` sends the job to a provider you have an API key for: Replicate, ElevenLabs, OpenAI, Gemini or Venice, or Automatic1111 and ComfyUI on your own computer. It asks before it spends money, and logs each result in `docs/asset-log.md`. A subscription such as ChatGPT Plus is not an API key.

So far only Replicate images were tested end to end. `node scripts/gen/generate.mjs --list` shows what each provider has produced.

### Connecting other tools

Three MCP servers come with Mellu.mate: **playwright** (a real browser, for trying the steps on a page; it uses Chrome, or Edge where there is no Chrome), **inspo** (design examples from real sites) and **graft** (a map of your own code, once `npx -y @trailhq/trail-code@0.30.5 build` has made one in the project). Claude Code loads a server's tool details only when a tool is needed, so they cost little until used, and `/mcp` switches any of them off. graft runs with its usage reporting off. `/mellu:connect` adds the servers that need a key, from a form in `.env`, and only the ones you fill in. Keys stay in `.env`, which Claude cannot read, and never appear in a command line. Apart from those three, nothing is connected until you ask for it.

### Shipping by itself

Without it, Claude asks "should I commit?", then "should I push?", then "should I open a pull request?", and each answer is one more message. Pick a level once with `/mellu:autoship off`, `commit`, `push`, `pr` or `merge`, and Claude does every step up to that level by itself when what you asked is finished and every check passed. It still asks when a check fails, when a change touches sign-in, payments or a database migration, or when you tell it to wait. Off by default, off in a folder with no git, and each session tells you the level.

## Settings and details

### Where it keeps its notes

Setup picks the places, and adds to the notes you already have instead of replacing them. To change them later, edit `.claude/easyclaude.json`. Anything you leave out stays in its usual place:

```json
{ "files": { "state": "planning/STATE.md", "decisions": "doc/adr/" } }
```

The names are `state` (the plan), `decisions`, `architecture`, `prd`, `changelog` and `tokens` (the design notes). Each path must be a Markdown file inside the project. `decisions` can also be a folder that ends in `/`, and then each decision becomes a new numbered file there. If `docs/` is a published documentation site, setup keeps its planning notes in `planning/`, so they never appear on the site. To keep Mellu.mate out of a project, put `{ "autoSetup": false }` in the same file.

### The checks, and why they cannot trap Claude

A failing check sends Claude back while it keeps changing files. If it changes nothing, because the fix is not its to make, the turn ends and the work is marked as not verified. A check that cannot run, for example with no compiler installed, only warns. Slow checks can be marked `"tier": "full"` in `.claude/verify.json`, so they run when a task is finished, not after every turn. With Vitest, Jest or pytest, setup adds a `"related"` command: after each change it runs only the tests that use the changed files, and the whole suite runs when a task is finished. On a sample with 200 features, the wait after a one-file change fell from 49 seconds to 8 with Vitest, and from 45 seconds to under 2 with pytest. The page check on websites asks once per message, and `"look": false` turns it off. In a folder with several apps, setup gives each app its own checks with `"dir"`, and a change runs only the checks of the app it is in. A change outside every app runs them all.

### When a turn costs more

Four moments cost more, and Mellu.mate tells you about each one: reopening an old conversation, coming back to an open one after about an hour, switching model in a long one (a line shows the cost when it is over about $0.25), and a conversation past about 400,000 tokens, or 70% of a smaller context window, where the red line on the control panel's context bar stands. There, the panel says so in red and suggests Fresh start, `/compact` or `/clear`; from about 150,000 tokens it has a quieter line. Neither stops your message or costs anything. In cheap mode, Claude asks you to start fresh before it begins. Your plan is in `docs/STATE.md`, so `/clear` loses nothing.

### Install by hand, and the template

In a terminal session of Claude Code, `/plugin marketplace add kotaraa09/mellu-mate` and `/plugin install mellu@mellu-mate` also work. In the desktop app, `/plugin` opens a browsing screen and installs nothing, so use the commands in the README. If your Claude Code does not know `--marketplace`, update it, or run `claude plugin marketplace add kotaraa09/mellu-mate` first and then `claude plugin install mellu@mellu-mate`.

[`template/`](../template/) is a project to fork that already points at the plugin, so Claude Code is meant to offer the install when you trust the folder. In the desktop app that offer did not appear in testing, so install it first.
