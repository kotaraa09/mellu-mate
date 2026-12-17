# Skill catalogue (read only when `/mellu:skills` runs)

<!-- This file does NOT live in rules/ and is NOT a skill. Everything in rules/ loads on
     every turn of every session, and every skill's description does the same. This file
     loads when somebody types the command and never otherwise, which is the only reason
     it can afford to be this long.

     Every entry was checked against the GitHub API on 2026-09-19: the repository exists,
     the licence is the one GitHub reports, and the contents are what the entry claims.
     Star counts and skill counts were rechecked on 2026-12-16 and will drift. Where an entry
     says "measured", the figure was counted that day from the descriptions themselves,
     leaving out skills that load only when typed.

     Two entries are built in and the rest are not. "Already built in" below is shipped
     with this plugin and needs no decision. Everything under it is somebody else's
     repository, recommended rather than carried, so re-read one before installing it. -->

## Already built in

These two arrive with Mellu.mate. Nobody chooses them and nobody can skip them.

### humanizer - the prose rewrite

[blader/humanizer](https://github.com/blader/humanizer), vendored at a pinned commit into
`skills/humanizer/` and always on. It rewrites text that reads as AI-written, keeping what it
says: staged contrasts, one-line closers, forced triads, dashes everywhere, inflated claims,
stock AI words. Its numbered patterns come from Wikipedia's "Signs of AI writing". Say "does
this sound like AI" or ask to make a draft sound human, and it fires.

- MIT. **1 skill, about 78 tokens per turn**, paid on every session whether there is prose or
  not.
- Instructions only: no code to run, no Python, and nothing sent anywhere. The notes are in
  `skills/humanizer/PROVENANCE.md`.
- It replaced slopmonster on 2026-10-11. slopmonster gave a score out of 5 that a person could
  check, but needed Python and sent the draft to a second, billed model. humanizer gives no
  score; Claude judges the text against its patterns.

### SkillSpector - the install gate

NVIDIA's security scanner for agent skills. It runs before anything in this catalogue is
installed, and it is not optional. NVIDIA's own survey of this ecosystem found roughly a
quarter of skills carry vulnerabilities and a twentieth look deliberately hostile.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/skillscan.mjs <path-or-url>
```

- Apache-2.0. 71 vulnerability patterns. Scores out of 100; above 50 is a refusal.
- It is **not** vendored and will not be. It is a 5MB Python program with a Docker image,
  against a plugin that ships Node built-ins and nothing else, so it is called where it
  lives. `uv tool install git+https://github.com/NVIDIA/skillspector.git` puts it there.
- It runs in static mode, so the scanned files stay on your machine and no API key is
  needed. One network call survives that mode: a CVE lookup against OSV.dev, which sends
  dependency names and versions and never file contents.
- It fails closed. No scanner means no install, unless somebody types `--allow-unscanned`
  and accepts a printed warning that the skill was never checked.

## The part the pitch leaves out

Nothing below this line is bundled, so none of it costs you anything until you install it.
The two above are already paid for.

After you install it, it costs you on every turn. Claude Code loads the name and
description of every installed skill into every turn of every session, whether the turn
needs it or not. The bill is roughly `(name + description) / 4` tokens per skill. In the
sets measured below, that averages 40 to 140 tokens a skill. A skill marked
`disable-model-invocation` costs nothing until it is typed.

That arithmetic is why some entries below carry a skill count in bold. Quote the measured
figure when an entry has one. Without one, a set of 50 skills costs somewhere near 2,000 to
7,000 tokens on every turn.
**Installing one 50-skill marketplace can cost more than this
whole framework, forever, on projects that never use it.**

So: install a plugin, not a marketplace, wherever the repository allows it. Adding a
marketplace is free and lists what is inside. Installing from it is the part that charges.

Some marketplaces hold one plugin with every skill in it, so there is nothing to pick from.
For those, the entry gives an `npx skills` line that takes single skills.

Keep `-a claude-code` on every `npx skills` line. Run by Claude without it, the installer may
put the skill in `.agents/skills/`, which Claude Code does not read.

## design

### hallmark - the light pick

Anti-slop design rules for building, auditing and redesigning a UI. It carries built-in
themes and refuses the hero-then-three-features shape every model reaches for.

- `npx skills@latest add nutlope/hallmark -a claude-code`
- MIT. **1 skill**, about 66 tokens per turn (measured before version 2).
- Warning: since version 2 it runs scripts of its own with Node, about 15 of them: they pick a
  theme, take pictures of the page and check it. With a `TOGETHER_API_KEY` set, one makes images
  at Together AI, which costs money. Another adds a hook to your settings, only if you run it.
  For instructions alone, take emilkowalski/skills below.
- Pick this if you mainly want the output to stop looking generic.

### impeccable - the heavy pick

The same design ground, plus a loop hallmark does not have: it drives a real browser,
screenshots what it built, critiques the screenshot, and fixes it.

- `/plugin marketplace add pbakaus/impeccable`, then `/plugin` and install it from the list
- Apache-2.0. **1 skill plus 5 agents**, about 250 tokens per turn (measured).
- Warning: it installs hooks and runs an engine binary that downloads itself on first use.
  Upstream's own README warns those hooks run whether or not the session approves the
  command they launch. The launcher checks the download against a list of checksums.
- Warning: its hooks run on `SessionStart`, `PostToolUse` and `Stop`, and Mellu.mate has hooks
  on all three. Both run: at the start of a session, after each edit, and at the end of a turn.
- It fetches design directions from impeccable.style, and asks once about telemetry before it
  does. `IMPECCABLE_OFFLINE=1` stops all of its network fetches.
- Prefer the plugin route over `npx impeccable install`, which writes hooks directly.

### emilkowalski/skills - motion and interface craft

Animation and interface taste from the author of Sonner and Vaul. Separate skills for
reviewing animations, finding animation opportunities, picking a UI library, and Apple
design conventions.

- `npx skills@latest add emilkowalski/skills --skill animate improve-animations -a claude-code`
  takes two of them. Change the names to the ones that fit.
- MIT. **22 skills**, about 2,300 tokens per turn for the whole set (measured), so take the few
  you need.
- This is the one to add when motion is the weak part, not layout.

### The full design stack - for people who want all of it

This is a combination of entries above, not a repository. It is not
`nextlevelbuilder/ui-ux-pro-max-skill`, a separate project that this catalogue does not
recommend.

hallmark plus impeccable plus emilkowalski/skills, with the `inspo` and `playwright` MCP
servers that come with Mellu.mate underneath them.

Say this part out loud before anyone agrees to it. Two design skills with near-identical
descriptions will compete for the same turn, and the wrong one will win some of them.
The three sources cost about 2,600 tokens on every turn if you take all of them (measured),
and emilkowalski/skills is most of that. The two MCP servers come with Mellu.mate already, and
Claude Code loads their tool details only when a tool is needed. On a design-heavy project
that can be worth it. On anything else it is a standing tax on turns that never open a
stylesheet.

Recommend it only when the user asks for the maximum and understands the bill.

## security

### trailofbits/skills

Security work from an actual security firm: static analysis, Semgrep rule authoring,
supply-chain risk auditing, insecure-default detection, variant analysis, vulnerability
triage. Split into separate plugins, so you install the two or three you need.

- `/plugin marketplace add trailofbits/skills`, then `/plugin` and pick from the list
- CC-BY-SA-4.0. **51 plugins.** Do not install all of them.
- Warning: three of them (`fp-check`, `gh-cli`, `modern-python`) add hooks, which run by
  themselves, and `zeroize-audit` starts a server of its own.
- Worth starting with: `static-analysis`, `insecure-defaults`, `supply-chain-risk-auditor`.
- Overlap to name honestly: Mellu.mate already ships `/mellu:security-check`, which
  is a pre-release sweep. These are audit tools in a different weight class, and several
  want external programs such as Semgrep installed. They do not replace each other.

## testing

### mattpocock/skills

Engineering skills including a TDD skill that refuses to let production code get written
before a failing test. Also code review, bug diagnosis, domain modelling, and merge
conflict resolution.

- One skill: `npx skills@latest add mattpocock/skills --skill tdd -a claude-code`. The TDD skill
  hands off to `codebase-design` and `code-review` at some steps, so add those if you want them.
- The whole set: `claude plugin install mattpocock-skills@claude-plugins-official`. It is one
  plugin, so there is no picking from a list.
- MIT. **27 skills**, about 570 tokens per turn for the set (measured). 16 of them load only when
  typed.
- Warning: the TDD skill stops before the first test to agree with you where tests should go.
  That is a technical question, and hard to answer if you do not read code.
- Overlap to name honestly: Mellu.mate already ships `write-tests` and `debug`. The TDD
  skill is stricter than `write-tests` and will argue with a build-first habit, which is
  the point of it.

### trailofbits/skills, testing half

The same marketplace as above carries `mutation-testing`, `property-based-testing` and
`testing-handbook-skills`. Reach for these when a suite passes and nobody trusts it.

### anthropics/skills, webapp-testing

Drives a local web application through Playwright to test it. Check whether your Claude
Code already ships this before installing it; several Anthropic skills come built in.

- `/plugin marketplace add anthropics/skills`

## marketing and copy

### coreyhaines31/marketingskills

53 marketing skills: copywriting, SEO audit, pricing, CRO, cold email, launch,
positioning, analytics, ads.

- `npx skills@latest add coreyhaines31/marketingskills --skill cro copywriting -a claude-code`
  takes two of them. Change the names to the ones that fit. `--list` in place of `--skill` and
  the names shows them all.
- Warning: do not use its plugin. The marketplace holds one plugin, `marketing-skills`, and it
  installs all 53.
- MIT. **53 skills**, about 4,900 tokens per turn for the whole set (measured), or about 90 each.
  Install the three or four that match the work, and leave the rest out.
- Its README lists paid partners, and some skills come with scripts to run.

### AgricIDaniel/claude-seo

SEO only, and deep: technical SEO, schema, content quality, local and international SEO.

- MIT. Large. Install it when SEO is the job, not as general marketing support.
- Warning: as a plugin it adds hooks that run a Python check before Claude reads, searches or
  changes a file, and before it uses some connected tools.

### OpenClaudia/openclaudia-skills

Another open marketing set, 78 skills, MIT. Smaller following than the above and installed
through its own tool rather than a marketplace. Listed for completeness.

## writing, documents and file formats

### anthropics/skills

The official set: document co-authoring, Word, PDF, PowerPoint and Excel handling, brand
guidelines, canvas design, skill authoring, and MCP server authoring.

- `/plugin marketplace add anthropics/skills`, then `/plugin`
- **19 skills.** Check first: Claude Code ships several of these already, and installing a
  second copy gives you two descriptions competing for the same turn.

## research

### Panniantong/Agent-Reach

Reads what Claude's own web search cannot: subtitles of YouTube videos, GitHub, and web pages
that block it.

- Ask Claude to install it from the repository's `docs/install.md`. It needs Python, through `uv`.
- MIT. 1 skill.
- Warning: for sites that need a login it uses your browser's cookies, and the site may limit
  your account. Use it for subtitles, GitHub and public pages only.

### mvanhorn/last30days-skill

What people said about something in the last 30 days, on Reddit, Hacker News and others.

- `npx skills@latest add mvanhorn/last30days-skill -a claude-code`
- Needs Python 3.12. Some of its sources need a paid key.
- Warning: installed as a plugin it also adds hooks, which run by themselves. The line above takes
  the skill alone.

## diagrams, slides and video

### cathrynlavery/diagram-design - the light pick

Draws a diagram as one web page file: 54 kinds, from flow charts to timelines.

- `npx skills@latest add cathrynlavery/diagram-design -a claude-code`
- MIT. **1 skill**, about 254 tokens per turn (measured). Nothing to install unless you want PNG.
- For a picture of your own app, `/mellu:how-it-works` is built in.

### hugohe3/ppt-master

Real PowerPoint files you can edit, from a document or a topic.

- Follow the repository's README. It needs Python and about 20 packages, and uses many tokens.

### heygen-com/hyperframes

Makes a video from a description: titles, charts and captions that move.

- `/plugin marketplace add heygen-com/hyperframes`, then `/plugin`
- Apache-2.0. Needs Node 22 and FFmpeg.
- Warning: it reports usage, and suggests an account.
- To cut, join, shrink or caption a video you already have, `/mellu:edit-video` is built in.

## game development

Added on 2026-10-02, after a user building a Godot game was told the design skills were
enough. They are not: every design entry above is for websites and apps. Checked against
GitHub on that day: licence, last push, and the skills each plugin installs.

### gamedev-skills/awesome-gamedev-agent-skills - pick your engine only

Engine skills for Godot 4, Unity 6, Unreal 5, Phaser, PixiJS, three.js, Bevy, pygame, LÖVE
and Roblox, plus cross-engine ones: game AI, procedural generation, dialogue, saves, audio.
Split into one plugin per engine, so you install the one you use.

- Add the marketplace `gamedev-skills/awesome-gamedev-agent-skills`, then install one plugin:
  `godot` (**16 skills**, about 1,550 tokens per turn), `unity` (**9**, about 880), `unreal`
  (**6**, about 580), `web-engines` (**7**, about 690) or `other-engines` (**12**, about 1,150).
  `disciplines` (**16**, about 1,550) and `genres` (**9**, about 850) are separate. All measured.
- Apache-2.0. Around 15,600 stars, pushed 2026-12-16.
- Warning: the `gamedev` plugin in the same marketplace is **all 83 skills**, about
  8,000 tokens on every turn (measured). Do not install it.

### jame581/GodotPrompter - the heavy Godot pick

Godot 4 only, in depth: GDScript and C#, scenes, signals, UI, physics, shaders, multiplayer,
export, with checklists for each.

- Add the marketplace `jame581/GodotPrompter`, then install `godot-prompter`.
- MIT. Around 1,060 stars, pushed 2026-12-11. **69 skills in one plugin**, about 2,700
  tokens on every turn (measured). Take it only if Godot is all you build.
- Warning: it adds a hook that runs at the start of every session, as Mellu.mate does.

### Randroids-Dojo/skills, the godot plugin - the light Godot pick

One skill for testing, building and exporting a Godot 4 game: GdUnit4 tests, scripted play
tests, web and desktop exports, CI. It fills the gap Mellu.mate's checks leave on Godot, where
a test runner is the hard part.

- Add the marketplace `Randroids-Dojo/skills`, then install `godot` only. The marketplace holds
  thirteen other unrelated plugins, and one of those, `randroid`, adds hooks.
- MIT. **1 skill.** Around 50 stars, pushed 2026-12-14: small and young, so scan it first.

## Considered and not recommended

These are good repositories. They are listed here so nobody has to rediscover the reason.

### obra/superpowers

A large, well-made lifecycle framework: brainstorming, planning, worktrees, subagent
execution, TDD, review. It ships a `SessionStart` hook and its own workflow.

It is a peer framework, not a component. `hooks/hooks.json` reserves `SessionStart` for the
opener, which is told to add nothing else. Running both means two frameworks
narrating the same first turn and disagreeing about what happens next. Install it instead
of Mellu.mate, or alongside it knowingly, but not because a catalogue suggested it.

### rebelytics/one-skill-to-rule-them-all

Same shape of problem, recorded in `skills/registry.json` with the full reasoning.

### Donchitos/Claude-Code-Game-Studios

The most-starred game-development set on GitHub (MIT, around 43,000 stars, checked 2026-12-16):
49 agents and 78 workflow skills that model a whole game studio. Same shape of problem as
superpowers: it is a framework with its own way of running a project, and the 72 skill
descriptions alone cost more per turn than all of Mellu.mate. For engine knowledge without a
second framework, take one engine plugin from the game development section above.

### alirezarezvani/claude-skills

380 skills in one 22MB repository, spanning engineering, marketing, compliance, finance
and more. Breadth is the problem: descriptions that broad overlap each other, and the
wrong skill grabs the turn. Take a focused set from above instead.
