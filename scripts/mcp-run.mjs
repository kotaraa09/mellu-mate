#!/usr/bin/env node
// Starts one of the MCP servers that come with Mellu.mate (bundled-mcp.mjs), for the
// plugin's .mcp.json:  node mcp-run.mjs <name>
//
// Why not "command": "npx" in .mcp.json: on Windows npx is npx.cmd, which a program can
// start only through cmd.exe, and an npx entry there fails to connect. Node is on every
// machine that runs this plugin's hooks, and npm's own npx-cli.js sits beside it, so the
// server starts the same way everywhere. Where that file is not found, npx is started from
// PATH; the arguments are this file's own constants, never anything a user typed.
//
// Only names in BUNDLED start. stdin and stdout are the server's, untouched: they carry
// the MCP messages.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BUNDLED } from './bundled-mcp.mjs';

const server = BUNDLED.find((s) => s.name === process.argv[2]);
if (!server) {
  console.error(`mcp-run: unknown server "${process.argv[2] ?? ''}". Known: ${BUNDLED.map((s) => s.name).join(', ')}`);
  process.exit(2);
}

// npm's npx beside this node: <dir>/node_modules/npm on Windows, <prefix>/lib/node_modules/npm
// where node is <prefix>/bin/node.
const home = dirname(process.execPath);
const npxCli = [
  join(home, 'node_modules', 'npm', 'bin', 'npx-cli.js'),
  join(home, '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js'),
].find(existsSync);

const args = typeof server.args === 'function' ? server.args(process.env) : server.args;
const argv = ['-y', server.pkg, ...args];
const env = { ...process.env, ...server.env(process.env) };
const cwd = server.inProject && process.env.CLAUDE_PROJECT_DIR && existsSync(process.env.CLAUDE_PROJECT_DIR)
  ? process.env.CLAUDE_PROJECT_DIR
  : process.cwd();
const win = process.platform === 'win32';
const child = npxCli
  ? spawn(process.execPath, [npxCli, ...argv], { stdio: 'inherit', env, cwd })
  : spawn(win ? 'npx.cmd' : 'npx', argv, { stdio: 'inherit', env, cwd, shell: win });

child.on('error', (e) => {
  console.error(`mcp-run: could not start ${server.name}: ${e.message}`);
  process.exit(1);
});
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
