// A PostToolUse hook on the desktop app's built-in browser. Its screenshots are never larger
// than its panel (see shot.mjs for the measurements), and the tool does not say so, so Claude
// judged spacing and small text from a picture a quarter of the page's size. The first time a
// session takes one, this names the sharp way. Once: the sentence costs tokens every time.
//
// Said here and not in a rule, because a rule is paid for on every message, and most
// sessions never open a page.
//
// No dependencies: node: builtins only, same rule as verify.mjs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cheapArmed } from './personal.mjs';

// Anything wrong here must never get in the way of the tool that just ran.
try {
  const e = JSON.parse(readFileSync(0, 'utf8'));
  const root = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
  const actions = e.tool_input?.actions ?? [{ name: 'computer', input: e.tool_input }];
  const pictured = Array.isArray(actions) && actions.some((a) => /computer$/.test(a?.name ?? '') && /^(screenshot|zoom)$/.test(a?.input?.action ?? ''));
  const memo = join(tmpdir(), `mellu-shot-hint-${createHash('sha256').update(String(e.session_id)).digest('hex').slice(0, 16)}`);
  // Cheap mode promises no screenshots, so it is not offered more of them.
  if (pictured && e.session_id && !existsSync(memo) && !cheapArmed(root)) {
    writeFileSync(memo, '');
    const shot = join(dirname(fileURLToPath(import.meta.url)), 'shot.mjs').replaceAll('\\', '/');
    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: 'Mellu.mate: this browser shrinks its pictures to the size of its panel, and a larger window ' +
          'or zoom does not help. Use it to click and type. To judge how a page you are building looks, run ' +
          `\`node "${shot}" <address or .html file>\` (\`--click "<words>"\` for what a press opens) and Read the pictures: ` +
          'they are sharp, at computer and phone size.',
      },
    }));
  }
} catch { /* no hint */ }
