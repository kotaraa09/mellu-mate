---
description: Cut, join, shrink or caption a video, or make a silent loop for a website
argument-hint: "<the video, and what to do with it>"
disable-model-invocation: true
allowed-tools: Read, Write, Edit, Glob, Bash(node:*)
---

The request: `$ARGUMENTS`

This edits videos the user already has, on this computer, for free. It makes no new footage:
for that, `/mellu:generate-asset`.

## 1. Find the video and look at it

With no file named, look for `.mp4`, `.mov`, `.webm` and `.mkv` in the project. One: use it.
Several: ask which. None: ask the user to drop it into the project's folder.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/video.mjs info "my clip.mov"
```

Read the pictures it saves, so you know what is in it. You cannot hear it: say so when the
request depends on what is said or sung.

If FFmpeg is missing, the script says how to get it. Ask first, and install only after a yes.

## 2. Do it

| They want | Run |
|---|---|
| only a part, or the start or end gone | `trim <file> --from 0:05 --to 1:10` |
| several as one | `join <first> <second> ...` |
| a smaller file, or one that fits a limit (email, LINE, Discord) | `shrink <file> --mb 25` |
| words on the picture | `caption <file> --srt words.srt` |
| a moving background for a page | `loop <file> --from 0:03 --to 0:10` |

Each one makes a new file beside the original, which stays as it is. Several jobs on one video
run in this order: trim, join, caption, shrink. Give the last one a name that says what it is, with
`--out "shop opening.mp4"`, and delete the files your own earlier steps made once it is right.

**Captions need the words and when they are said.** You cannot hear them. Ask for either a
caption file (YouTube Studio makes one from any upload, and lets them download it) or the
words with rough times. Then write the `.srt`: at most two lines each, about 35 letters a line,
on screen for at least a second and a half, broken where a speaker would breathe. For Thai, break
between phrases, never inside a word (`${CLAUDE_PLUGIN_ROOT}/reference/thai.md`). Words that stay
for the whole video are one caption, from 0 to its length. Count times from the trimmed video.

**A limit:** Gmail takes 25 MB, and others differ. If they name an app and not a size, ask how
large, or use 25.

## 3. Check it

The script opens the result and lists what is wrong with it. Read every picture before
you run the next step, which replaces them: the right part, nothing stretched, captions whole and easy to read, not over a face. For a loop, put it in
a page and look there too.

If it is not right, change the numbers and run it again, then delete your own failed try. Never
delete or rename the original.

## 4. Tell them

What the new file is called, how long and how large it is, and what you could not check: the
sound, always. Ask them to play it once.

Keep videos out of the saved project unless the app uses them: over 50 MB GitHub complains, and
over 100 MB it refuses.
