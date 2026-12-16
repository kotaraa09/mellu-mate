// The MCP servers that come with Mellu.mate. They were picked by hand as the ones every
// project gets something from: a real browser to check the app, design references from
// real sites, and a map of the project's own code. The plugin's .mcp.json starts each one
// through mcp-run.mjs, which reads this list, and /mellu:connect names them instead of
// adding them.
//
// Their tools cost little until used: Claude Code loads only the tool names at the start of
// a session and the rest when a tool is needed (tool search, on by default). Each can be
// switched off in /mcp without removing the plugin.
//
// Every version is pinned: a server tracking "latest" is unreviewed third-party code
// arriving on the user's machine between one session and the next.
//
// No dependencies: node: builtins only, same rule as the rest of scripts/.
export const BUNDLED = [
  {
    name: 'playwright',
    what: 'drive a real browser - click through the app, screenshot it, check it works',
    pkg: '@playwright/mcp@0.0.87',
    args: [],
    env: () => ({}),
  },
  {
    name: 'inspo',
    what: 'real sites worth copying from - search 800+ of them for design references',
    pkg: 'inspo-mcp@0.2.0',
    args: [],
    // Its 9-tool profile: search, one screen, its design system, reference components and
    // the filter list, the whole read-a-reference path. INSPO_PROFILE=full in the
    // environment Claude Code starts in brings back the other six.
    env: (e) => ({ INSPO_PROFILE: e.INSPO_PROFILE || 'lite' }),
  },
  {
    name: 'graft',
    what: 'a map of your own code - find code and trace callers without reading files',
    pkg: '@trailhq/trail-code@0.30.5',
    // Started in the project, where it looks for the map. Without one, its tools answer
    // "no graph found" until `npx -y @trailhq/trail-code@0.30.5 build` runs there.
    args: ['mcp'],
    inProject: true,
    // It sends usage events to its makers unless told not to. Nobody chose that by
    // installing Mellu.mate, so the copy that comes with it does not.
    env: () => ({ DO_NOT_TRACK: '1' }),
  },
];

export const GRAFT_BUILD = 'npx -y @trailhq/trail-code@0.30.5 build';
