#!/usr/bin/env node
// Writes a copy of the panels as separate mods, to see them in a running session before a
// release.
//
//   node scripts/preview-panels.mjs <folder>
//
// <folder> is a dev-mods folder Claude Code watches: the plugin-authoring skill names it
// (~/.claude/dev-mods/<session id>), and the session asks once to turn hot reloading on.
// The copy is called mellu-preview, with its own pane ids, state and commands
// (/mellu-preview, /mellu-preview-helpers), so it runs beside an installed
// Mellu.mate without clashing. Its buttons run the installed plugin's commands. The file tree
// and Blast Radius are copied as they are, as the plugins filetree and blast-radius.
//
// Why: the panel tests read the drawn tree, not the pixels. 1.1.0 and 1.1.1 both went out
// with faults anyone would see on screen - a help box under the rows below it, divider
// lines that wrapped - because nobody looked before the release. Run this, look, then ship.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/preview-panels.mjs <dev-mods folder>');
  process.exit(1);
}
const NAME = 'mellu-preview';
const mod = join(target, NAME);

// Mellu.mate's hooks module: the entry and the files it starts.
const FILES = ['register.tsx', 'panels.tsx', 'chat-size.ts', 'savvy-progress/register.tsx', 'estimate.ts', 'estimate-hooks.ts', 'estimate-defaults.ts', 'tools-check.ts', 'update.ts', 'features.tsx', 'fresh-start.ts', 'home.ts', 'kept.ts', 'rules.ts'];
const swaps = [
  [/plugin: 'mellu'/g, `plugin: '${NAME}'`],
  [/'mellu-controls'/g, `'${NAME}-controls'`],
  [/'mellu-helpers'/g, `'${NAME}-helpers'`],
  [/'mellu-panels'/g, `'${NAME}'`],
  [/'mellu-features'/g, `'${NAME}-features'`],
  [/'mellu-fresh'/g, `'${NAME}-fresh'`],
  [/\/mellu-fresh/g, `/${NAME}-fresh`],
  [/const CONTROLS_TITLE = '⚙ Mellu'/g, "const CONTROLS_TITLE = '⚙ Mellu P'"],
  [/const FEATURES_TITLE = '☰ Features'/g, "const FEATURES_TITLE = '☰ Features P'"],
  [/pane: '◔ Progress'/g, "pane: '◔ Progress P'"],
  // A project with no plan of its own shows a sample one, so the first page can be looked at.
  [/readPlan\(\$\),/g, "readPlan($).then((t) => t ?? '## Next\\n- [ ] Send a confirmation email after each order'),"],
  // The copy has no plugins/ of its own, so it uses this repository's.
  [/\$\{\$\.plugin\.root\}\$\{KEPT_SCRIPT\}/g, `${root.replaceAll('\\', '/')}/plugins/blast-radius/scripts/kept.mjs`],
  // The copy has no scripts/ or rules/ of its own, so it uses this repository's.
  [/\$\{\$\.plugin\.root\}\$\{RULES_SCRIPT\}/g, `${root.replaceAll('\\', '/')}/scripts/project-rules.mjs`],
  [/askAboutEdited\(rules\.edited, \$\.plugin\.root\)/g, `askAboutEdited(rules.edited, '${root.replaceAll('\\', '/')}')`],
];
const sources = Object.fromEntries(FILES.map((f) => [f, readFileSync(join(root, 'hooks', f), 'utf8')]));
// Every swap must hit somewhere: one that missed would leave the real plugin's state, pane ids
// or commands in the copy, and the preview would clash with the installed Mellu.mate.
for (const [from, to] of swaps) {
  if (!FILES.some((f) => { from.lastIndex = 0; return from.test(sources[f]); })) {
    throw new Error(`hooks/ no longer contains ${from} - update the swaps in this script`);
  }
  for (const f of FILES) { from.lastIndex = 0; sources[f] = sources[f].replace(from, to); }
}
let source = sources['panels.tsx'];
// Preview only: /mellu-preview-demo fills the progress bar with a sample request, so
// the step bar and the step marks can be looked at in a session where Claude keeps no step
// list. `/mellu-preview-demo waiting` shows the same request after its turn ended, with a
// test run still going in the background, and `/mellu-preview-demo done` the same request
// finished. `typing` shows what a draft usually costs, `away` the welcome back, without
// an hour's wait, and `rules` the offer to update an older project's rules. The released plugin never has this command.
const REGISTER = `await $.command.register({ name: '${NAME}', `;
if (!source.includes(REGISTER)) throw new Error('hooks/panels.tsx: no command.register line to add the demo beside');
source = source.replace(REGISTER, `await $.command.register({ name: '${NAME}-demo', description: 'Fill the preview progress bar with a sample request' })\n    ${REGISTER}`);
const DEMO = `
  // The installed Mellu.mate draws its own bar in the same place. Two of them, one above the
  // other, is what nobody should see, so the preview's stands alone while it shows one.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    const rows = e.props.rows
    return next(rows.some((r) => r.plugin === '${NAME}') ? { ...e, props: { ...e.props, rows: rows.filter((r) => r.plugin !== 'mellu') } } : e)
  })
  on('command.run', { command: '${NAME}-demo' }, async ($, e) => {
    // The bar shows either only while no request runs, so the sample one ends first.
    if (/away|typing/.test(String(e.args ?? ''))) {
      const at = await $.clock.now()
      await update($, request, (r) => (r && (r.endedAt === null || r.waiting?.length) ? { ...r, endedAt: at, waiting: [] } : r))
    }
    if (/away/.test(String(e.args ?? ''))) {
      const cost = awayCost('claude-opus-5-5', 300000, floorNow())
      await update($, away, () => cost)
      await update($, draft, () => ({ estimate: null, limitNow: 26 }))
      return { text: 'The preview panel now shows the welcome back, with a sample of 300k tokens.' }
    }
    if (/rules/.test(String(e.args ?? ''))) {
      const edited = /edited/.test(String(e.args ?? ''))
      await update($, rulesInfo, () => ({
        news: ["Claude writes only the code you need, checks what people type in, and leaves alone what you didn't ask about.",
          'Claude knows about /mellu:phenomenal, for designs that stand out.'],
        updates: edited ? ['.claude/rules/code-standards.md'] : ['.claude/rules/workflow.md', '.claude/rules/code-standards.md'],
        edited: edited ? ['.claude/rules/workflow.md'] : [], status: 'idle' }))
      return { text: 'The preview panel now offers the newer rules, as an older project would see it.' }
    }
    if (/typing/.test(String(e.args ?? ''))) {
      await update($, draft, () => ({ estimate: { kind: 'bug', source: 'own', count: 9, usd: [0.22, 0.38], ms: [180000, 300000], fiveHour: [2, 5] }, limitNow: 26 }) as any)
      return { text: 'The preview bar now shows what a draft usually costs.' }
    }
    const waiting = /waiting/.test(String(e.args ?? ''))
    const done = /done/.test(String(e.args ?? ''))
    const now = await $.clock.now()
    const u = await readUsage($)
    await update($, request, () => ({
      text: 'Make a website for my bakery', startedAt: now - 134000, endedAt: waiting || done ? now - 2000 : null, tools: 14,
      kind: 'feature', estimate: { kind: 'feature', source: 'own', count: 9, usd: [0.22, 0.48], ms: [90000, 240000], fiveHour: [2, 5] },
      ...(done ? { spentUsd: 0.42 } : {}),
      waiting: waiting ? [{ id: 'w1', label: 'Run the tests' }] : [],
      recent: ['Read STATE.md', 'Wrote index.html', 'Changed style.css', 'Ran the checks', 'Changed page2.html'],
      costAtStart: u.costUsd === null ? null : Math.max(0, u.costUsd - 0.42),
      steps: [
        { id: 'd1', title: 'Read the plan', doing: 'Reading the plan', status: 'completed' },
        { id: 'd2', title: 'Set up the project', doing: 'Setting up the project', status: 'completed' },
        { id: 'd3', title: 'Build page 1', doing: 'Building page 1', status: 'completed' },
        { id: 'd4', title: 'Build page 2', doing: 'Building page 2', status: done ? 'completed' : 'in_progress' },
        { id: 'd5', title: 'Add the contact form', doing: 'Adding the contact form', status: done ? 'completed' : 'pending' },
        { id: 'd6', title: 'Check every page', doing: 'Checking every page', status: done ? 'completed' : 'pending' },
      ],
    }))
    await update($, usage, () => u)
    // \`/mellu-preview-demo helpers\` adds one helper in each uniform, half still at work.
    if (/helpers/.test(String(e.args ?? ''))) {
      const jobs = [
        ...['Fix the checkout bug', 'Test the cart', 'Research cake prices', 'Ideas for the home page', 'Check the branch diff', 'Plan the delivery calendar',
          'Write the README for the shop', 'Explain the order flow', 'Make the shop page look better', 'Analyze last month sales', 'Remove unused files', 'Publish the site',
          'Find where discounts are checked', 'Fetch the menu page', 'Promote the new cake', 'Build the second level', 'Look for leaked passwords', 'Translate the menu',
          'Trim the intro video', 'Make the home page faster', 'Build the booking form', 'Pineapple'].map((t) => ['general-purpose', t]),
      ]
      await update($, helpers, () => jobs.map(([type, description], i) => ({
        id: 'demo' + i, type, description, model: 'claude-sonnet-5-5', status: i % 2 ? 'done' : 'running',
        startedAt: now - 60000 - i * 9000, ...(i % 2 ? { endedAt: now - 5000 } : {}),
        contextTokens: 20000 + i * 7000, contextMax: 1000000, tokens: 30000 + i * 5000, costUsd: 0.04 + i * 0.03, steps: 3 + i, round: 1,
      })))
    }
    return { text: 'The preview progress bar now shows a sample request.' }
  })
}
`;
const end = source.lastIndexOf('}');
source = source.slice(0, end) + DEMO.trimStart().replace(/^/, '') + source.slice(end + 1);

let types = readFileSync(join(root, 'types', 'index.d.ts'), 'utf8').replace(/^(\s*)mellu: \{/m, `$1'${NAME}': {`);
if (!types.includes(`'${NAME}': {`)) throw new Error('types/index.d.ts: no "mellu: {" entry to rename');

const write = (rel, text) => {
  mkdirSync(dirname(join(mod, rel)), { recursive: true });
  writeFileSync(join(mod, rel), text);
};
write('.claude-plugin/plugin.json', JSON.stringify({
  name: NAME, version: '0.0.0', description: 'A preview of the Mellu.mate panels', types: './types/index.d.ts',
}, null, 2) + '\n');
write('hooks/hooks.json', JSON.stringify({ modules: ['./register.tsx'] }, null, 2) + '\n');
sources['panels.tsx'] = source;
for (const f of FILES) write(`hooks/${f}`, sources[f]);
write('types/index.d.ts', types);
// The file tree and Blast Radius are plugins of their own. Blast Radius loads under its own
// name. The file tree installs with Mellu.mate since 1.2.1, so its copy is renamed the way the
// panels are: under the same name the installed one answers, and the preview shows nothing new.
const copyPlugin = (plugin, to) => cpSync(join(root, 'plugins', plugin), join(target, to), {
  recursive: true,
  filter: (src) => !/[\\/]\.claude-plugin[\\/]types([\\/]|$)/.test(src) && !src.endsWith('.test.ts'),
});
copyPlugin('blast-radius', 'blast-radius');
const TREE = 'filetree-preview';
copyPlugin('filetree', TREE);
const storeSwap = [/plugin: 'filetree'/g, `plugin: '${TREE}'`];
const treeSwaps = {
  'hooks/register.tsx': [
    storeSwap,
    [/const PANE = 'filetree'/g, `const PANE = '${TREE}'`],
    [/name: 'filetree'/g, `name: '${TREE}'`],
    [/command: 'filetree'/g, `command: '${TREE}'`],
  ],
  'hooks/consts.ts': [[/const PANE = 'filetree'/g, `const PANE = '${TREE}'`]],
  'hooks/store.ts': [storeSwap],
  'hooks/root.ts': [storeSwap],
  'hooks/jump.ts': [storeSwap],
  'hooks/util.ts': [[/title: '▤ File tree'/g, "title: '▤ File tree P'"]],
  'types/index.d.ts': [[/^(\s*)filetree: \{/m, `$1'${TREE}': {`]],
  '.claude-plugin/plugin.json': [[/"name": "filetree"/, `"name": "${TREE}"`]],
};
for (const [rel, list] of Object.entries(treeSwaps)) {
  let text = readFileSync(join(target, TREE, rel), 'utf8');
  for (const [from, to] of list) {
    from.lastIndex = 0;
    if (!from.test(text)) throw new Error(`plugins/filetree/${rel} no longer contains ${from} - update the swaps in this script`);
    text = text.replace(from, to);
  }
  writeFileSync(join(target, TREE, rel), text);
}
console.log(`Wrote ${mod}, with ${TREE} and blast-radius beside it. They load when this turn ends, ` +
  `once hot reloading is on; /${NAME} reopens the control panel, and /${TREE} the file tree.`);
