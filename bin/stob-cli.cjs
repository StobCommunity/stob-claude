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
// Reuse the registered path for existing installs. Do not move credentials or
// rewrite agent settings. Only fresh installations use the neutral directory.
const info = file => fs.lstatSync(file, {throwIfNoEntry:false});
const legacyDir = path.join(home, '.stob-claude');
const newDir = path.join(home, '.stob-cli');
const legacy = !!info(legacyDir);
const dir = legacy ? legacyDir : newDir;
const launcher = legacy ? 'bin/stob-claude.cjs' : 'bin/stob-cli.cjs';
const wrapper = path.join(dir, launcher);
const localName = path.basename(dir);
const tokenFile = path.join(dir, 'invitation');
const planFile = path.join(dir, 'planning');
const localMode = 'local-planning-v1\n';
const packageDir = path.dirname(__dirname);
const files = {
  'extension/server/index.js': '267bf200ad7891e7d2bdcd560712bc924b4dd2eb50fd6bb3f5ccd8f85169ad48',
  'extension/manifest.json': 'ae35d820d0416254973e91688128869d3bb2361eed9f2c2a23209ba52526e605'
};
const subdirs = ['bin', 'extension', 'extension/server'];
const usage = `Stob.AI onboarding · Node.js 20 or newer
  stob-cli install --public [app flag]   Plan for free without an account
  stob-cli connect                Connect an existing business to a public installation

Connected setup (requires a private business code):
  stob-cli install                Claude Desktop on macOS (open once, then fully quit)
  stob-cli install --code         Claude Code for this user (requires the claude command)
  stob-cli install --codex        Local Codex CLI for this user (requires the codex command)
  stob-cli install --openclaw     OpenClaw on a private Gateway host (requires the openclaw command)
  stob-cli update                 Update an unmodified 1.1.2, 1.2.0, 1.3.0, 1.5.0 or 1.6.0 terminal installation
  stob-cli renew                  Save a replacement invitation from Stob for this business
  node ~/${localName}/${launcher} billing approve-domains
  node ~/${localName}/${launcher} billing checkout
  node ~/${localName}/${launcher} billing subscription
  node ~/${localName}/${launcher} billing cancel
  stob-cli --help

For --public, omit the app flag for Claude Desktop or add --code, --codex or --openclaw.
Public planning runs locally. No Stob account, code or payment needed.

For a connected business, type the invitation only at the hidden terminal prompt. It stays in a private
file under ~/${localName}. Setup does not contact Stob or verify service access.
Start a private chat after setup. You can pause and resume with the same invitation.
Review the outreach plan, monthly price and any one-time costs before checkout.
Completing LIVE checkout starts a monthly subscription. TEST makes no real charge.
Email outreach requires 14 full days of warm-up. Week 3 is the earliest you could see email results. Results are not guaranteed.
Setup does not send messages or start campaigns.`;

class SetupError extends Error {}
function check(ok, message = 'Unsafe file or directory. Check ownership and permissions.') {
  if (!ok) throw new SetupError(message);
}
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
  if (info(planFile)) {
    check(!info(tokenFile) && updateFile(planFile,'planning').equals(Buffer.from(localMode)));
    return null;
  }
  return valid(read(tokenFile, true).toString('utf8'));
}

async function prompt(label = 'Stob invitation (hidden): ') {
  const input = process.stdin;
  check(input.isTTY && process.stderr.isTTY && !input.isRaw,
        'Use a private interactive terminal. Do not pipe an invitation.');
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  let text = '', cancel;
  input.setRawMode(true);
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(new SetupError('Cancelled.'));
      for (const signal of signals) process.once(signal, cancel);
      input.once('end', cancel);
      input.once('error', cancel);
      input.on('data', collect);
      input.resume();
      process.stderr.write(label);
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

function sourceBundle() {
  const bundle = {[launcher]: fs.readFileSync(__filename),
                  'package.json': fs.readFileSync(path.join(packageDir,'package.json'))};
  for (const name of Object.keys(files)) {
    bundle[name] = fs.readFileSync(path.join(packageDir, name));
    verify(name, bundle[name]);
  }
  return bundle;
}

// Exact public release bytes. Only the launcher differs in the first 1.3.0 release.
// An update never moves or stages the private invitation.
const original130 = {
  'extension/server/index.js': '6a3ac1e851ab27b5724d9a38bf61a06befc13fc4d1e3db15a0c6ba5e65464a52',
  'extension/manifest.json': '9fe6eb1c598728eb217ffaed498ad1927877d69dd03cd894f38635980f4562fe',
  'package.json': 'bcd5146a6e29e60d921df2cc3614f4f4d646c5d5b405315849b8bb099f45ecf9',
  'bin/stob-claude.cjs': 'af7ac53919e06be444747146ebe534e7f9ea7a7e5312b6350b1729d42d331764'
};
const supported = [{
  "extension/server/index.js": "6cc02119417fb45d633502f2076872ae8dcd760dc6ef6a189f6d34045138ef6e",
  "extension/manifest.json": "f42a84b436fa184314496f3a6a85214d3714deeef79fea349690b4c16f1539e0",
  'package.json': '14feaede44ac5c0a8834dc8914e5a11542ed1a889ee18c13b763647784c0b17e',
  'bin/stob-claude.cjs': '05803e74cac51229e6c5382e0e89aa9881d0df95d80f39fe4d130de50c6eef2b'
},{
  "extension/server/index.js": "78a5b818eb601dcb4bb65482684ba4b2bec8264146eb40d0822f7be9e78e4d73",
  "extension/manifest.json": "27425ebf97131cceba69989ddb2d524aaa1add0473e7506e678d3fe0f3da1b14",
  "package.json": "0ac9ebfa0c9e8e03d65592c087be5cff752cbca0fa2f3e7aebea2f7938d1ec0b",
  "bin/stob-claude.cjs": "104d71393ed03f46c39d38d14fbec8a097ca7d05a09cd68bf69d2e4fd2e8b22a"
},original130,{
  ...original130,
  'bin/stob-claude.cjs': 'bc3b4f08021f66c74999e180d2cfa4ecd1ba8a4ede26822bd10341b32afeb495'
},{
  'extension/server/index.js': 'cf4093dadadcdd01a3f246438958d28cadaae530e3b29afdfba378fe588d2e18',
  'extension/manifest.json': 'c0618a0227f4f9fa9fecbee0b395866cd9287fdc120ade6c6d16ed45bd5ad1b5',
  'package.json': '47605ec5fc117ed8e2e20f4a160d9341a6d8a9f10a8b3c5d3c17a4d43a18b72b',
  'bin/stob-claude.cjs': 'fb233afc39259d5accf3d4de8559d81647b76d13d11b35b63c70dc13d8490f54'
},{
  'extension/server/index.js': 'eaf861c6563d895cfabab575c0977ac612c66bd6b8d2f2cd399e36169fbc5104',
  'extension/manifest.json': '4843980fe90641394eb223fd34f31eca6381f3c7fb747eb66659595b4e6029f2',
  'package.json': '9d27b64fdabf69a82a336227143f158a7dd9c1b2ebff36ddc3c2945b35d44918',
  [launcher]: '621f0f535bbfd188b4863c9927ca82a2b82b5c6f48cb3107a1127d9ce570df0b'
}];
const updateDir = dir + '.update';
const digest = data => createHash('sha256').update(data).digest('hex');
const updateError = 'Use an unmodified 1.1.2, 1.2.0, 1.3.0, 1.5.0, 1.6.0 or 1.6.1 terminal installation or contact Stob.';
const modeFor = name => name === launcher ? 0o700 : 0o600;
function updateFile(file,name) {
  check((info(file)?.mode & 0o7777) === modeFor(name), updateError);
  return read(file,true);
}
function updateState(bundle) {
  const names = Object.keys(bundle);
  const planning = !!info(planFile);
  const paths = [...subdirs,...names,planning ? 'planning' : 'invitation'];
  for (const sub of ['',...subdirs]) {
    const base = path.join(dir,sub);
    directory(base,true);
    const expected = paths.filter(n => path.dirname(n) === (sub || '.')).map(n => path.basename(n));
    check((info(base).mode & 0o7777) === 0o700 &&
          JSON.stringify(fs.readdirSync(base).sort()) === JSON.stringify(expected.sort()),updateError);
  }
  if (planning) check(updateFile(planFile,'planning').equals(Buffer.from(localMode)),updateError);
  const invitation = planning ? null : digest(valid(updateFile(tokenFile,'invitation').toString('utf8')));
  const bytes = names.map(n => updateFile(path.join(dir,n),n));
  const current = names.every((n,i) => bytes[i].equals(bundle[n]));
  const previous = !planning && supported.find(release => names.every((n,i) => digest(bytes[i]) === release[n]));
  check(current || previous,updateError);
  return {current,invitation,previous,launcher:digest(bytes[names.indexOf(launcher)])};
}

function checkedBundle() {
  const bundle = sourceBundle();
  check(digest(bundle['package.json']) === '4457ed7358d4803461b79879880fd48d02235e42f734c828a9753f896122ec36' &&
        JSON.parse(bundle['extension/manifest.json']).version === '1.6.1',updateError);
  return bundle;
}

// Never contact the service or mint new credentials. The operator has already
// issued the replacement. The update lock serializes cooperating writers.
async function renew() {
  check(process.stdin.isTTY && process.stdout.isTTY && process.stderr.isTTY,
        'Use a private interactive terminal to replace your invitation.');
  const bundle = checkedBundle();
  const busy = 'A Stob update or recovery folder exists. Contact Stob before retrying.';
  check(!info(updateDir),busy);
  const prior = updateState(bundle);
  check(prior.invitation, 'Use connect to link your business to a public installation.');
  const oldFile = info(tokenFile);
  console.error('This replaces the saved invitation for every Stob terminal connection on this account.');
  console.error('Continue only with a replacement from Stob for the same business. Press Return to cancel.');
  check(await prompt('Type REPLACE to continue (hidden): ') === 'REPLACE','Cancelled.');
  const next = valid(await prompt());
  check(digest(next) !== prior.invitation,'This invitation is already saved. Request a replacement from Stob.');
  const changed = 'The installation changed during renewal. Check your settings before retrying.';
  function unchanged() {
    directory(home);
    const state = updateState(bundle);
    const currentFile = info(tokenFile);
    check(state.launcher === prior.launcher && state.invitation === prior.invitation &&
          currentFile.dev === oldFile.dev && currentFile.ino === oldFile.ino,changed);
  }
  unchanged();
  const stage = path.join(updateDir,'invitation-'+fresh());
  fs.mkdirSync(updateDir,{mode:0o700});
  let staged = false;
  try {
    directory(updateDir,true);
    const fd = fs.openSync(stage,'wx',0o600);
    staged = true;
    try {
      fs.writeFileSync(fd,next);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    unchanged();
    directory(updateDir,true);
    check(updateFile(stage,'invitation').equals(Buffer.from(next)),changed);
    fs.renameSync(stage,tokenFile);
    staged = false;
  } finally {
    try {
      if (staged) fs.unlinkSync(stage);
      fs.rmdirSync(updateDir);
    } catch { console.error('Contact Stob about the remaining private renewal folder. Do not share its contents.'); }
  }
  console.log('Replacement saved locally. Restart each connected app and ask Stob to check your status.');
  console.log('Stob verifies access on first use. Check the business before entering any details.');
}

function update() {
  const bundle = checkedBundle();
  const initial = updateState(bundle);
  const busy = 'Another update or recovery folder exists. Check with Stob before retrying.';
  check(!info(updateDir),busy);
  if (initial.current) return console.log('Stob.AI 1.6.1 is already installed.');
  const previous = initial.previous;
  const plan = Object.keys(previous).map((name,i) => ({
    name, target:path.join(dir,name), stage:path.join(updateDir,'new-'+i), backup:path.join(updateDir,'old-'+i)
  }));
  const moved = [];
  let preserve = false;
  fs.mkdirSync(updateDir,{mode:0o700}); // Exclusive lock outside the installation.
  try {
    for (const p of plan) {
      writeNew(p.stage,bundle[p.name],modeFor(p.name));
      check(updateFile(p.stage,p.name).equals(bundle[p.name]),updateError);
    }
    const before = updateState(bundle);
    check(!before.current && before.previous === previous && before.invitation === initial.invitation,updateError);
    for (const p of plan) {
      fs.renameSync(p.target,p.backup);
      moved.push(p);
      check(digest(updateFile(p.backup,p.name)) === previous[p.name],updateError);
      // Exclusive creation protects a file another program creates mid-update.
      p.placed = info(p.stage);
      fs.linkSync(p.stage,p.target);
      fs.unlinkSync(p.stage);
    }
    const after = updateState(bundle);
    check(after.current && after.invitation === initial.invitation,updateError);
  } catch {
    for (const p of moved.reverse()) {
      try {
        const file = info(p.target);
        if (file) {
          check(file.dev === p.placed?.dev && file.ino === p.placed?.ino);
        }
        fs.renameSync(p.backup,p.target);
      } catch { preserve = true; }
    }
    throw new SetupError(preserve ?
      'Update interrupted. Keep the Stob update folder for recovery and contact Stob.' :
      'Update failed. Your previous installation was restored.');
  } finally {
    if (!preserve) {
      try {
        for (const p of plan) {
          for (const file of [p.stage,p.backup]) if (info(file)) fs.unlinkSync(file);
        }
        fs.rmdirSync(updateDir);
      } catch { console.error('Contact Stob about the remaining Stob update folder.'); }
    }
  }
  console.log('Stob.AI updated to 1.6.1. Restart your app and ask Stob to resume onboarding.');
}

// Link an account only from an interactive terminal. Never reuse a credential
// from the environment, overwrite an existing account or submit a draft.
async function connectAccount() {
  const bundle = checkedBundle();
  const verifyPlan = () => {
    const state = updateState(bundle);
    check(state.current && state.invitation === null,'Use connect only on a public planning installation.');
  };
  check(!info(updateDir),'Finish the current update first.');
  verifyPlan();
  console.error('This will connect all Stob apps on this operating system account to one business.');
  const token = valid(await prompt());
  fs.mkdirSync(updateDir,{mode:0o700});
  const stage = path.join(updateDir,'access');
  try {
    verifyPlan();
    writeNew(stage,token);
    check(updateFile(stage,'invitation').equals(Buffer.from(token)));
    const staged = info(stage);
    fs.linkSync(stage,tokenFile); // Refuse an existing file.
    try {
      fs.unlinkSync(stage);
      fs.unlinkSync(planFile);
    } catch (err) {
      const target = info(tokenFile);
      if (target && target.ino === staged.ino && target.dev === staged.dev) fs.unlinkSync(tokenFile);
      throw err;
    }
  } finally {
    if (info(stage)) fs.unlinkSync(stage);
    fs.rmdirSync(updateDir);
  }
  console.log('Restart your app. Ask Stob to check your business before continuing. No draft has been uploaded.');
}

async function install(option, planning) {
  check(!info(updateDir),'A Stob update is pending. Check with Stob before installing.');
  const connect = !option ? desktop() : option === '--code' ? code : register(option.slice(2));
  const current = info(dir);
  const bundle = checkedBundle();
  const starter = JSON.parse(bundle['extension/manifest.json']).prompts[0].text;
  if (current) {
    const state = updateState(bundle);
    check(state.current, 'A different Stob version is installed. Update it before installing.');
    check(planning === (state.invitation === null), planning ?
      'A business is already connected. Use the connected installation guide to add another app.' :
      'A public planner is installed. Use connect to link your business.');
  }
  const token = planning ? null : valid(await prompt());
  if (current) {
    check(installed() === token, 'A different Stob invitation is installed. Use renew for a replacement from Stob.');
    connect();
  } else {
    fs.mkdirSync(dir, {mode:0o700});
    try {
      for (const sub of subdirs) fs.mkdirSync(path.join(dir, sub), {mode:0o700});
      for (const [name, data] of Object.entries(bundle))
        writeNew(path.join(dir,name), data, name.startsWith('bin/') ? 0o700 : 0o600);
      if (planning) writeNew(planFile,localMode);
      else writeNew(tokenFile, token);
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
  if (planning) {
    console.log('Plan for free in your app. Your draft stays in the conversation and is not sent to Stob.');
    console.log('Live services require a connected business. Installation places no orders and sends no outreach.');
    console.log('\nUse Stob to plan my outreach. Ask me one question at a time about my offer and ideal buyer. Show me the follow-up schedule and monthly cost.\n');
    return;
  }
  console.log('Stob checks your invitation on first use. Keep the invitation out of chat.');
  console.log('Start with your business name. Have one example of an ideal customer in mind.');
  console.log('You can review the plan and price without paying or sending any messages.');
  console.log('Each inbox warms up for 14 full days before email outreach can begin. The earliest you could see email results is week 3 from the start of warm-up. Results are not guaranteed.');
  console.log('To continue later, say “Use Stob to resume my onboarding.”');
  console.log('\nCopy and paste this into your private chat with ' + client + '.\n');
  console.log(starter + '\n');
}

async function main(args) {
  if (args.length === 1 && ['--help','-h'].includes(args[0])) return console.log(usage);
  check(Number(process.versions.node.split('.')[0]) >= 20, 'Use Node.js 20 or newer.');
  check(process.platform !== 'win32' && path.isAbsolute(home), 'Use a private macOS or Linux account.');
  directory(home);
  check(!(legacy && info(newDir)), 'Two Stob installations found. Contact Stob before continuing.');
  check(!info((legacy ? newDir : legacyDir) + '.update'), 'A Stob recovery folder exists. Contact Stob before continuing.');
  if (args.length === 1 && ['update','renew','connect'].includes(args[0])) {
    process.umask(0o077);
    if (args[0] === 'connect') return connectAccount();
    return args[0] === 'renew' ? renew() : update();
  }
  if (!args.length && __filename === wrapper) {
    const token = installed();
    if (token !== null) process.env.STOB_INVITATION = token;
    return require('../extension/server/index.js').start(token === null);
  }
  if (args[0] === 'billing' && __filename === wrapper) {
    check(args.length === 2 && ['approve-domains','checkout','subscription','cancel'].includes(args[1]), usage);
    check(process.stdin.isTTY && process.stdout.isTTY && process.stderr.isTTY,
          'Review billing directly in your private terminal.');
    const token = installed();
    check(token, 'Billing requires a connected business.');
    process.env.STOB_INVITATION = token;
    try { await require('../extension/server/index.js').terminal(args[1] === 'cancel' ? 'cancel_subscription' : args[1].replace('-','_')); }
    catch { throw new SetupError('Billing unconfirmed. Check your subscription or contact Stob before retrying.'); }
    return;
  }
  const planning = args[1] === '--public';
  const flags = args.slice(planning ? 2 : 1);
  check(args[0] === 'install' && (flags.length === 0 ||
        (flags.length === 1 && ['--code','--codex','--openclaw'].includes(flags[0]))), usage);
  process.umask(0o077);
  await install(flags[0],planning);
}

main(process.argv.slice(2)).catch(err => {
  console.error(err instanceof SetupError ? err.message : 'Stob setup failed. Check local files and retry.');
  process.exitCode = 1;
});
