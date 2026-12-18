#!/usr/bin/env node
// The UserPromptSubmit hook: tells Claude when the conversation has grown long enough to
// cost more than the task in hand.
//
//   node prompt-check.mjs     the hook - reads hook JSON on stdin, prints hook JSON or nothing
//
// Every step of a turn re-reads the whole conversation. Measured on one small task, a
// fresh conversation cost $0.18 and a long one $1.25, and the reading alone was nine times
// more. Mellu.mate keeps the plan in docs/STATE.md and the opener reads it back, so a fresh
// conversation loses nothing - but only the user can type /clear or /compact. In cheap mode
// (/mellu:cheap, /mellu:cheap-session, or an armed cheap session) this hook
// measures the conversation from the session file, and in a long one tells Claude not to
// start the task and to ask for /clear or /compact first.
//
// Outside cheap mode the control panel says when a conversation is long (hooks/chat-size.ts),
// and costs no tokens. Until then this hook asked Claude to say it after the task, which cost
// tokens in a conversation that was already expensive.
//
// It prints nothing on every other prompt, so it costs no tokens there.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { markLater } from './later-memo.mjs';
import { languageReminder, writesNonLatin, withLanguage } from './language.mjs';
import { cheapArmed } from './personal.mjs';
import { locations } from './locations.mjs';
import { isGo, isOpen as planningOpen, isSetup, close as closePlanning, open as openPlanning, typesPlanningSkill, SETUP_GO, PLAN_MODE } from './plan-gate.mjs';
import { markBug } from './bug-test.mjs';
import { markTurn } from './turn-check.mjs';
import { skippedNote } from './skipped-hooks.mjs';

// History, in tokens, beyond what the session's first request carried. That first request
// is Claude Code's own prompt, tools and project files - a floor no /clear removes - so it
// is subtracted rather than guessed, and a user with many MCP servers is not penalised.
export const CHEAP_LIMIT = 20_000;

const CHEAP_COMMAND = /^\s*\/mellu:cheap(-session)?\b/;

// Context size of each main-thread request, from the usage Claude Code writes per reply.
export function historyTokens(transcriptPath) {
  let text;
  try { text = readFileSync(transcriptPath, 'utf8'); } catch { return null; }
  const sizes = [];
  for (const line of text.split('\n')) {
    if (!line.includes('"usage"')) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const u = entry?.message?.usage;
    if (entry.type !== 'assistant' || entry.isSidechain || !u) continue;
    sizes.push((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0));
  }
  if (!sizes.length) return 0;
  // After /compact the context shrinks in the same file, so the smallest request so far is
  // the floor, not the first one.
  return Math.max(0, sizes[sizes.length - 1] - Math.min(...sizes));
}

// What the user typed, without what Claude Code wrapped around it. A helper's report, a
// background task's result and the harness's own reminders arrive through this same hook,
// inside these tags. On 2026-10-04 a code reviewer's report reached it as a prompt, and its
// words - "fails", "finish the rest" - told Claude that the user had reported a bug and
// asked for several tasks. The user had written neither. Every matcher below reads only
// what is left.
// The desktop app wraps its own requests the same way, under names of its own:
// <create-pr-command>, <ci-monitor-event>, <side-sessions-event>. Read as the user's words,
// "Create a pull request" was taken for a feature request (2026-12-16), so any tag ending in
// -command or -event goes too. <command-name>, a slash command the user typed, stays.
const WRAPPED = /<(system-reminder|task-notification|agent-message|local-command-[a-z]+|[a-z][a-z-]*-(?:command|event))\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
export const userWords = (prompt) => String(prompt ?? '').replace(WRAPPED, ' ').trim();

// A bug report in plain words. The outcome benchmark (scripts/bench.mjs) found that with
// Mellu.mate loaded, Claude fixed "the checkout breaks" in one edit and wrote no test in
// two runs of three, where Claude with no plugin wrote one every time. The debug skill
// says to write that test, and a rule in workflow.md said it too - but neither loads
// when Claude decides the fix is too small to need them, and here it decided that before
// it read either. This line arrives with the message, before anything is decided.
// English and Thai, the two languages this project is written in; a miss costs nothing
// but the nudge.
const BUG_REPORT = new RegExp([
  /(?<![a-z])(bugs?|broken|breaks?|crash(es|ed|ing)?|errors?|exceptions?|fail(s|ed|ing)?|wrong)(?![a-z])/.source,
  /(?<![a-z])(doesn'?t|does not|isn'?t|is not|won'?t|stopped|not) work/.source,
  'พัง', 'ไม่ทำงาน', 'ใช้ไม่ได้', 'ใช้งานไม่ได้', 'บั๊ก', 'ผิดพลาด',
  // ค้าง is "it hangs", but also "still to do": งานที่ค้าง is the pending work, and asking
  // for it read as a bug report. Those two senses are told apart by the word before it.
  /(?<!งาน|ที่|เรื่อง)ค้าง(?!ไว้|คา)/.source,
  // Slow, frozen, gone: common ways to say it is broken that went unread (2026-12-16 audit).
  // "slow down the animation" and "slow-motion" ask for a change; ช้าๆ is "slowly".
  /(?<![a-z])(?:is|are|so|too|very|really|super|got|gets|getting|runs?|loads?)\s+(?:\w+\s+)?slow(?![a-z-])|(?<![a-z])slow to (?:load|open|start|respond)|(?<![a-z])(?:freez(?:es|ing)|frozen|unresponsive|laggy|lags)(?![a-z])/.source,
  /(?:โหลด|เปิด|ทำงาน|ตอบสนอง|รัน|แสดงผล|เว็บ|แอป)\S{0,6}ช้า(?!ๆ)|ช้ามาก|ช้าเกินไป/.source,
  // ไม่ขึ้น / ไม่แสดง: "doesn't show up", but not after ให้ ("make it not show": a request)
  // and not ไม่ขึ้นอยู่กับ ("doesn't depend on").
  /(?<!ให้[^\s]{0,20})ไม่(?:ขึ้น(?!อยู่กับ)|แสดง|ตอบสนอง)/.source,
  // "Can't get into / press / open / pay ...", with what it is on between, as Thai writes it;
  // not after ให้: ทำให้ซื้อไม่ได้ตอนสินค้าหมด asks for a change.
  /(?<!ให้[^\s]{0,20})(?:เข้า|เปิด|กด|ล็อกอิน|โหลด|จ่าย|ซื้อ|สมัคร|บันทึก|ส่ง|อัปโหลด|ดาวน์โหลด)[^\s]{0,20}ไม่ได้/.source,
  'แครช', 'เด้งออก',
].join('|'), 'i');
// An error the user asks to add or show is a feature, not one they hit: "add an error
// message when the email is empty" got the debug line. A sentence is dropped only when it
// opens with the request and the error follows within a few words, so "it shows an error
// when I pay" is still a bug report, and so are "Add to cart gives an error" and "Log in
// fails", where the verb is the name of a button. The whole sentence goes, because "show an
// error if the code is wrong" says "wrong" too. Thai has no sentence marks and drops the
// subject, so "แสดงข้อผิดพลาด..." may be "it shows an error"; only "add", "put" and "make it
// show" count there.
const ASKS_FOR_ERROR = new RegExp([
  /(?:^|[.!?\n])\s*(?:(?:also|and|then|please|let's|can you|could you|would you|i want you to|i'd like you to)\s+)*(?:add|show|display|create|write|handle|return|throw|raise|log)\s+(?:(?:a|an|the|some|any|more|better|clear|clearer|friendly|helpful|proper|nice|nicer|custom|inline|validation)\s+){0,3}errors?(?![a-z])[^.!?\n]*/.source,
  /^\s*(?:ช่วย|รบกวน)?\s*(?:เพิ่ม|ใส่|ให้แสดง|ทำให้แสดง)[^.!?\n]*?(?:errors?|ผิดพลาด)[^.!?\n]*/.source,
].join('|'), 'gi');
// Said not to be a bug: "I wouldn't call it bug" got the debug line (2026-12-16).
const NOT_A_BUG = /(?<![a-z])(?:not|isn'?t|is not|wouldn'?t call (?:it|this|that)|would not call (?:it|this|that)|no)\s+(?:a\s+|an\s+|really\s+a\s+)?bugs?(?![a-z])|ไม่ใช่บั๊ก|ไม่ได้เป็นบั๊ก/gi;
export const looksLikeBug = (prompt) => {
  const words = userWords(prompt);
  return !/^\s*\//.test(words) && BUG_REPORT.test(words.replace(NOT_A_BUG, ' ').replace(ASKS_FOR_ERROR, ' '));
};
// "Run it once before the fix" is Superpowers' red step: a test written after the fix can
// pass with or without it, and then it protects nothing.
const BUG_NUDGE = 'Mellu.mate: this reads like a bug report. Use the debug skill: find the ' +
  'cause before you edit, and add a test that fails without the fix. Run that test once ' +
  'before you fix the code, and see it fail. A one-line fix gets its test too.';

// A new feature. A beginner's request leaves out what they take for granted: in the
// benchmark's sold-out task, "add a way to mark a plant as sold out" got a label on the
// page in every plain run at the beginner wording, and a shopper could still buy the plant.
// Expert wordings, which ask what else the feature should change, passed every run. This
// is that question, from Feature Dev's clarifying phase, sent with the message: a rule in
// a skill did not change behaviour in earlier tests, and a line here did.
const FEATURE = new RegExp([
  // "I want you to read..." or "I want to undo..." asks for work, not a feature: the verb
  // after it decides, and the words above catch the ones that build (2026-12-16).
  /(?<![a-z])(add|adding|build|create|implement|support|allow|enable|let (me|users?|shoppers?|customers?|people|visitors?)|i (want|need|would like|'d like)(?! (you )?to(?![a-z]))|we need(?! (you )?to(?![a-z]))|can you make|could you make)(?![a-z])/.source,
  'เพิ่ม', 'อยากให้มี', 'อยากได้', 'ทำระบบ', 'สร้าง',
].join('|'), 'i');
// "Add a test" or "add a comment" is not a feature with consequences elsewhere.
const NOT_A_FEATURE = /(?<![a-z])(add|write|create)\s+(a |an |some |more )?(tests?|comments?|docs?|documentation|logging|logs?|types?)(?![a-z])/i;
export const asksForFeature = (prompt) => {
  const words = userWords(prompt);
  return !/^\s*\//.test(words) && !/\?\s*$/.test(words) && FEATURE.test(words) &&
    !NOT_A_FEATURE.test(words) && !looksLikeBug(words);
};
const FEATURE_NUDGE = 'Mellu.mate: this asks for a feature. Before you build it, say in one ' +
  'or two lines what else in the project it must change for the user to get what they mean: ' +
  'where the new thing must also be checked, refused, saved or shown. Build those too, or ' +
  'ask if one is unclear.';

// Work left for later. The next session sees only the project, so anything not written to
// docs/STATE.md is gone. In the two-session benchmark a beginner asked for five changes
// and "just the first one today"; one run of three wrote the other four nowhere, and the
// two that did put them below older tasks, where the next session never reached them.
//
// Only work left for Claude counts: the word alone took "I'll check the preview later" for a
// task, wrote it into the plan, and sent the turn back once (2026-12-16). So a time word
// counts beside "the rest", a verb of work, or "leave/save ... for", and what the user says
// they will do themselves ("I'll...", "let me...", ผม/ฉัน...) is dropped first.
const WHEN = '(?:tomorrow|later|next time|another day|next week|some other time)';
const LATER = new RegExp([
  `(?<![a-z])(?:the rest|the others|everything else|remaining)(?![a-z])[^.?!\\n]{0,40}(?<![a-z])${WHEN}(?![a-z])`,
  `(?<![a-z])${WHEN}(?![a-z])[^.?!\\n]{0,40}(?<![a-z])(?:the rest|the others|everything else|remaining)(?![a-z])`,
  `(?<![a-z])(?:do|finish|build|make|fix|add|continue|complete|handle|tackle|implement|work on)(?![a-z])[^.?!\\n]{0,40}(?<![a-z])${WHEN}(?![a-z])`,
  `(?<![a-z])(?:leave|save|keep|park|push)(?![a-z])[^.?!\\n]{0,40}(?<![a-z])(?:for|till|until) ${WHEN}(?![a-z])`,
  // Thai: the rest, or a verb of work, beside a time word, either way round.
  '(?:ที่เหลือ|อันอื่น|ทำ|แก้|สร้าง|เพิ่ม|ต่อ)[^\\n]{0,20}(?:พรุ่งนี้|ทีหลัง|คราวหน้า|วันหลัง|ครั้งหน้า)',
  '(?:พรุ่งนี้|ทีหลัง|คราวหน้า|วันหลัง|ครั้งหน้า)[^\\n]{0,20}(?:ที่เหลือ|ค่อยทำ|ทำต่อ)',
].join('|'), 'i');
// What the user will do themselves: from "I'll" (or "I will", "let me", ผม/ฉัน/หนู) to the
// end of its clause.
// end of its clause. Not a clause that asks something of Claude: "I'll need you to finish
// the rest tomorrow", ผมอยากให้ทำที่เหลือพรุ่งนี้.
const OWN_WORK = /(?<![a-z])(?:i'll|i will|i might|i'm going to|i am going to|let me)(?![a-z])(?![^.?!,;\n]*(?<![a-z])you(?![a-z]))[^.?!,;\n]*|(?:เดี๋ยว)?(?:ผม|ฉัน|หนู|ดิฉัน)(?![^\n]{0,8}ให้)(?:จะ)?[^\n]{0,30}?(?:เอง|ทีหลัง|พรุ่งนี้|คราวหน้า|$)/gi;
export const leavesWorkForLater = (prompt) => {
  const words = userWords(prompt);
  return !/^\s*\//.test(words) && LATER.test(words.replace(OWN_WORK, ' '));
};
const laterNudge = (date, plan) => 'Mellu.mate: the user is leaving part of this for another ' +
  `session, and that session will not see this conversation - only ${plan} carries ` +
  'over. Before you end this turn, put every item they asked for and you did not finish at ' +
  `the top of ## Next, in their words, each ending with "(asked ${date})".`;

// "Finish the rest." build-task says to go on to the next task when the user asked for
// several, and on day two of the benchmark Claude still built one and asked "want me to
// continue?" in two runs of three. The same line, arriving with the message, is what
// worked for bug fixes.
const FINISH = new RegExp([
  /(?<![a-z])(finish|complete|do|build)(?![a-z])[^.?!]{0,30}(the rest|everything|all of (it|them)|them all|remaining)/.source,
  /(?<![a-z])the rest of (it|them|what|the)(?![a-z])/.source,
  'ที่เหลือ', 'ให้เสร็จ', 'ให้ครบ',
].join('|'), 'i');
export const asksToFinishSeveral = (prompt) => {
  const words = userWords(prompt);
  return !/^\s*\//.test(words) && FINISH.test(words);
};
const FINISH_NUDGE = 'Mellu.mate: the user asked you to finish several tasks. Do them one ' +
  'after another in this turn, each checked and ticked off before the next. Do not stop to ' +
  'ask whether to go on; stop when all are done, or at the first one that fails.';

// A piece of interface that free libraries already do well. A user trying Mellu.mate on
// 2026-09-30 found features built by hand where a library existed, and the debugging and
// restyling that followed. plan-feature says to name one, but the plan is skipped for small
// work, and here the decision is made before any skill loads. "map" is matched as a word, so
// a sitemap is not one; a miss costs one line.
const SOLVED_PIECE = new RegExp([
  /(?<![a-z.])(calendars?|date ?pickers?|maps?|charts?|graphs?|rich ?text|wysiwyg|drag(-| and | ?& ?)drop|carousels?|sliders?|video players?|audio players?|file uploads?|markdown editors?|code editors?|pathfinding|physics engine)(?![a-z])/.source,
  'ปฏิทิน', 'แผนที่', 'กราฟ', 'แผนภูมิ', 'ลากวาง', 'อัปโหลด',
].join('|'), 'i');
export const asksForSolvedPiece = (prompt) => {
  const words = userWords(prompt);
  return !/^\s*\//.test(words) && SOLVED_PIECE.test(words);
};
const LIBRARY_NUDGE = 'Mellu.mate: this asks for something free, open-source libraries already do ' +
  'well. Before writing it yourself, name one widely used library for it, with its licence and ' +
  'one line on why it fits, and ask the user before adding it. Prefer MIT, BSD or Apache-2.0, ' +
  'and nothing that needs a paid account.';

// The lines above are English. language.mjs adds the user's language to them; see there.
export { writesNonLatin };

// The transcript's size, without reading it; 0 when there is none to look at.
const transcriptBytes = (path) => {
  try { return path ? statSync(path).size : 0; } catch { return 0; }
};

function say(context) {
  if (context) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context },
    }));
  }
}

function main() {
  let payload = {};
  try { payload = JSON.parse(readFileSync(0, 'utf8')); } catch { return; }
  const root = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  // Only what the user typed: see userWords. A message that was all wrapper came from a
  // helper or the harness, not the user, so nothing here applies to it - not even the
  // long-conversation advice, which would hold a cheap session's work on a report.
  const prompt = userWords(payload.prompt);
  if (!prompt && String(payload.prompt ?? '').trim()) return;
  // A plain "start building", typed: the user's own go, for a session that shows no form.
  // See plan-gate.mjs.
  // The go that ends setup brings back its skill offer, as the form's go does.
  let go = null;
  // A planning skill the user typed holds the build until their Ready?, as one Claude loads.
  if (typesPlanningSkill(prompt) && !planningOpen(root, Date.now(), payload.session_id ?? null)) {
    openPlanning(root, { session: payload.session_id ?? null });
  }
  if (isGo(prompt) && planningOpen(root, Date.now(), payload.session_id ?? null)) {
    go = isSetup(root) ? SETUP_GO : null;
    closePlanning(root);
  }
  // A cheap-session file that came with the repo is not this user's; see personal.mjs.
  const cheap = CHEAP_COMMAND.test(prompt) || cheapArmed(root);
  // Not in cheap mode: its contract asks for the smallest fix that works, and says so.
  // The plan file is docs/STATE.md unless the project moved it; see locations.mjs.
  const plan = locations(root).state;
  const later = leavesWorkForLater(prompt) && existsSync(join(root, plan));
  // The Stop hook holds the turn once if the plan file is still unchanged. See later-memo.mjs.
  if (later) markLater(root, payload.session_id);
  // What was broken, as it was: bug-test.mjs tries the new test on it when the turn ends.
  const isBug = !cheap && looksLikeBug(prompt);
  if (isBug) markBug(root, payload.session_id);
  // Where this turn starts, for the done check's test and changed-file checks; see turn-check.mjs.
  markTurn(root, payload.session_id);
  const nudges = [
    // Another plugin kept Claude Code from running ours: the user hears it once. See skipped-hooks.mjs.
    // Never at the cost of the message: a failure here says nothing.
    (() => { try { return skippedNote(payload.transcript_path, payload.session_id); } catch { return null; } })(),
    go,
    // Typed, the skill never passes through the Skill tool, where plan-gate.mjs says this.
    payload.permission_mode === 'plan' && typesPlanningSkill(prompt) ? PLAN_MODE : null,
    isBug ? BUG_NUDGE : null,
    // Not in cheap mode either: it asks for the smallest change that works.
    !cheap && asksForFeature(prompt) ? FEATURE_NUDGE : null,
    // Only where there is a state file to write to. In cheap mode too: forgetting the rest
    // of the request is not a saving.
    later ? laterNudge(new Date().toLocaleDateString('en-CA'), plan) : null,
    // Not in cheap mode, which does one thing per turn on purpose.
    !cheap && asksToFinishSeveral(prompt) ? FINISH_NUDGE : null,
    // In cheap mode too: an existing library is usually the smaller change.
    asksForSolvedPiece(prompt) ? LIBRARY_NUDGE : null,
  ].filter(Boolean);
  // With nothing else to say, a long session still gets the user's language; see language.mjs.
  const nudgeText = withLanguage(nudges.join('\n\n'), prompt) || languageReminder(prompt, transcriptBytes(payload.transcript_path));
  // Outside cheap mode there is nothing to measure, so the transcript - which can run to
  // megabytes - is not read here. skipped-hooks.mjs reads only what it gained since the last message.
  if (!cheap) return say(nudgeText);
  const history = payload.transcript_path ? historyTokens(payload.transcript_path) : null;
  if (history === null) return say(nudgeText);
  const k = `about ${Math.round(history / 1000)}k tokens`;

  let context = null;
  if (history > CHEAP_LIMIT) {
    context = `Mellu.mate cheap mode: this conversation already holds ${k} of history, and every ` +
      'step re-reads all of it, so it now costs more than the cheap rules save. Do not start ' +
      'the task, and do not read or edit anything this turn. ' +
      (/^\s*\/mellu:cheap-session\b/.test(prompt)
        ? 'Arm the cheap session as the command says, then stop. '
        : '') +
      "In the user's language, tell them in two or three plain sentences: type /clear (their plan " +
      `is saved in ${plan}, and the next session opens with it) or /compact (keeps a short ` +
      'summary of this conversation), then send the same request again. Keep both commands exactly ' +
      'as written.';
  }

  say([nudgeText, context].filter(Boolean).join('\n\n'));
}

// Run as the hook; imported by the tests for historyTokens.
if (process.argv[1]?.endsWith('prompt-check.mjs')) main();
