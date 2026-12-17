---
description: Advanced - connect MCP servers and AI providers by filling in one API-key form
argument-hint: (nothing) | status
disable-model-invocation: true
allowed-tools: Read, Write, Edit, Bash
---

Requested: `$ARGUMENTS`

**This is an advanced option.** Never run it during kickoff and never offer it unprompted.
A project works fine with no connectors at all, and every server added is third-party code
plus a prompt-injection surface. The user came here on purpose.

For `status`, run step 3 only and stop.

## 1. Show what exists

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/connect.mjs --list
```

Four groups come back, and the difference matters:

- **included with Mellu.mate** — playwright, inspo and graft. They come with the plugin and
  start in every project; there is nothing to add. One can be switched off in `/mcp`. graft
  shows no tools until the project has a map: give the user the build command the list prints.
- **needs a key** — goes into `~/.claude.json`, outside the repo, private to this user. Added
  only when its key is filled in.
- **browser sign-in only** — Figma, Notion, Linear, Slack and friends. **No script can set
  these up.** They need the interactive `/mcp` flow. Say that plainly instead of trying.
  Where the list prints an add command under a name (Higgsfield does), give the user that
  exact command, then `/mcp` to sign in, and only for a service they say they use. For Higgsfield, say in the same line that every
  generation spends credits on their account. Do not run the command for them.
- **key only, nothing wired** — Jev. The form holds the key for the project's own code to
  read. No MCP server is added, because no official one exists. If the user asks you to
  install a community Jev server, say it would receive their paid key, and that none was
  vetted. Do not install one on your own initiative.

## 2. Put the form where they can fill it

**Check `.gitignore` first, before you tell anyone to write a key anywhere.** If it does not
ignore `.env`, add it — with `!.env.example` after it, so the blank form stays tracked:

```
.env
.env.*
!.env.example
```

This step is not optional and it comes first. Everything below asks the user to paste live
credentials into a file in their repo; doing that in a repo that would commit the file is
how keys reach GitHub. If the project has no `.gitignore` at all, create one.

Then add the connector form. **You cannot read `.env.example`** — the deny rule covers
`.env.*`, which includes the example — so let the script do it. It adds the block when there is
none, and to an older block only the lines it lacks:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/connect.mjs --write-form
```

Then tell them: copy `.env.example` to `.env` (or, if `.env` exists, copy the new lines into
it), fill in a key **only** for what they already have, and leave the rest blank. Nothing is
added that they did not fill in, and a blank line is a connector that stays switched off.

**You cannot check their work.** `.env` — and every `.env.*`, the example included — is in
`permissions.deny` for both read and edit, so you cannot open it. That is deliberate: the script reads the file itself and reports only
which key *names* are filled, so a secret never enters your context. Don't try to work
around it, and don't ask them to paste a key into the chat.

The key does not reach the command line either. `claude mcp add` can only accept one
through its arguments, where any process running as that user can read it, so the script
passes a single-use placeholder and writes the real value into the config afterwards. So
never run `claude mcp add` by hand with a key in it — that is the thing this avoids.

## 3. See what got filled

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/connect.mjs --status
```

Names and present/absent only. If everything says "not set", they haven't saved `.env` yet —
say so rather than guessing at a cause.

## 4. Apply, after showing what will happen

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/connect.mjs --apply --dry-run
```

Show that output, get a yes, then run it without `--dry-run`. It adds only what the user filled
in; never add a connector they left blank, and never run `claude mcp add` for one yourself. Adding a server changes what
runs on their machine, so it gets a confirmation like any other install.

## When it does not work

Give the user one thing to do, the one in this table. After two tries at the same step, stop and
say what you saw: a third try with the same key gives the same answer.

| What you see | What it means | The one thing to do |
|---|---|---|
| "not set" for a key they filled in | the file was not saved, or the key went into `.env.example` | save `.env`, then run `--status` again |
| 401, "unauthorized", "invalid key" | the key is wrong, cut short, or was switched off | make a new key on the service's own page and paste it into `.env` |
| 403, "forbidden", "missing scope" | the key is right but may not do this | make a key with the permissions the form names |
| 429, "rate limit", "quota" | too many requests, or the plan is used up | wait an hour, or look at the plan on the service's page |
| the server is not in `/mcp` | Claude Code has not read it yet | start a new conversation |
| `/mcp` says "failed", or it times out | it could not start: often no internet, or no Node.js | open `/mcp`, choose it, and choose Reconnect |
| `/mcp` says "needs authentication" | the service wants a sign-in, not a key | choose it in `/mcp` and sign in, in the browser |

## 5. Leave the approval gate alone

Connect adds nothing to the project's `.mcp.json`. If `--status` or `--apply` says the project
still has its own copy of a server that now comes with Mellu.mate, give the user the remove
command it prints, so the server does not start twice.

**Never set `enableAllProjectMcpServers: true`,** and never suggest it. It auto-approves every
server in a committed `.mcp.json` — so cloning a repo would silently run whatever a stranger
put there. The gate existing is the reason a committed `.mcp.json` is safe to ship at all.

## 6. Close

One line per connector configured, and stop. Name a browser sign-in service only if the user
said they use it. Do not start using a newly added server in the same turn — it isn't
connected until the session restarts.
