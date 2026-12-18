# v2.0.0 - Setup that knows your business, safer installs, and checks that catch weak tests

<!-- Notes for the v2.0.0 release, ROADMAP urgent item 4. #PR stands for the pull request
     with the README rework; put its number in, then move the text into the GitHub release and
     delete this file. -->

## Added

- Setup asks about your business itself: what you sell and at what price, opening hours, what must never happen, what a customer sees when something goes wrong, and the look you want. It writes your "Must never / Must always" rules at the top of the plan. ([#163](https://github.com/kotaraa09/mellu-mate/pull/163), [#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- Setup and planning ask whether to start only once nothing is left to ask. ([#146](https://github.com/kotaraa09/mellu-mate/pull/146))
- Your "Must never / Must always" rules come back at the start of every session and after a long chat is compacted, and win over a Fresh start note. ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- The checks after each change hold a turn whose tests got weaker, count a test run that ran no tests as failed, stop after the same check fails three times and offer to explain or go back, and say which files changed. ([#164](https://github.com/kotaraa09/mellu-mate/pull/164))
- A passing turn says what it checked, and what it did not run and when that runs. ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- An install of a package that does not exist on npm or PyPI is stopped, and a command that downloads code and runs it at once, such as `curl ... | bash`, is held, and Claude is told to save the script, read it, say what it does and ask you first. ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- Mellu.mate tells you once when another plugin keeps Claude Code from running its checks, and names that plugin. ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- After a bug fix, the new test is tried on the code from before the fix; a test that would not catch the bug is sent back. Plan mode needs one yes. ([#162](https://github.com/kotaraa09/mellu-mate/pull/162))
- A new control panel, setup that runs by itself in a project with code, better Thai, a picture of how your app works (`/mellu:blueprint`), and video editing (`/mellu:montage`). ([#161](https://github.com/kotaraa09/mellu-mate/pull/161), [#146](https://github.com/kotaraa09/mellu-mate/pull/146))
- A command that would wipe a database or delete many files is held, a copy is offered first, and a trash keeps what you chose to keep. ([#160](https://github.com/kotaraa09/mellu-mate/pull/160))
- Projects set up with older rules are offered the newer ones, without overwriting files you changed. ([#159](https://github.com/kotaraa09/mellu-mate/pull/159))
- Claude checks a web page it changed in sharp pictures, at computer and phone size. ([#156](https://github.com/kotaraa09/mellu-mate/pull/156))
- `/mellu:eureka`: ideas from several viewpoints at once, then one recommendation or a verdict between options. ([#152](https://github.com/kotaraa09/mellu-mate/pull/152), [#165](https://github.com/kotaraa09/mellu-mate/pull/165))
- Fresh start writes a note of the chat and opens a new one with it, and Welcome back says what going on costs after a break. ([#151](https://github.com/kotaraa09/mellu-mate/pull/151))
- Helpers in the progress panel dress for 21 kinds of job, up from 6. ([#158](https://github.com/kotaraa09/mellu-mate/pull/158))

## Changed

- Three commands have shorter names: `/mellu:ideas` is `/mellu:eureka`, `/mellu:how-it-works` is `/mellu:blueprint`, and `/mellu:edit-video` is `/mellu:montage`. ([#165](https://github.com/kotaraa09/mellu-mate/pull/165))
- Debug treats the cause you suggest as a guess to check and changes nothing it cannot reproduce; a finished task ends with three things to try; setup and ship write what you said but nobody checked as "The user says". ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- The session opener says it comes from Mellu.mate, instead of asking Claude to keep its instructions quiet. ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))
- The cost estimate shows on the bar above the text box while you type, priced at each model's list price. ([#154](https://github.com/kotaraa09/mellu-mate/pull/154), [#143](https://github.com/kotaraa09/mellu-mate/pull/143))
- A shared bug is fixed once where the places that use it share it; short answers stay exact. ([#155](https://github.com/kotaraa09/mellu-mate/pull/155))
- Playwright, inspo and graft ship with the plugin, and Connect adds only the keys you filled in. ([#148](https://github.com/kotaraa09/mellu-mate/pull/148))
- Up to date with Claude Code 2.1.348, with the oldest supported version named. The file tree, Savvy Progress and humanizer are updated. ([#141](https://github.com/kotaraa09/mellu-mate/pull/141), [#140](https://github.com/kotaraa09/mellu-mate/pull/140), [#145](https://github.com/kotaraa09/mellu-mate/pull/145), [#144](https://github.com/kotaraa09/mellu-mate/pull/144), [#142](https://github.com/kotaraa09/mellu-mate/pull/142))
- The README is rewritten for someone deciding whether to install: what it does, new sticker art, the install, and results from runs where both sides could run commands. Everything else moved to a guide, `docs/guide.md`. English and Thai. (#PR)
- Mellu.mate adds about 1,800 tokens to each turn in a set-up project, measured on Claude Code 2.1.352 (1,745 in 1.7.0). ([#166](https://github.com/kotaraa09/mellu-mate/pull/166))

## Fixed

- Details and the close button stay inside the progress bar. ([#157](https://github.com/kotaraa09/mellu-mate/pull/157))
- Fresh start's note reaches the new chat on Team and Enterprise accounts. ([#153](https://github.com/kotaraa09/mellu-mate/pull/153))
- The skill catalogue's install commands and costs are correct. ([#150](https://github.com/kotaraa09/mellu-mate/pull/150))
- "Later" means work left for Claude, and more Thai and English words are read as a bug report. ([#149](https://github.com/kotaraa09/mellu-mate/pull/149))
- Planning holds in projects that already have code, stale locks end, and misfiring notes stop. ([#147](https://github.com/kotaraa09/mellu-mate/pull/147))

## Update

Press Update in the control panel. Otherwise:

```
claude plugin marketplace update mellu-mate
claude plugin update mellu@mellu-mate
claude plugin update filetree@mellu-mate
claude plugin update blast-radius@mellu-mate
```

Then start a new session.
