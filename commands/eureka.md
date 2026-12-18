---
description: Get ideas from several viewpoints at once, or a verdict between options
argument-hint: "<a question, or the options to choose between>"
disable-model-invocation: true
allowed-tools: Agent, Read, Glob, Grep
---

Question: `$ARGUMENTS`

Several small helpers think about this at once, each from a different viewpoint and none seeing
the others. Then you throw out what does not hold up and recommend. One answer from you would
start from your first thought and stay near it.

With no question, ask for one in a sentence and stop.

## 1. Pick the kind

- **Open**: "what should I add next?", "what could I call it?", "how do I get more visitors?"
- **A choice**: "A or B?", "should I charge for it?" (for that one, the options are yes and no)

If it has one right answer that you can look up or work out, such as a fact or an error, answer
it directly, say in one line that it did not need this, and start no helper.

## 2. Write the brief

Read `docs/PRD.md` and `docs/STATE.md` if they exist (`.claude/easyclaude.json` says where, if
they moved), and the README's first part. Open nothing else unless the question is about it.

Then write at most 150 words: what the project is, who uses it, **what it already does**, and
any limit the user gave (time, money, things they do not want). Helpers know nothing but this.
Never put keys, passwords or anybody's private details in it.

**Facts only. Do not write what is missing, what is weak, or what you would do.** A gap in the
brief comes back as everyone's idea: in the first trial, a brief that said the page had no video
got "make a video" from all four helpers. Keep such thoughts for step 4.

## 3. Start the helpers, all in one message

Use the `mellu:mellu-thinker` agent for each. Never another agent type: an ordinary helper loads
about five times as much before it starts. Never on Haiku. Each prompt holds the question in the
user's words, the brief, one viewpoint, and the shape of the answer.

**Open: four helpers.** Pick the four viewpoints that fit the question best:

| viewpoint | what to tell the helper |
|---|---|
| the person it is for | You are the person who would use this, on your first day with it. |
| backwards | First work out how to make this fail for certain. Then turn each answer around. |
| another field | Take something that works in a different field (a kitchen, a hospital, a game, a shop) and say what it becomes here. |
| the smallest version | You have one afternoon and no money. Use what is already there. |
| the doubter | You have seen ten of these fail. What would have to be true for this one not to? |
| five years on | It worked. Look back: what did it do early that others did not? |

Ask for four ideas each: the idea in one sentence, and why it matters to the person in one more.

**A choice: one helper for each option, at most four, plus one more.** Each makes the strongest
honest case for its own option: its three best reasons, the one thing most likely to go wrong,
and what would have to be true for it to be the right pick. The extra one is a stranger who has
never heard of the project: what they would expect, and what would confuse them.

## 4. Judge, yourself

Start no more helpers. Go through everything that came back:

- **Drop what the project already does.** Check the code or the docs when you are not sure. This
  is the commonest fault.
- Merge the same idea said twice. Two viewpoints that reached it separately are a good sign: say so.
- Name a trap as a trap: it sounds good and costs more than it gives. One line on why.
- Do not add an idea of your own as if a helper had it. If you have a better one, say it is yours.

## 5. Answer

In the user's language, in plain words, short enough to read in a minute:

- **Open**: the one to three best, best first. For each: what it is, why it fits this project, what
  it would take, and the first step. Then up to five others in one line each, and the traps.
- **A choice**: your pick first, with the reason that decided it. Then the best argument against
  your pick, and what would change your mind. Give a verdict: "it depends" is not one.

End with one question: which one to go on with. Build nothing in this command, and write no file.
If they pick one, it goes through planning like any other request.
