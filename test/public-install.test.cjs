// Run with node --test on macOS or Linux. Uses local test homes and mock host binaries.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomBytes} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const test = require('node:test');
const assert = require('node:assert/strict');
const project = path.resolve(__dirname, '..');
const cli = path.join(project, 'bin/stob-cli.cjs');
const liveTools = require(path.join(project, 'extension/manifest.json')).tools.map(t => t.name);
const platforms = {desktop: [], claude: ['--code'], codex: ['--codex'], openclaw: ['--openclaw']};
const demo = {other:{command:'unrelated',args:['--test']}};
const fakeToken = () => randomBytes(24).toString('hex');
const readJson = p => JSON.parse(fs.readFileSync(p,'utf8'));
const write = (p,data,mode=0o600) => {
  fs.mkdirSync(path.dirname(p), {recursive:true,mode:0o700});
  fs.writeFileSync(p,data,{mode,flag:'wx'});
};
// Run network guards before the installer, host mocks or any installed launcher.
const preload = `
const fs = require('node:fs');
const deny = () => {
  fs.writeFileSync(process.env.HOME + '/network-attempt', 'denied');
  throw new Error('offline test');
};
for (const name of ['net','tls','http','https','http2','dns','dgram']) {
  const lib = require('node:'+name);
  for (const k of ['createConnection','connect','request','get','lookup','resolve','createSocket','createServer'])
    if (typeof lib[k] === 'function') lib[k]=deny;
}
require('node:net').Socket.prototype.connect=deny;
global.fetch=deny;
if (process.env.MOCK_OS==='darwin') Object.defineProperty(process,'platform',{value:'darwin'});
if (process.env.MOCK_INTERACTIVE==='yes') {
  process.stdin.isTTY=true;
  process.stdin.setRawMode=val=>{process.stdin.isRaw=val;};
  process.stderr.isTTY=true;
  process.stdout.isTTY=true;
}
if (process.env.MOCK_UNLINK==='planning') {
  const unlink=fs.unlinkSync;
  fs.unlinkSync=(name,...args)=>{
    if(name===process.env.HOME+'/.stob-cli/planning') throw Error('simulated filesystem error');
    return unlink(name,...args);
  };
}
`;
const host = `
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const name = path.basename(process.argv[2]);
const args = process.argv.slice(3);
if (args[0]!=='mcp') process.exit(70);
const state=process.env.HOME+'/'+name+'.json';
if(args[1]==='list' || args[1]==='status'){
  const servers=fs.existsSync(state) ? [{name:'stob'}] : [];
  console.log(JSON.stringify(name==='codex'?servers:{servers}));
} else if(args[1]==='add'){
  if(process.env.MOCK_FAIL) process.exit(73);
  fs.writeFileSync(state,JSON.stringify(args),{mode:0o600,flag:name==='codex'?'w':'wx'});
} else process.exit(71);
`;
function fixture(t) {
  const home=fs.mkdtempSync(path.join(fs.realpathSync(require('node:os').tmpdir()),'stob-install-test-'));
  fs.chmodSync(home,0o700);
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const desktop=path.join(home,'Library/Application Support/Claude/claude_desktop_config.json');
  const bin=path.join(home,'mock-bin');
  const guard=path.join(home,'offline.cjs');
  write(guard,preload);
  write(path.join(home,'host.cjs'),host);
  const shim='#!/bin/sh\nexec "$NODE" --require "$HOME/offline.cjs" "$HOME/host.cjs" "$0" "$@"\n';
  for (const cmd of ['codex','claude','openclaw']) write(path.join(bin,cmd),shim,0o700);
  write(desktop,JSON.stringify({mcpServers:demo,preferences:{theme:'auto'}}));
  function run(args,platform,input='',more={}) {
    const env={HOME:home,TMPDIR:home,PATH:bin,NODE:process.execPath,LANG:'C',MOCK_OS:platform==='desktop'?'darwin':'linux',...more};
    const p=spawnSync(process.execPath,['--require',guard,...args],{env,cwd:home,input,encoding:'utf8',timeout:6000,maxBuffer:1024*1024});
    assert.ifError(p.error);
    assert.equal(p.signal,null);
    assert.equal(fs.existsSync(path.join(home,'network-attempt')),false,'A tool tried to connect to the network');
    return p;
  }
  function install(platform,more) {return run([cli,'install','--public',...platforms[platform]],platform,'',more);}
  function registration(platform){
    let argv;
    if(platform==='desktop'){
      const doc=readJson(desktop);
      assert.deepEqual(doc.preferences,{theme:'auto'});
      assert.deepEqual(doc.mcpServers.other,demo.other);
      assert.deepEqual(Object.keys(doc.mcpServers.stob).sort(),['args','command']);
      assert.equal(doc.mcpServers.stob.command,process.execPath);
      argv=doc.mcpServers.stob.args;
    } else {
      const args=readJson(path.join(home,platform+'.json'));
      if(platform==='openclaw'){
        assert.deepEqual(args.slice(0,6),['mcp','add','stob','--command',process.execPath,'--arg']);
        assert.deepEqual(args.slice(-3),['--no-probe','--approval','prompt']);
        argv=args.flatMap((item,i)=>item==='--arg'?[args[i+1]]:[]);
      }else {
        const prefix=platform==='claude'?['mcp','add','--scope','user','--transport','stdio','stob','--',process.execPath]:['mcp','add','stob','--',process.execPath];
        assert.deepEqual(args.slice(0,prefix.length),prefix);
        argv=args.slice(prefix.length);
      }
    }
    assert.ok(argv.length);
    assert.ok(fs.realpathSync(argv[0]).startsWith(home+path.sep),'Launcher must live in the isolated test home');
    assert.equal(fs.statSync(argv[0]).mode & 0o077,0,'Launcher must be private');
    return argv;
  }
  return {home,desktop,install,run,registration};
}
function paths(dir,prefix='') {
  return fs.readdirSync(path.join(dir,prefix),{withFileTypes:true}).flatMap(item=>{
    const rel=path.join(prefix,item.name);
    return item.isDirectory()?[rel,...paths(dir,rel)]:[rel];
  });
}
function snapshot(dir) {
  return Object.fromEntries(paths(dir).sort().map(rel=>{
    const file=path.join(dir,rel), s=fs.lstatSync(file);
    const content=s.isFile()?createHash('sha256').update(fs.readFileSync(file)).digest('hex'):null;
    return [rel,[s.mode,s.ino,s.mtimeMs,content]];
  }));
}
function session(f,args,platform,requests) {
  const input=[{id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'scratch-test',version:'1'}}},
    {method:'notifications/initialized'},...requests.map(([method,params],i)=>({id:i+2,method,params:params||{}}))]
    .map(x=>JSON.stringify({jsonrpc:'2.0',...x})+'\n').join('');
  const injected=fakeToken();
  const p=f.run(args,platform,input,{STOB_INVITATION:injected});
  assert.equal(p.status,0,p.stderr);
  assert.ok(!(p.stdout+p.stderr).includes(injected),'Leaked test environment');
  const responses=p.stdout.trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(responses.length,requests.length+1,p.stderr);
  responses.sort((a,b)=>a.id-b.id);
  responses.forEach((r,i)=>{assert.equal(r.id,i+1);assert.equal(r.jsonrpc,'2.0');});
  assert.ok(responses[0].result?.capabilities?.tools);
  assert.ok(responses[0].result?.capabilities?.prompts);
  assert.ok(responses[0].result?.serverInfo?.name);
  return responses.slice(1);
}
const draft = args => ['tools/call',{name:'plan_campaign',arguments:args}];
const dataFrom = response => {
  assert.ok(!response.error&&!response.result?.isError,JSON.stringify(response));
  const [block]=response.result.content;
  assert.equal(block.type,'text');
  return JSON.parse(block.text);
};
function verifyPlanner(f,args,platform) {
  const brief={offer:'Spend less time on repetitive work',audience:'Team leads',exclude:'Existing customers'};
  const partial={offer:brief.offer};
  const email={...brief,linkedin:false,email_gap_days:1};
  const both={...brief,linkedin:true,email_gap_days:9,linkedin_gap_days:4};
  const before=snapshot(f.home);
  const [empty,another,mail,social,defaults]=session(f,args,platform,[{},partial,email,both,{...brief,linkedin:true}].map(draft)).map(dataFrom);
  assert.ok(empty.next_question);
  assert.notEqual(empty.next_question,another.next_question);
  assert.deepEqual(another.brief,partial);
  assert.deepEqual(empty.monthly_usd,{email:319,email_and_linkedin:399});
  assert.deepEqual(mail.brief,email);
  assert.equal(mail.monthly_usd,319);
  assert.equal(mail.next_question,null);
  assert.match(mail.schedule.join(' '),/14 full days/i);
  assert.match(mail.schedule.join(' '),/1 day\b/i);
  assert.doesNotMatch(mail.schedule.join(' '),/LinkedIn/i);
  assert.equal(social.monthly_usd,399);
  assert.equal(social.next_question,null);
  assert.deepEqual(social.brief,both);
  assert.match(social.schedule.join(' '),/9 days/i);
  assert.match(social.schedule.join(' '),/LinkedIn.+4 days/i);
  assert.match(defaults.schedule.join(' '),/3 days/i);
  const invalid=[{email_gap_days:0},{email_gap_days:101},{email_gap_days:1.5},{linkedin:'yes'},
    {linkedin:false,linkedin_gap_days:3},{linkedin_gap_days:3},{unexpected:true},{offer:''},
    {offer:'x'.repeat(501)},{audience:'someone@example.org'},{exclude:'password: test'},
    {offer:42},[],null];
  const rejects=session(f,args,platform,invalid.map(draft));
  rejects.forEach((r,i)=>assert.ok(r.error||r.result?.isError,'Bad draft accepted '+JSON.stringify(invalid[i])));
  assert.deepEqual(snapshot(f.home),before,'Planner stored files');
}
test('ordinary invited install still registers the existing live tools, offline',t=>{
  const f=fixture(t);
  const token=fakeToken();
  const p=f.run([cli,'install','--codex'],'codex',token+'\n',{MOCK_INTERACTIVE:'yes'});
  assert.equal(p.status,0,p.stderr);
  assert.ok(!(p.stdout+p.stderr).includes(token),'Leaked existing access');
  const key=path.join(f.home,'.stob-cli/invitation');
  assert.equal(fs.statSync(key).mode & 0o777,0o600);
  assert.equal(fs.readFileSync(key,'utf8'),token);
  const args=f.registration('codex');
  const [list]=session(f,args,'codex',[['tools/list']]);
  assert.deepEqual(list.result.tools.map(x=>x.name).sort(),[...liveTools].sort());
  const before=snapshot(f.home);
  for(const target of Object.keys(platforms)) {
    assert.notEqual(f.install(target).status,0);
    assert.deepEqual(snapshot(f.home),before);
  }
});
for(const platform of Object.keys(platforms)){
  test(platform+' public install, registration, MCP discovery, prompts and private tool isolation',t=>{
    const f=fixture(t);
    const installed=f.install(platform);
    assert.equal(installed.status,0,installed.stderr);
    assert.doesNotMatch(installed.stdout+installed.stderr,/Stob invitation \(hidden\)/i);
    const args=f.registration(platform);
    assert.ok(!paths(f.home).some(p=>path.basename(p)==='invitation'),'Unexpected saved invitation');
    const [ping,toolList,promptList]=session(f,args,platform,[['ping'],['tools/list'],['prompts/list']]);
    assert.deepEqual(ping.result,{});
    const tools=toolList.result.tools;
    assert.deepEqual(tools.map(x=>x.name),['plan_campaign']);
    assert.equal(tools[0].inputSchema.type,'object');
    const prompts=promptList.result.prompts;
    assert.deepEqual(prompts.map(p=>p.name),['plan_campaign']);
    const [prompt,...blocked]=session(f,args,platform,[['prompts/get',{name:prompts[0].name,arguments:{}}],
      ...liveTools.map(name=>['tools/call',{name,arguments:{}}])]);
    assert.ok(prompt.result?.messages?.some(m=>m.content?.type==='text' && m.content.text.trim()));
    blocked.forEach((r,i)=>assert.ok(r.error || r.result?.isError,liveTools[i]+' did not reject'));
    verifyPlanner(f,args,platform);
  });
}
test('failed account connection rolls back its key and leaves the planner usable',t=>{
  const f=fixture(t);
  assert.equal(f.install('desktop').status,0);
  const args=f.registration('desktop');
  const token=fakeToken();
  const p=f.run([cli,'connect'],'desktop',token+'\n',{MOCK_INTERACTIVE:'yes',MOCK_UNLINK:'planning'});
  assert.notEqual(p.status,0);
  assert.ok(!(p.stdout+p.stderr).includes(token));
  assert.ok(!paths(f.home).some(p=>path.basename(p)==='invitation'));
  assert.ok(!fs.existsSync(path.join(f.home,'.stob-cli.update')));
  const [list]=session(f,args,'desktop',[['tools/list']]);
  assert.deepEqual(list.result.tools.map(x=>x.name),['plan_campaign']);
});
test('public install can register a second host, refuse billing and connect exactly once',t=>{
  const f=fixture(t);
  assert.equal(f.install('desktop').status,0);
  assert.equal(f.install('codex').status,0);
  const args=f.registration('desktop');
  assert.deepEqual(f.registration('codex'),args);
  const token=fakeToken();
  const privateEnv={MOCK_INTERACTIVE:'yes'};
  const before=snapshot(f.home);
  const piped=f.run([cli,'connect'],'desktop',token+'\n');
  assert.notEqual(piped.status,0);
  const bad=f.run([cli,'connect'],'desktop','bad\n',privateEnv);
  assert.notEqual(bad.status,0);
  for(const action of ['approve-domains','checkout','subscription','cancel']) {
    const bill=f.run([...args,'billing',action],'desktop','',privateEnv);
    assert.notEqual(bill.status,0);
    assert.match(bill.stderr,/connected business/i);
  }
  assert.deepEqual(snapshot(f.home),before);
  const connected=f.run([cli,'connect'],'desktop',token+'\n',privateEnv);
  assert.equal(connected.status,0,connected.stderr);
  assert.ok(!(connected.stdout+connected.stderr).includes(token));
  const after=snapshot(f.home);
  assert.equal(fs.existsSync(path.join(f.home,'.stob-cli/planning')),false);
  const key=path.join(f.home,'.stob-cli/invitation');
  assert.equal(fs.statSync(key).mode & 0o777,0o600);
  assert.equal(fs.readFileSync(key,'utf8'),token);
  const [list]=session(f,args,'desktop',[['tools/list']]);
  assert.deepEqual(list.result.tools.map(x=>x.name).sort(),[...liveTools].sort());
  assert.notEqual(f.run([cli,'connect'],'desktop',fakeToken()+'\n',privateEnv).status,0);
  assert.notEqual(f.install('claude').status,0);
  assert.deepEqual(snapshot(f.home),after);
});
function seedLive(home,legacy){
  const dir=path.join(home,legacy?'.stob-claude':'.stob-cli');
  const token=fakeToken();
  for(const name of ['package.json','extension/manifest.json','extension/server/index.js','bin/stob-cli.cjs']){
    const dest=legacy?name.replace('bin/stob-cli.cjs','bin/stob-claude.cjs'):name;
    write(path.join(dir,dest),fs.readFileSync(path.join(project,name)),name.startsWith('bin/')?0o700:0o600);
  }
  write(path.join(dir,'invitation'),token);
  return token;
}
for(const legacy of [false,true]){
  test('refuse --public without touching the '+(legacy?'legacy':'current')+' authenticated home',t=>{
    const f=fixture(t);
    const token=seedLive(f.home,legacy);
    const before=snapshot(f.home);
    for (const target of Object.keys(platforms)) {
      const p=f.install(target);
      assert.notEqual(p.status,0,'Public install must refuse an authenticated '+target+' home');
      assert.ok(!(p.stdout+p.stderr).includes(token),'Leaked existing access');
      assert.deepEqual(snapshot(f.home),before);
    }
  });
}
test('preserve a preexisting Desktop server and refuse invalid flags',t=>{
  const f=fixture(t);
  fs.writeFileSync(f.desktop,JSON.stringify({mcpServers:{stob:{command:'other-stob',args:['old']}}}));
  const before=snapshot(f.home);
  assert.notEqual(f.install('desktop').status,0);
  for(const flags of [['--bad'],['--codex','--openclaw'],['--public']]){
    assert.notEqual(f.run([cli,'install','--public',...flags],'codex').status,0);
  }
  assert.deepEqual(snapshot(f.home),before);
});
for(const platform of ['codex','openclaw']){
  test(platform+' existing registry entry is never overwritten',t=>{
    const f=fixture(t);
    write(path.join(f.home,platform+'.json'),JSON.stringify(['existing config']));
    const before=snapshot(f.home);
    assert.notEqual(f.install(platform).status,0);
    assert.deepEqual(snapshot(f.home),before);
  });
}
test('failed Codex registration leaves a clean test home',t=>{
  const f=fixture(t);
  const before=snapshot(f.home);
  assert.notEqual(f.install('codex',{MOCK_FAIL:'yes'}).status,0);
  assert.deepEqual(snapshot(f.home),before);
});
