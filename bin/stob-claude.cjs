#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash, randomBytes} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {TextDecoder} = require('node:util');

delete process.env.STOB_INVITATION;
const home = os.homedir();
const dir = path.join(home, '.stob-claude');
const wrapper = path.join(dir, 'bin/stob-claude.cjs');
const tokenFile = path.join(dir, 'invitation');
const packageDir = path.dirname(__dirname);
const files = {
  'extension/server/index.js': '6cc02119417fb45d633502f2076872ae8dcd760dc6ef6a189f6d34045138ef6e',
  'extension/manifest.json': 'f42a84b436fa184314496f3a6a85214d3714deeef79fea349690b4c16f1539e0'
};
const subdirs = ['bin', 'extension', 'extension/server'];
const usage = `Stob.AI onboarding · Node.js 20 or newer
  stob-claude install             Claude Desktop on macOS (open once, then fully quit)
  stob-claude install --code      Claude Code for this user (requires the claude command)
  stob-claude install --codex     Local Codex CLI for this user (requires the codex command)
  stob-claude install --openclaw  OpenClaw on a private Gateway host (requires the openclaw command)
  node ~/.stob-claude/bin/stob-claude.cjs billing approve-domains
  node ~/.stob-claude/bin/stob-claude.cjs billing checkout
  stob-claude --help

Type the invitation only at the hidden terminal prompt. It stays in a private
file under ~/.stob-claude. Setup does not contact Stob or verify service access.
Start a fresh session after setup. Billing confirmations are separate.
Only request a Stripe link if you intend to continue after quote review.`;

class SetupError extends Error {}
function check(ok, message = 'Unsafe file or directory. Check ownership and permissions.') {
  if (!ok) throw new SetupError(message);
}
const info = file => fs.lstatSync(file, {throwIfNoEntry:false});
const fresh = () => randomBytes(12).toString('hex');
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function directory(file, restricted = false) {
  const s = info(file);
  check(s?.isDirectory() && s.uid === process.getuid() && !(s.mode & (restricted ? 0o077 : 0o022)));
}

function read(file, restricted = false) {
  const st = info(file);
  check(st?.isFile() && st.nlink === 1 && st.uid === process.getuid() &&
        !(st.mode & (restricted ? 0o077 : 0o022)) && st.size <= 2 * 1024 * 1024);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd);
    check(s.dev === st.dev && s.ino === st.ino && s.mode === st.mode && s.nlink === 1);
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}

function verify(name, data) {
  check(createHash('sha256').update(data).digest('hex') === files[name],
        'The Stob extension files differ from the reviewed release.');
}

function valid(token) {
  check(/^[A-Za-z0-9_-]{43,100}$/.test(token) &&
        !/(?:sk|rk|rkcs|pk|cs)_(?:test|live)_|sk-[a-z\d_-]{16,}|whsec_|ghp_|github_pat_|xox[bpa]-/i.test(token),
        'Use the private Stob invitation only.');
  return token;
}

function installed() {
  directory(dir, true);
  for (const sub of subdirs) directory(path.join(dir, sub), true);
  for (const name of Object.keys(files)) verify(name, read(path.join(dir,name), true));
  return valid(read(tokenFile, true).toString('utf8'));
}

async function prompt() {
  const input = process.stdin;
  check(input.isTTY && process.stderr.isTTY && !input.isRaw,
        'Use a private interactive terminal. Do not pipe an invitation.');
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  let text = '', cancel;
  input.setRawMode(true);
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(new SetupError('Installation cancelled.'));
      for (const signal of signals) process.once(signal, cancel);
      input.once('end', cancel);
      input.once('error', cancel);
      input.on('data', collect);
      process.stderr.write('Stob invitation (hidden): ');
      function collect(chunk) {
        for (const b of chunk) {
          if (b === 3 || b === 4) return cancel();
          if (b === 10 || b === 13) return resolve(text);
          if (b === 127 || b === 8) text = text.slice(0,-1);
          else if (b === 21) text = '';
          else if (text.length <= 100) text += String.fromCharCode(b);
        }
      }
    });
  } finally {
    input.pause();
    input.setRawMode(false);
    input.removeAllListeners('data');
    input.off('end', cancel);
    input.off('error', cancel);
    for (const signal of signals) process.off(signal, cancel);
    process.stderr.write('\n');
  }
}

// Avoid JSON.parse's silent overwrites when keys repeat, even with escaped names.
function config(bytes) {
  try {
    const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
    let keys = 0, quoted = false;
    for (let i = 0; i < text.length; ++i) {
      if (quoted && text[i] === '\\') i++;
      else if (text[i] === '"') quoted = !quoted;
      else if (!quoted && text[i] === ':') keys++;
    }
    const doc = JSON.parse(text, (_, v) => {
      if (object(v)) keys -= Object.keys(v).length;
      if (typeof v === 'number') check(Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v)));
      return v;
    });
    check(keys === 0 && object(doc));
    if (!Object.hasOwn(doc, 'mcpServers')) doc.mcpServers = {};
    check(object(doc.mcpServers));
    return doc;
  } catch { throw new SetupError('Invalid or ambiguous Claude Desktop JSON. No changes made.'); }
}

const writeNew = (file, data, mode=0o600) => fs.writeFileSync(file, data, {mode,flag:'wx'});
function desktop() {
  let parent = home;
  for (const folder of ['Library','Application Support','Claude']) {
    parent = path.join(parent, folder);
    check(info(parent), 'Open Claude Desktop on macOS once, then quit it and retry.');
    directory(parent);
  }
  const target = path.join(parent, 'claude_desktop_config.json');
  const prior = info(target) ? read(target) : null;
  const document = config(prior || Buffer.from('{}'));
  const servers = document.mcpServers;
  const existing = Object.hasOwn(servers, 'stob');
  if (existing) {
    const x = servers.stob;
    check(object(x) && Object.keys(x).length === 2 && x.command === process.execPath &&
          Array.isArray(x.args) && x.args.length === 1 && x.args[0] === wrapper,
          'Another stob server already exists in Claude Desktop. Resolve the conflict first.');
  }
  servers.stob = {command:process.execPath, args:[wrapper]};
  return () => {
    directory(parent);
    if (prior) check(read(target).equals(prior), 'Claude Desktop settings changed. Quit Claude and retry.');
    if (existing) return;
    const tmp = target + '.stob-pending-' + fresh();
    writeNew(tmp, JSON.stringify(document, null, 2) + '\n');
    try {
      if (prior) {
        writeNew(target + '.stob-backup-' + fresh(), prior);
        check(read(target).equals(prior), 'Claude Desktop settings changed. Quit Claude and retry.');
        fs.renameSync(tmp, target);
      } else {
        fs.linkSync(tmp, target); // never overwrite a concurrently created file
      }
    } finally { fs.rmSync(tmp, {force:true}); }
  };
}

function code() {
  try {
    execFileSync('claude', ['mcp','add','--scope','user','--transport','stdio','stob','--',process.execPath,wrapper],
                 {stdio:'ignore', timeout:30000});
  } catch {
    throw new SetupError('Claude Code registration failed. Check the claude command and existing stob entries.');
  }
}

// Use each host's own configuration writer. In particular, "codex mcp add"
// can silently replace an entry, including a disabled one. Check both before
// prompting and just before registration. Keep CLI output private.
function register(host) {
  const codex = host === 'codex';
  const inventory = codex ? ['mcp','list','--json'] : ['mcp','status','--json'];
  const add = codex ? ['mcp','add','stob','--',process.execPath,wrapper] :
    ['mcp','add','stob','--command',process.execPath,'--arg',wrapper,'--no-probe','--approval','prompt'];
  const inspectMessage = 'Cannot check the ' + host + ' MCP registry. Verify the CLI version, account and settings.';
  function run(args, readOutput) {
    return execFileSync(host, args, {
      cwd:home, encoding:'utf8', timeout:30000,
      stdio:['ignore',readOutput ? 'pipe' : 'ignore','ignore']
    });
  }
  function available() {
    let servers;
    try {
      const data = JSON.parse(run(inventory, true));
      servers = codex ? data : data.servers;
      check(Array.isArray(servers) && servers.every(s => object(s) &&
            typeof s.name === 'string' && s.name.length > 0));
    } catch { throw new SetupError(inspectMessage); }
    check(!servers.some(s => s.name.toLowerCase() === 'stob'),
          'A stob entry already exists in ' + host + '. Review it before installing again.');
  }
  available();
  return () => {
    available();
    try { run(add, false); }
    catch {
      throw new SetupError('Registration failed. Check ' + host + ' MCP settings before retrying.');
    }
  };
}

async function install(option) {
  const connect = !option ? desktop() : option === '--code' ? code : register(option.slice(2));
  const current = info(dir);
  const bundle = {'bin/stob-claude.cjs': fs.readFileSync(__filename),
                  'package.json': fs.readFileSync(path.join(packageDir,'package.json'))};
  for (const name of Object.keys(files)) {
    bundle[name] = fs.readFileSync(path.join(packageDir, name));
    verify(name, bundle[name]);
  }
  const starter = JSON.parse(bundle['extension/manifest.json']).prompts[0].text;
  if (current) {
    installed();
    for (const [name,data] of Object.entries(bundle))
      check(read(path.join(dir,name),true).equals(data), 'A different Stob version is installed. Contact Stob.');
  }
  const token = valid(await prompt());
  if (current) {
    check(installed() === token, 'A different Stob invitation is installed. Contact Stob to change it.');
    connect();
  } else {
    fs.mkdirSync(dir, {mode:0o700});
    try {
      for (const sub of subdirs) fs.mkdirSync(path.join(dir, sub), {mode:0o700});
      for (const [name, data] of Object.entries(bundle))
        writeNew(path.join(dir,name), data, name.startsWith('bin/') ? 0o700 : 0o600);
      writeNew(tokenFile, token);
      connect();
    } catch (error) {
      fs.rmSync(dir, {recursive:true,force:true});
      throw error;
    }
  }
  const [client, next] = {
    desktop: ['Claude Desktop', 'Reopen Claude Desktop and start a new chat.'],
    '--code': ['Claude Code', 'Start a new Claude Code session and check /mcp for stob.'],
    '--codex': ['Codex', 'Start a new Codex session and check /mcp for stob.'],
    '--openclaw': ['OpenClaw', 'Run openclaw mcp doctor stob and start a new private session.']
  }[option || 'desktop'];
  console.log('Stob.AI installed locally for ' + client + '. ' + next);
  console.log('Stob checks your invitation on first use. Keep the invitation out of chat.');
  console.log('\nCopy and paste this into your private chat with ' + client + '.\n');
  console.log(starter + '\n');
}

async function main(args) {
  if (args.length === 1 && ['--help','-h'].includes(args[0])) return console.log(usage);
  check(Number(process.versions.node.split('.')[0]) >= 20, 'Use Node.js 20 or newer.');
  check(process.platform !== 'win32' && path.isAbsolute(home), 'Use a private macOS or Linux account.');
  directory(home);
  if (!args.length && __filename === wrapper) {
    process.env.STOB_INVITATION = installed();
    return require('../extension/server/index.js').start();
  }
  if (args[0] === 'billing' && __filename === wrapper) {
    check(args.length === 2 && ['approve-domains','checkout'].includes(args[1]), usage);
    check(process.stdin.isTTY && process.stdout.isTTY && process.stderr.isTTY,
          'Review billing directly in your private terminal.');
    process.env.STOB_INVITATION = installed();
    try { await require('../extension/server/index.js').terminal(args[1].replace('-','_')); }
    catch { throw new SetupError('Billing unconfirmed. Check your current quote and status before continuing.'); }
    return;
  }
  check(args[0] === 'install' && (args.length === 1 ||
        (args.length === 2 && ['--code','--codex','--openclaw'].includes(args[1]))), usage);
  process.umask(0o077);
  await install(args[1]);
}

main(process.argv.slice(2)).catch(err => {
  console.error(err instanceof SetupError ? err.message : 'Stob setup failed. Check local files and retry.');
  process.exitCode = 1;
});
