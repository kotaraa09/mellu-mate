---
description: A picture of how your app works, with a plain-words walk through it
argument-hint: "[one part or one thing people do, to look at only that]"
disable-model-invocation: true
allowed-tools: Read, Write, Glob, Grep, Bash(node:*), Bash(git:*)
---

Only this part, if given: `$ARGUMENTS`

The owner of this app does not read code. Show them what it is made of and what happens when
someone uses it, in a page they can keep. A script draws it: you find out what is true.

## 1. Read just enough

- `docs/FEATURES.md`, `docs/ARCHITECTURE.md` and the README, where they exist
  (`.claude/easyclaude.json` says where, if they moved). They may be out of date: the code decides.
- The map of the code, if `mcp__graft__*` tools answer. If not, `git ls-files`, then the files
  where the app starts, and follow what they import.
- For each thing people do (sign in, buy, book), read the code it really goes through. That is
  where the links come from.

Never open `.env`. Stop reading when you can tell two or three stories from start to end.

With nothing built yet, say so and stop: there is nothing to draw.

## 2. Write the notes

Write `.claude/mellu-tour.json`:

```json
{
  "name": "Plant shop", "language": "en",
  "about": "People choose plants and pay. You see the orders on a page of your own.",
  "parts": [
    { "id": "cart", "name": "Cart", "kind": "screen", "what": "Shows what someone picked, and the total.", "files": ["src/cart.js"] }
  ],
  "links": [{ "from": "cart", "to": "orders", "says": "sends the order" }],
  "stories": [{ "title": "Someone buys a plant", "steps": [{ "part": "cart", "says": "They press Pay." }] }]
}
```

- **Parts:** 4 to 9, 12 at most, fewer when the app is small. Do not split one to reach a number. Each is named by what the owner would call them, not by file or
  library. `screen` is what people see, `work` is what decides and calculates, `data` is what is
  remembered, `outside` is another company's service (payment, email, maps).
- **what:** one sentence about its job. "Keeps every order, even after a restart", not "a SQLite
  table accessed through the repository layer".
- **Links:** what goes along each one, from a line you read. If you did not read it, set
  `"guess": true`, and the page shows it as a guess. When you read that two parts
  which should be joined are not, set `"missing": true` instead: the page says "not connected yet".
- **Stories:** 2 to 4, each something a real person does. Include what happens when it goes
  wrong, if the app handles that.
- Write it all in the language the user writes in, and set `language` to it (`th`, `en`). For
  one other than these two, add `words` with your own for `screen`, `work`, `data`, `outside`,
  `stories`, `files`, `guess`, `missing`, `made`, `talks` and `hint`.

## 3. Draw it and look

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/app-tour.mjs .claude/mellu-tour.json
node ${CLAUDE_PLUGIN_ROOT}/scripts/shot.mjs docs/HOW-IT-WORKS.html
```

The first refuses a file that does not exist or a part joined to nothing: fix the notes, not
the page. Read the pictures the second one takes. Delete `.claude/mellu-tour.json` afterwards.

## 4. Tell them

In a few sentences: where the page is, and that a double click opens it, the one thing about their app that
may surprise them, and anything you marked as a guess. If you saw something broken or risky on
the way, such as an order that is lost when payment fails, name it in one line and offer to fix
it. Change nothing in the app here.

The page shows the app as it is today. After a large change, they run this again.
