'use strict';

// From the repository root run node npm/pack.cjs. Pack only the audited CLI
// runtime, this entry point, its public help and the npm package metadata.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const root = path.dirname(__dirname);
const {version,engines} = require('../package.json');
const files = ['bin/stob-cli.cjs','extension/server/index.js','extension/manifest.json','package.json'];
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'stob-pack-'));
try {
  for (const file of files) {
    const dest = path.join(dir,'release',file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.copyFileSync(path.join(root,file),dest);
  }
  for (const file of ['stob.cjs','README.md']) fs.copyFileSync(path.join(__dirname,file),path.join(dir,file));
  fs.chmodSync(path.join(dir,'stob.cjs'),0o755);
  const pkg = {
    name:'@stob/cli', version, description:'Install Stob Core and plan outreach with Claude Desktop, Claude Code, Codex or OpenClaw.',
    homepage:'https://stob.ai/stob-core',
    repository:{type:'git',url:'git+https://github.com/StobCommunity/stob-cli.git',directory:'npm'},
    license:'UNLICENSED', engines, type:'commonjs', bin:{stob:'stob.cjs'},
    files:['stob.cjs',...files.map(file=>'release/'+file)],
    publishConfig:{access:'public',registry:'https://registry.npmjs.org/'}
  };
  fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify(pkg,null,2)+'\n');
  execFileSync('npm',['pack',dir,'--offline','--ignore-scripts','--json'],{stdio:'inherit'});
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
