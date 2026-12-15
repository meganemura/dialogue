#!/usr/bin/env node
// Starts the command. Node runs the TypeScript sources by type stripping, which needs Node 22.18 or later.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  process.stderr.write(`talkdeck needs Node 22.18 or later (this is ${process.versions.node}).\n`);
  process.exit(2);
}
const { main } = await import('../src/cli.ts');
const code = main(process.argv.slice(2));
if (code >= 0) process.exitCode = code;
