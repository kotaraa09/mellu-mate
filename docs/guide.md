# Mellu.mate guide

<p>
  <kbd><b>English</b></kbd>
  <a href="guide.th.md"><kbd>ภาษาไทย</kbd></a>
</p>

This is everything the [README](../README.md) leaves out: each feature, the panels, the commands and the settings. You don't need any of it to get started. Install, open a project, and say what you want.

## Everything it does

- When a request like "make it better" could mean a few things, Claude tells you which one it would pick and waits for your answer.
- It writes a short plan and a task list before it builds a new feature, and builds nothing until you pick "start building".
- In a new project, the setup form also offers up to two extra skills that fit it, each with its cost.
- It writes down what the new feature must do in your words, marks what it guessed, and lets you tick what has to work. Every line you tick gets a test.
- It keeps the plan in `docs/STATE.md`, so a new session the next day knows what "finish the rest" means.
- After each change it runs the checks you approved on your computer, and Claude can't say "done" while one of them fails.
- After a bug fix, it tries the new test on the code from before the fix. If the test passes there too, it would never catch that bug, so Claude has to write a better one.
- If the tests got weaker since your message arrived (a test removed, fewer checks, a test switched off), it holds the end of the turn once. A test step that ran no tests counts as a failure. When the same check fails three times in a row, Claude stops trying fixes and asks whether you'd like the problem explained or to go back to the last version that worked. A turn that passes tells you what it checked, what it didn't run and when that will run, and which files it changed.
- Before it calls a web page done, it looks at it, in sharp pictures at computer and phone size. It takes them in the background with the Chrome or Edge you already have, and it also reports broken scripts, missing pictures and sideways scrolling. If you have neither, it offers once to download a small free browser from Google (100-125 MB), only after your yes, into `~/.claude/mellu-browser`. Delete that folder and it's gone. Recent Ubuntu versions won't let that kind of browser run, so there it points you to Chrome.
- If a command would delete a folder or several files, throw away work you haven't committed, or wipe a database, it holds the command and shows you what you'd lose. You can move the files to a trash, or save a copy of the database first, and put either back later ([Blast Radius](../plugins/blast-radius/PROVENANCE.md)).
- It blocks a few destructive commands, such as force pushes and reading `.env`.
- It stops a commit that would save an API key or a password, and tells you which file the key is in.
- It stops an install of a package that doesn't exist on npm or PyPI, because a made-up name could later be registered by someone with bad intent. It also holds a command that downloads code and runs it in one go, like `curl ... | bash`: Claude saves the script first, tells you what it does, and runs it after your yes.
- If another plugin keeps Claude Code from running Mellu.mate's checks, it tells you once a session, names that plugin, and says what you're missing while it does.
- It suggests a free library before it hand-writes a calendar, a map or a chart.
- It answers in your language, in plain words. `/mellu:plain off` turns the plain words off.
- While you type, it tells you what a request like yours usually costs: dollars, minutes and, on a Claude plan, how much of your 5-hour limit it uses. Afterwards, the progress panel shows what it really cost.
- It shows its progress in a bar above the prompt, and puts each feature on a button in a control panel.
- It lists your app feature by feature in a "Your app" panel, marks the features that changed since your last saved version, and marks as Checked the ones whose tests passed after that change.
- It works with Claude Code's plan mode: you approve a plan once, and you aren't asked again.
- It draws your app as a picture, with stories you can follow step by step (`/mellu:blueprint`), and tells you which parts it read and which it guessed.
- It cuts, joins, shrinks and captions videos you already have, and makes silent loops for a web page (`/mellu:montage`).
- It checks Thai on a page: the typeface, the room for tone marks, and where lines break.

None of this is new on its own. Each piece is a normal Claude Code feature, like a file, a hook or a permission rule. Mellu.mate sets them up for you, and measures whether the result is actually better.

## The progress bar and the panels

The bar and the panels run outside Claude, so they don't add to what a request costs. They use a Claude Code feature that's still in early access. If your Claude Code doesn't show plugin panels yet, nothing changes, and once it does, `/mellu-panels` opens the control panel.

### The progress bar

A bar above the prompt shows the request in progress and how many of its steps are done. It comes from [Savvy Progress](../hooks/savvy-progress/PROVENANCE.md).

While you type, the same bar tells you what a request like yours usually costs, for example "Bug fix: usually $0.22-0.39, 4 min, about 2-6% of your 5-hour limit (now 26%)". Once you send it, the bar goes back to showing your request's progress. The range comes from what your own recent requests of that kind cost (a bug fix, a new feature, a page change, a rename, a question), kept in `.claude/mellu-costs/`, which is never saved in a version. Until you've made five of a kind, the range comes from Mellu.mate's test runs and says so. In that case it doesn't show a share of your limit, because Anthropic doesn't publish the limits in dollars. On the benchmark, the real cost landed inside the range in 7 of 10 new runs, and in 76% of 255 saved ones (`node scripts/estimate-check.mjs`). It guesses the kind of request from your words, not from the size of the job, so a long rule book will cost more than "usually".

### The progress panel

The bar's Details button opens it. It shows each step of the request, or what Claude did lately, and each helper Claude started, with its cost and time (`/mellu-helpers`). Every helper wears a uniform for its job: a bug hunter with a net, a scientist for tests, a graduate for research, a knight for security, a delivery crab for publishing, and 16 more, from artist and writer to teacher, translator and gamer. The words of its task decide which one, in English or Thai, and a helper with no clear job stays a plain crab.

### The control panel

The "Mellu" tab starts with what's going on, or what's next in your plan, and a button to carry on. Under that are the buttons you'll use most, each with what it does written on it: Ship and Undo; Compact, Clear and Fresh start for the chat; and App features, Progress and File tree, which open in a tab. The lines at the bottom unfold in place: the settings (the autoship level, cheap mode and plain answers), skills and MCP servers, and the trash. When you press something, it says straight away what it sent, and pressing twice doesn't send it twice. Each setting uses the usual technical name (commit, push, MCP) and says in a few plain words what it does and what it needs, such as GitHub.

### How full the chat is

A bar shows how full the conversation is, and "What fills this chat" breaks it down (messages, tools, the system prompt) the way `/context` does. A red line marks where every message starts to cost a lot more, and Clear asks before it does anything. Fresh start (`/mellu-fresh`) writes a short note of where you are, shows it to you, and after your yes opens an empty conversation that knows the note. Claude Sonnet writes the note from a shortened copy of the conversation for about $0.04, and if the note fails, nothing gets cleared.

An hour after your last request, Claude Code's stored copy of the conversation expires. At that point the panel and the bar tell you what carrying on will cost and what a fresh start will cost. That line never holds up your message.

### Skills and updates

"Skills and tools" lists the skills you call by name, such as phenomenal and humanizer, with what each one does and an example request. impeccable shows up there too once you've installed it.

When a new release of Mellu.mate comes out, the panel shows an Update button and a link to what's new. Nothing updates until you press it, and the new version starts in your next session.

Setup copies Mellu.mate's rules into your project, and updating Mellu.mate doesn't touch that copy. So when the rules have improved, the panel tells you what's new and shows an Update rules button. It only replaces copies you never edited, it adds newly blocked commands without removing any, and it leaves files you changed for you and Claude to go through together.

### Trash and copies

If a held command deleted files or wiped a database and you chose to keep them, "Trash and copies" lists them, each with a Put back button. Files go back next to whatever took their place. Before an old database copy goes back, the database is copied as it is now. Copies work for SQLite, and for PostgreSQL where `pg_dump` is installed or the database runs in Docker. For other databases, the warning tells you no copy can be made. Everything stays on your computer in `~/.claude/mellu-kept/` until you empty it. A database copy holds your users' data, so empty it once you don't need it.

### The file tree

A [file tree](../plugins/filetree/PROVENANCE.md) next to the conversation shows which files Claude reads and changes (`/filetree`). It stays the way you left it, and a closed folder lights up when Claude changes a file inside it. Click a changed file to see what changed since the last save to git, in red and green, the way a code editor shows it.

## The commands

You won't need these for everyday jobs, and they cost nothing until you type them.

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

`/mellu:eureka what should I add next?` asks four small helpers at once, each from its own point of view: say, someone on their first day, someone trying to break it, or someone with one afternoon and no money. None of them sees the others' answers. Claude then drops anything your project already does, points out the traps, and recommends one to three ideas. `/mellu:eureka should I charge for it, or keep it free?` gives each option a helper that argues for it, then gives you a verdict. The helpers run on Claude Sonnet and cost about $0.03 to $0.04 each. It doesn't build anything.

### A picture of how your app works

`/mellu:blueprint` reads your app and makes one page you can keep: what people see, what does the work, what gets remembered, and which other services it uses. Press a step in a story, like "someone buys a plant", and the parts it goes through light up. A script checks the page against your project, so it can't name a file that isn't there, and any link Claude didn't actually read in the code is marked as a guess. The page is a file, `docs/HOW-IT-WORKS.html`, and it works offline.

### Editing a video

`/mellu:montage` works on videos you already have. It can keep one part, join several, make one small enough to send, add captions (Thai included), or turn a moment into a silent loop for a web page. It runs on your own computer with FFmpeg, which is free, and if FFmpeg is missing, Claude asks before installing it. Your original is never changed. Claude can't hear, so captions need your words or a caption file, and it's worth playing the result once yourself.

### Images, audio and 3D

Claude can't make these itself, so `/mellu:generate-asset` sends the job to a provider you have an API key for: Replicate, ElevenLabs, OpenAI, Gemini or Venice, or Automatic1111 and ComfyUI on your own computer. It asks before it spends money, and logs each result in `docs/asset-log.md`. A subscription like ChatGPT Plus isn't an API key.

So far, only Replicate images have been tested end to end. `node scripts/gen/generate.mjs --list` shows what each provider has actually produced.

### Connecting other tools

Three MCP servers come with Mellu.mate. playwright is a real browser for trying out the steps on a page; it uses Chrome, or Edge if there's no Chrome. inspo finds design examples from real sites. graft is a map of your own code, once `npx -y @trailhq/trail-code@0.30.5 build` has made one in the project, and it runs with its usage reporting off. Claude Code only loads a server's tool details when a tool is needed, so they cost little until you use them, and `/mcp` turns any of them off.

`/mellu:connect` adds the servers that need a key, from a form in `.env`, and only the ones you fill in. Keys stay in `.env`, which Claude can't read, and they never show up in a command line. Apart from those three servers, nothing gets connected until you ask.

### Shipping by itself

Without it, Claude asks "should I commit?", then "should I push?", then "should I open a pull request?", and each answer costs you another message. Pick a level once with `/mellu:autoship off`, `commit`, `push`, `pr` or `merge`, and Claude does every step up to that level by itself, once what you asked for is finished and every check has passed. It still asks when a check fails, when a change touches sign-in, payments or a database migration, or when you've told it to wait. It's off by default, it stays off in a folder with no git, and each session tells you the level.

## Settings and details

### Where it keeps its notes

Setup picks the places, and it adds to the notes you already have instead of replacing them. To change them later, edit `.claude/easyclaude.json`. Anything you leave out stays in its usual place:

```json
{ "files": { "state": "planning/STATE.md", "decisions": "doc/adr/" } }
```

The names are `state` (the plan), `decisions`, `architecture`, `prd`, `changelog` and `tokens` (the design notes). Each path has to be a Markdown file inside the project. `decisions` can also be a folder ending in `/`, and then each decision becomes a new numbered file in it. If `docs/` is a published documentation site, setup keeps its planning notes in `planning/` so they never show up on the site. To keep Mellu.mate out of a project altogether, put `{ "autoSetup": false }` in the same file.

### The checks, and why they can't trap Claude

A failing check sends Claude back to work as long as it keeps changing files. If it changes nothing, because the fix isn't its to make, the turn ends and the work is marked as not verified. A check that can't run at all, say because no compiler is installed, only gives a warning.

Slow checks can be marked `"tier": "full"` in `.claude/verify.json`, so they run when a task is finished instead of after every turn. With Vitest, Jest or pytest, setup adds a `"related"` command: after each change it runs only the tests that use the changed files, and the whole suite runs when a task is finished. On a sample with 200 features, the wait after a one-file change dropped from 49 seconds to 8 with Vitest, and from 45 seconds to under 2 with pytest.

The page check on websites asks once per message, and `"look": false` turns it off. In a folder with several apps, setup gives each app its own checks with `"dir"`, and a change only runs the checks of the app it's in. A change outside every app runs them all.

### When a turn costs more

Four moments cost more than usual, and Mellu.mate tells you about each one: reopening an old conversation; coming back to an open one after about an hour; switching model in a long one (a line shows the cost when it's over about $0.25); and a conversation past about 400,000 tokens, or 70% of a smaller context window, which is where the red line on the control panel's context bar sits. Past that line, the panel says so in red and suggests Fresh start, `/compact` or `/clear`. From about 150,000 tokens it shows a quieter line. Neither one holds up your message or costs anything. In cheap mode, Claude asks you to start fresh before it begins. Your plan is in `docs/STATE.md`, so `/clear` doesn't lose anything.

### Install by hand, and the template

In a terminal session of Claude Code, `/plugin marketplace add kotaraa09/mellu-mate` and `/plugin install mellu@mellu-mate` work too. In the desktop app, `/plugin` opens a screen for browsing and doesn't install anything, so use the commands in the README. If your Claude Code doesn't know `--marketplace`, update it, or run `claude plugin marketplace add kotaraa09/mellu-mate` first and then `claude plugin install mellu@mellu-mate`.

[`template/`](../template/) is a project you can fork that already points at the plugin, so Claude Code is meant to offer the install when you trust the folder. In the desktop app that offer didn't appear when we tested it, so install the plugin first.
