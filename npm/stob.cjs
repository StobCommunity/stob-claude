#!/usr/bin/env node
'use strict';

// The npm entry point defaults to local planning. Use the original release
// verbatim so integrity checks and previously registered app paths still work.
const args = process.argv.slice(2);
const usage = `Stob Core • local campaign planning
  npx @stob/cli install              Claude Desktop on Mac
  npx @stob/cli install --code       Claude Code
  npx @stob/cli install --codex      Codex CLI
  npx @stob/cli install --openclaw   OpenClaw
  npx @stob/cli install --connected Add an app using an existing business code
  npx @stob/cli connect              Link an existing business in your private terminal
  npx @stob/cli update               Update a supported terminal installation
  npx @stob/cli renew                Replace an existing business code

Install without an account. No orders, payments or outreach start during setup.
Use Node.js 20 or later on macOS or Linux. See https://stob.ai/stob-core#install`;

if (!args.length || (args.length === 1 && ['-h','--help'].includes(args[0]))) {
  console.log(usage);
} else if (args[0] === 'install' || (args.length === 1 && ['connect','renew','update'].includes(args[0]))) {
  if (args[0] === 'install') {
    if (args[1] === '--connected') {
      if (args.slice(2).includes('--public')) {
        console.error('Choose one mode for installation.');
        process.exit(1);
      }
      process.argv.splice(3, 1);
    } else if (args[1] !== '--public') {
      process.argv.splice(3, 0, '--public');
    }
  }
  require('./release/bin/stob-cli.cjs');
} else {
  console.error(usage);
  process.exitCode = 1;
}
