"""Offline installer regression checks, run with python3 -B test-installer.py.

A separate temporary HOME, private CLI stub and transient package copy are
created for each case. No real Claude app, credential, network or npm is used.
Set STOB_TEST_CODEX=1 to also test the installed Codex CLI using a temporary
HOME and CODEX_HOME without opening an agent session.
"""
from __future__ import annotations

import errno
import hashlib
import json
import os
from pathlib import Path
import pty
import runpy
import secrets
import select
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import termios
import time
import unittest

HERE = Path(__file__).resolve().parent
NODE = Path(shutil.which('node')).resolve()
PROMPT = b'Stob invitation (hidden)'
CONFIRM_RENEW = b'Type REPLACE to continue (hidden)'
CHAT_LABEL = b'Copy and paste this into your private chat with '
CHAT_PROMPT = (b'Use Stob to onboard my business. Ask me one question at a time, '
               b'configure my outreach strategy and show me my subscription price before requesting payment.')
CLIENTS = {(): b'Claude Desktop', ('--code',): b'Claude Code',
           ('--codex',): b'Codex', ('--openclaw',): b'OpenClaw'}
FILE = Path('bin/stob-cli.cjs')
FILES = (FILE, Path('extension/manifest.json'), Path('extension/server/index.js'), Path('package.json'))
TEST_HTTPS = r"""
'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {Readable}=require('node:stream'), {EventEmitter}=require('node:events');
const home=process.env.HOME;
const fail=()=>{fs.writeFileSync(path.join(home,'unexpected-network'),'blocked');throw Error('Offline test');};
if(process.env.RENEW_FAIL) {
  const original=fs.renameSync;
  fs.renameSync=(a,b)=>{
    if(b===path.join(home,'.stob-cli','invitation'))throw Error('Synthetic rename interruption');
    return original(a,b);
  };
}
require('node:net').Socket.prototype.connect=fail;
require('node:tls').connect=fail;
require('node:http').request=fail;
require('node:http').get=fail;
globalThis.fetch=fail;
const https=require('node:https');
https.get=fail;
https.request=(options,cb)=>{
  const headers=Object.fromEntries(Object.entries(options.headers).map(([k,v])=>[k.toLowerCase(),v]));
  const billing=process.env.BILLING_FIXTURE;
  const sub=billing?.startsWith('sub.');
  const actions=sub ? ['subscription','cancel-subscription'] : billing ? ['status','quote','approve-domains','checkout']:['status'];
  const action=options.path.split('/').at(-1);
  if(options.hostname!=='api.stob.ai'||!actions.includes(action)||options.path!=='/v1/'+action||
     options.protocol!=='https:'||options.method!=='POST'||options.rejectUnauthorized===false||
     crypto.createHash('sha256').update(headers.authorization||'').digest('hex')!=='@@DIGEST@@')fail();
  fs.appendFileSync(path.join(home,'mock-requests'),action+'\n');
  const req=new EventEmitter();
  req.destroy=()=>{};
  req.end=payload=>{
    const quote_id='a'.repeat(64);
    const choice=billing==='sub.withdraw'?'withdraw':billing==='sub.final'?'accept_final':'end';
    const confirmation='c9'.repeat(32);
    const expected=action==='subscription'?{}:action==='cancel-subscription'?{confirmation,choice}:
          action==='status'?{}:action==='quote'?{expected_revision:1}:{quote_id};
    if(payload!==JSON.stringify(expected))fail();
    const data={
      status:'onboarding',complete:false,revision:0,live:false,missing:[],blockers:[],
      business:'',linkedin:false,new_domains:0,next_action:'answer_questions',
      quote_id:'',registry_pending:false,
      guidance:{stage:'Your business',step:1,steps:6,remaining:1,message:'Continue from the saved answer.'},payment_verified:false,outreach:false,purchases:false,setup:null
    };
    let response=data;
    if (sub) {
      const late=billing!=='sub.end';
      const done=action==='cancel-subscription';
      const due=Date.UTC(2032,5,12,8,30)/1000;
      const paying=late&&(!done||choice==='accept_final');
      const stopped=done&&!paying;
      response={status:done?'scheduled':'active',monthly_cents:31900,notice_days:5,live:false,
        paid_until:due,renewal_at:stopped?0:due,deadline:stopped?0:due-5*86400,
        ends_at:due+(paying?30:0)*86400,final_cents:paying?31900:0,
        confirmation:stopped?'':done?'cf'.repeat(32):confirmation};
    } else if (billing) {
      const approved=billing!=='pending'||action==='approve-domains';
      const q={quote_id,revision:1,live:false,business:'Demo',linkedin:false,new_domains:1,
               domains_approved:approved,domains:[{domain:'test.invalid',cents:1100}],
               terms:'Synthetic test',monthly_cents:31900,initial_cents:33000,setup_cents:1100,
               currency:'usd',expires_at:Math.floor(Date.now()/1000)+600,
               inboxes:20,linkedin_senders:0,prospecting_credit_target:4000};
      if(billing==='notice')q.terms='Synthetic test, deadline 120 hours before renewal.';
      if(action==='status')response={...data,revision:1,complete:true,quote_id,
                                    status:approved?'quoted':'approval_required'};
      else if(action==='checkout')response={quote_id,status:'open',live:false,
        checkout_url:'https://checkout.stripe.com/c/pay/cs_test_OfflineOnly123'};
      else response=q;
    }
    const res=Readable.from([Buffer.from(JSON.stringify(response))]);
    res.headers={'content-type':'application/json'};
    res.statusCode=200;
    queueMicrotask(()=>cb(res));
  };
  return req;
};
require('node:module').syncBuiltinESMExports();
"""
STUB = r"""
import json,os,pathlib,sys
home = pathlib.Path.home()
record = {'args':sys.argv[1:], 'invitation_in_env':'STOB_INVITATION' in os.environ}
with (home/'code-registration').open('a') as out:
    out.write(json.dumps(record)+'\n')
print('private-cli-marker',flush=True)
print('private-cli-marker',file=sys.stderr,flush=True)
if (home/'code-failure').exists():
    sys.exit(1)
"""
REGISTRY_STUB = r"""
import json, os, pathlib, sys
home = pathlib.Path.home()
host = pathlib.Path(sys.argv[0]).name
registry = home/(host+'-registry')
servers = json.loads(registry.read_text()) if registry.exists() else []
args = sys.argv[1:]
with (home/(host+'-calls')).open('a') as out:
    out.write(json.dumps([args, 'STOB_INVITATION' in os.environ])+'\n')
print('private-cli-marker', file=sys.stderr)
if args == ['mcp', 'list' if host=='codex' else 'status', '--json']:
    if (home/'invalid-inventory').exists():
        print((home/'invalid-inventory').read_text())
    else:
        print(json.dumps(servers if host=='codex' else {'servers':servers,'path':str(registry)}))
elif args[:3] == ['mcp','add','stob']:
    print('private-cli-marker')
    if (home/'registration-failure').exists():
        sys.exit(2)
    servers=[s for s in servers if s['name']!='stob']
    servers.append({'name':'stob','enabled':True,'args':args[3:]})
    registry.write_text(json.dumps(servers))
else:
    sys.exit(3)
"""


class Installer(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='Stob installer ')
        self.addCleanup(temporary.cleanup)
        self.sandbox = Path(temporary.name).resolve()
        self.home = self.sandbox/'Customer One'
        self.home.mkdir(mode=0o700)
        self.desktop = self.home/'Library/Application Support/Claude'
        self.config = self.desktop/'claude_desktop_config.json'
        self.root = self.home/'.stob-cli'
        self.wrapper = self.root/FILE
        self.secret = self.root/'invitation'
        self.registration = self.home/'code-registration'
        self.source = self.sandbox/'temporary npx package'
        self.script = self.source/FILE
        for rel in FILES+(Path('SHA256SUMS'),):
            if rel in FILES or (HERE/rel).is_file():
                (self.source/rel).parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(HERE/rel,self.source/rel)
        self.invitation = 'offline_invitation_'+secrets.token_hex(24)
        self.other = 'other_invitation_'+secrets.token_hex(24)
        self.guard = self.sandbox/'offline.cjs'
        fingerprint=hashlib.sha256(('Bearer '+self.invitation).encode()).hexdigest()
        self.guard.write_text(TEST_HTTPS.replace('@@DIGEST@@',fingerprint))
        self.bin=self.sandbox/'bin'
        self.bin.mkdir(mode=0o700)
        (self.bin/'node').symlink_to(NODE)
        stub=self.bin/'claude'
        stub.write_text('#!'+sys.executable+' -B\n'+STUB)
        stub.chmod(0o700)
        for host in ('codex','openclaw'):
            stub=self.bin/host
            stub.write_text('#!'+sys.executable+' -B\n'+REGISTRY_STUB)
            stub.chmod(0o700)
        # No ambient API keys, host CLI, npm credentials, config or default PATH.
        self.env={'HOME':str(self.home),'PATH':str(self.bin),'TMPDIR':str(self.sandbox),
                  'LANG':'C.UTF-8','TERM':'xterm','PYTHONDONTWRITEBYTECODE':'1'}
        self.seen=set()

    def tearDown(self):
        self.assertFalse((self.home/'unexpected-network').exists(),'Unexpected network attempt')

    def desktop_setup(self, original=None):
        self.desktop.mkdir(mode=0o700,parents=True,exist_ok=True)
        if original is not None:
            self.config.write_text(original if isinstance(original,str) else json.dumps(original))
            self.config.chmod(0o600)

    def backups(self):
        return list(self.desktop.glob(self.config.name+'.stob-backup-*'))

    def verify_absent(self,*data):
        for raw in data:
            for s in (self.invitation, self.other, 'private-cli-marker', *self.seen):
                self.assertFalse(s.encode() in raw,'Sensitive input or raw subprocess output was echoed')

    def check_chat_prompt(self,output,client=None):
        if client is None:
            self.assertNotIn(CHAT_LABEL,output)
            self.assertNotIn(CHAT_PROMPT,output)
            return
        self.assertIn(b'14 full days',output)
        self.assertIn(b'week 3',output)
        self.assertNotIn(b'stob-claude',output)
        self.assertEqual(output.count(CHAT_LABEL),1)
        self.assertEqual(output.count(CHAT_PROMPT),1)
        label=CHAT_LABEL+client
        self.assertIn(label,output)
        lines=[line for line in output.partition(label)[2].splitlines()[1:] if line]
        self.assertEqual(lines[:1],[CHAT_PROMPT])

    def cli(self,*args,answer=None,success=True,cancel=False,before_send=None,billing=False,
            renew=False,confirm='REPLACE',final=None):
        """Use a real TTY. Realistic billing confirmations contain no secrets."""
        if billing:self.assertIn(answer,('YES','','END','WITHDRAW','FINAL'))
        choice=billing and args==('cancel',)
        read_only=billing and args==('subscription',)
        if choice or read_only:self.seen.update({'c9'*32,'cf'*32})
        if final is not None:self.assertIn(final,('PAY 319','PAY 399','YES',''))
        supplied=self.invitation if answer is None else answer
        if len(supplied)>=10:
            self.seen.add(supplied)
        argv=[str(NODE),'--require',str(self.guard),str(self.script),'install',*args]
        if billing:argv[3:]=[str(self.wrapper),'billing',*args]
        if renew:argv[4]='renew'
        prompt=b'Enter your choice or press Return' if choice else b'Type YES to confirm' if billing else PROMPT
        pid,fd=pty.fork()
        if pid==0:
            try:
                os.chdir(self.sandbox)
                os.execve(str(NODE),argv,self.env)
            finally:
                os._exit(97)
        out=bytearray()
        sent=confirmed=final_sent=False
        status=None
        eof=False
        deadline=time.monotonic()+6
        try:
            while time.monotonic()<deadline:
                if not eof and select.select([fd],[],[],.025)[0]:
                    try:
                        data=os.read(fd,4096)
                    except OSError as exc:
                        if exc.errno!=errno.EIO:raise
                        data=b''
                    if not data:eof=True
                    else:out.extend(data)
                if renew and not confirmed and not eof and CONFIRM_RENEW in out:
                    if not termios.tcgetattr(fd)[3] & termios.ECHO:
                        os.write(fd,confirm.encode()+b'\r')
                        confirmed=True
                if not sent and not eof and prompt in out:
                    if billing or not termios.tcgetattr(fd)[3] & termios.ECHO:
                        if renew:self.assertTrue(confirmed and confirm=='REPLACE')
                        if before_send:before_send()
                        os.write(fd,b'\x03' if cancel else supplied.encode()+b'\r')
                        sent=True
                if sent and final is not None and not final_sent and b'Enter the exact payment confirmation' in out:
                    os.write(fd,final.encode()+b'\r')
                    final_sent=True
                if status is None:
                    done,result=os.waitpid(pid,os.WNOHANG)
                    if done:status=os.waitstatus_to_exitcode(result)
                if status is not None and eof:break
                if eof:time.sleep(.01)
        finally:
            os.close(fd)
            if status is None:
                try:os.kill(pid,signal.SIGKILL)
                except ProcessLookupError:pass
                os.waitpid(pid,0)
        self.verify_absent(out)
        self.assertIsNotNone(status,'Prompt or TTY process did not terminate in time')
        self.assertEqual(status==0,success,'Unexpected installer result: '+out.decode(errors='replace')[:300])
        if success and not read_only:self.assertTrue(sent,'No secure prompt received')
        if read_only:self.assertFalse(sent)
        if final is not None:self.assertTrue(final_sent)
        self.check_chat_prompt(out,CLIENTS[args] if success and not billing and not renew else None)
        if renew and success:self.assertIn(b'Replacement saved locally.',out)
        if billing:return bytes(out)
        self.assertFalse((self.home/'mock-requests').exists(),'Installation must not contact the service')
        return sent

    def pipe(self, program, args, data, *, extra=None):
        run=subprocess.run([str(NODE),'--require',str(self.guard),str(program),*args],
                           input=data,capture_output=True,cwd=self.sandbox,
                           env=self.env|(extra or {}),timeout=6)
        self.verify_absent(run.stdout,run.stderr)
        if run.returncode:
            self.check_chat_prompt(run.stdout+run.stderr)
        return run

    def expect_files(self):
        self.assertEqual(stat.S_IMODE(self.root.stat().st_mode),0o700)
        self.assertEqual(stat.S_IMODE(self.secret.stat().st_mode),0o600)
        self.assertTrue(self.secret.read_text().strip()==self.invitation,'Wrong saved invitation')
        for rel in FILES:
            file=self.root/rel
            self.assertTrue(file.is_file() and not file.is_symlink())
            self.assertEqual(file.read_bytes(),(self.source/rel).read_bytes())
        for item in self.home.rglob('*'):
            if item.is_file() and item!=self.secret:
                self.verify_absent(item.read_bytes())

    def expect_desktop(self):
        document=json.loads(self.config.read_text())
        stob=document['mcpServers']['stob']
        self.assertEqual(stob,{'command':str(NODE),'args':[str(self.wrapper)]})
        self.assertFalse(self.registration.exists())
        return document

    def handshake(self, *, success=True):
        packets=[
            {'id':1,'method':'initialize','params':{'protocolVersion':'2025-06-18',
                'capabilities':{},'clientInfo':{'name':'local-test','version':'1'}}},
            {'method':'notifications/initialized','params':{}},
            {'id':2,'method':'tools/list','params':{}},
            {'id':3,'method':'tools/call','params':{'name':'status','arguments':{}}},
        ]
        raw=b''.join(json.dumps({'jsonrpc':'2.0',**p}).encode()+b'\n' for p in packets)
        res=self.pipe(self.wrapper,[],raw)
        if not success:
            self.assertNotEqual(res.returncode,0)
            self.assertFalse((self.home/'mock-requests').exists())
            return
        self.assertEqual(res.returncode,0,res.stderr.decode(errors='replace')[:240])
        replies=[json.loads(row) for row in res.stdout.splitlines()]
        self.assertEqual([v['id'] for v in replies],[1,2,3])
        self.assertEqual(replies[0]['result']['protocolVersion'],'2025-06-18')
        self.assertEqual(sorted(t['name'] for t in replies[1]['result']['tools']),
                         ['approve_domains','cancel_subscription','checkout','connect_crm','crm_status','onboard','quote','status','subscription'])
        result=replies[2]['result']
        self.assertFalse(result.get('isError',False))
        self.assertEqual(json.loads(result['content'][0]['text'])['status'],'onboarding')
        self.assertEqual((self.home/'mock-requests').read_text(),'status\n')

    def test_billing_cannot_receive_piped_consent(self):
        self.desktop_setup()
        self.cli()
        for action in ('approve-domains','checkout','cancel','subscription'):
            self.assertNotEqual(self.pipe(self.wrapper,['billing',action],b'YES\n').returncode,0)
        self.assertFalse((self.home/'mock-requests').exists())

    def test_billing_separate_terminal_confirmations(self):
        self.desktop_setup()
        self.cli()
        self.env['BILLING_FIXTURE']='pending'
        history=self.home/'mock-requests'
        out=self.cli('approve-domains',answer='YES',billing=True)
        self.assertIn(b'test.invalid   US$11.00',out)
        self.assertNotIn(b'checkout.stripe.com',out)
        self.assertEqual(history.read_text().splitlines(),['status','quote','approve-domains'])
        self.env['BILLING_FIXTURE']='approved'
        out=self.cli('checkout',answer='',success=False,billing=True)
        self.assertIn(b'US$330.00',out)
        self.assertNotIn(b'checkout.stripe.com',out)
        self.assertNotIn('checkout',history.read_text())
        out=self.cli('checkout',answer='YES',billing=True)
        self.assertIn(b'Stob.AI | TEST',out)
        self.assertIn(b'https://checkout.stripe.com/c/pay/cs_test_OfflineOnly123',out)
        self.assertEqual(history.read_text().splitlines().count('checkout'),1)

    def test_terminal_subscription_is_private_and_read_only(self):
        self.cli('--code')
        self.env['BILLING_FIXTURE']='sub.withdraw'
        output=self.cli('subscription',answer='',billing=True)
        self.assertIn(b'2032-06-07 08:30:00 UTC',output)
        self.assertIn(b'US$319.00',output)
        self.assertNotIn(b'confirmation',output)
        self.assertEqual((self.home/'mock-requests').read_text().splitlines(),['subscription'])

    def test_terminal_cancel_and_withdrawal(self):
        self.cli('--code')
        history=self.home/'mock-requests'
        for mode,reply in [('sub.end','END'),('sub.withdraw','WITHDRAW')]:
            self.env['BILLING_FIXTURE']=mode
            history.write_text('')
            self.cli('cancel',answer='',success=False,billing=True)
            self.assertEqual(history.read_text().splitlines(),['subscription'])
            result=self.cli('cancel',answer=reply,billing=True)
            self.assertIn(b'No further automatic payment',result)
            self.assertEqual(history.read_text().splitlines(),['subscription','subscription','cancel-subscription'])

    def test_terminal_final_renewal_requires_reaffirmation(self):
        self.cli('--code')
        self.env['BILLING_FIXTURE']='sub.final'
        history=self.home/'mock-requests'
        for response in ('','YES','PAY 399'):
            history.write_text('')
            self.cli('cancel',answer='FINAL',final=response,success=False,billing=True)
            self.assertEqual(history.read_text().splitlines(),['subscription'])
        result=self.cli('cancel',answer='FINAL',final='PAY 319',billing=True)
        self.assertIn(b'type PAY 319',result)
        self.assertIn(b'one final monthly renewal of US$319.00',result)
        self.assertIn(b'2032-07-12 08:30:00 UTC',result)
        self.assertIn(b'One final renewal is scheduled',result)
        self.assertEqual(history.read_text().splitlines(),['subscription','subscription','cancel-subscription'])

    def test_terminal_notice_and_charge_confirmation(self):
        self.cli('--code')
        self.env['BILLING_FIXTURE']='notice'
        output=self.cli('checkout',answer='',success=False,billing=True)
        self.assertIn(b'14 full days',output)
        self.assertIn(b'week 3',output)
        self.assertIn(b'Results are not guaranteed.',output)
        self.assertIn(b'I agree to the 5-day (120-hour) notice period',output)
        self.assertIn(b'first and recurring charges',output)
        self.assertNotIn('checkout',(self.home/'mock-requests').read_text())
        output=self.cli('checkout',answer='YES',billing=True)
        self.assertIn(b'Private checkout link',output)

    def test_help_and_absent_desktop_are_nonmutating(self):
        self.assertEqual(self.pipe(self.script,['--help'],b'').returncode,0)
        self.cli(success=False)
        self.assertFalse(self.root.exists() or self.desktop.exists() or self.registration.exists())

    def test_noninteractive_install_rejected_even_with_invitation_env(self):
        self.desktop_setup()
        result=self.pipe(self.script,['install'],self.invitation.encode()+b'\n',
                         extra={'STOB_INVITATION':self.invitation})
        self.assertNotEqual(result.returncode,0)
        self.assertFalse(self.root.exists() or self.config.exists())

    def test_malformed_credentials_do_not_install(self):
        self.desktop_setup()
        for bad in ['short','bad space '+'A'*53,'sk_'+'live_'+'x'*46,'Z'*101]:
            self.cli(answer=bad,success=False)
            self.assertFalse(self.root.exists() or self.config.exists())

    def test_private_chat_prompt_for_each_client_after_registration(self):
        self.desktop_setup()
        for args,client in CLIENTS.items():
            with self.subTest(client=client):
                self.cli(*args)

    def test_ctrl_c_cancels_without_changes(self):
        self.desktop_setup()
        for args,client in CLIENTS.items():
            with self.subTest(client=client):
                self.assertTrue(self.cli(*args,cancel=True,success=False))
                self.assertFalse(self.root.exists() or self.config.exists())

    def test_renew_replaces_only_local_invitation_and_resumes_new_session(self):
        self.desktop_setup()
        self.cli()
        self.cli('--codex')
        before={p:p.read_bytes() for p in self.home.rglob('*') if p.is_file() and p!=self.secret}
        previous=self.secret.stat()
        self.cli(renew=True,answer=self.other)
        self.assertNotEqual(previous.st_ino,self.secret.stat().st_ino)
        self.assertEqual(stat.S_IMODE(self.secret.stat().st_mode),0o600)
        self.assertTrue(self.secret.read_text()==self.other)
        self.assertTrue(before=={p:p.read_bytes() for p in self.home.rglob('*') if p.is_file() and p!=self.secret})
        self.assertFalse((self.home/'.stob-cli.update').exists())
        self.guard.write_text(TEST_HTTPS.replace('@@DIGEST@@',hashlib.sha256(('Bearer '+self.other).encode()).hexdigest()))
        self.handshake()

    def test_renew_preserves_earlier_release_files(self):
        self.cli('--code')
        pins=runpy.run_path(str(HERE/'test-update.py'))
        # Model an actual older terminal installation, with the registered launcher intact.
        legacy = self.home/'.stob-claude'
        self.root.rename(legacy)
        self.root = legacy
        self.secret = self.root/'invitation'
        self.wrapper = self.root/pins['LAUNCHER']
        (self.root/FILE).rename(self.wrapper)
        for blobs in (pins['BLOBS'],pins['BLOBS_120'],pins['BLOBS_130'],pins['BLOBS_130_RENEW'],pins['BLOBS_150']):
            with self.subTest(version=blobs[pins['LAUNCHER']]):
                self.secret.write_text(self.invitation)
                before={}
                for rel,oid in blobs.items():
                    before[rel]=subprocess.check_output(['git','cat-file','blob',oid],cwd=HERE,
                                                        env={**os.environ,'GIT_NO_LAZY_FETCH':'1'})
                    (self.root/rel).write_bytes(before[rel])
                self.cli(renew=True,answer=self.other)
                self.assertTrue(self.secret.read_text()==self.other)
                self.assertTrue(all((self.root/rel).read_bytes()==data for rel,data in before.items()))
        self.assertFalse(self.cli('--codex',answer=self.other,success=False))
        self.assertEqual(self.pipe(self.script,['update'],b'').returncode,0)
        self.cli('--codex',answer=self.other)
        self.assertEqual(self.wrapper.read_bytes(),self.script.read_bytes())
        self.assertFalse((self.home/'.stob-cli').exists())
        self.assertIn(str(self.wrapper), (self.home/'codex-registry').read_text())
        self.guard.write_text(TEST_HTTPS.replace('@@DIGEST@@',hashlib.sha256(('Bearer '+self.other).encode()).hexdigest()))
        self.handshake()

    def test_neutral_install_and_conflicting_legacy_directory(self):
        self.cli('--openclaw')
        self.assertNotIn('claude', (self.home/'openclaw-registry').read_text().lower())
        self.assertIn(b'already installed',self.pipe(self.script,['update'],b'').stdout)
        old=self.home/'.stob-claude'
        old.mkdir(mode=0o700)
        self.assertFalse(self.cli('--codex',success=False))
        self.assertFalse(self.cli(renew=True,success=False))
        self.assertNotEqual(self.pipe(self.script,['update'],b'').returncode,0)
        self.assertEqual(list(old.iterdir()),[])
        self.expect_files()

    def test_renew_requires_explicit_confirmation_and_hidden_input(self):
        self.assertFalse(self.cli(renew=True,success=False,answer=self.other))
        self.cli('--code')
        for answer in ('', 'NO', self.other):
            self.assertFalse(self.cli(renew=True,confirm=answer,answer=self.other,success=False))
        for args in (['renew'],['renew',self.other]):
            r=self.pipe(self.script,args,b'REPLACE\r'+self.other.encode()+b'\r',extra={'STOB_INVITATION':self.other})
            self.assertNotEqual(r.returncode,0)
        for answer in (self.invitation,'short','sk_'+'live_'+'x'*46):
            self.assertTrue(self.cli(renew=True,answer=answer,success=False))
        self.assertTrue(self.cli(renew=True,answer=self.other,cancel=True,success=False))
        self.expect_files()

    def test_renew_rejects_unsafe_files_and_pending_update(self):
        self.cli('--code')
        lock=self.home/'.stob-cli.update'
        lock.mkdir(mode=0o700)
        self.assertFalse(self.cli(renew=True,answer=self.other,success=False))
        lock.rmdir()
        self.secret.chmod(0o644)
        self.assertFalse(self.cli(renew=True,answer=self.other,success=False))
        self.secret.chmod(0o600)
        outside=self.sandbox/'saved'
        os.link(self.secret,outside)
        self.assertFalse(self.cli(renew=True,answer=self.other,success=False))
        self.secret.unlink()
        self.secret.symlink_to(outside)
        self.assertFalse(self.cli(renew=True,answer=self.other,success=False))
        self.secret.unlink()
        outside.rename(self.secret)
        self.wrapper.write_bytes(self.wrapper.read_bytes()+b' ')
        self.assertFalse(self.cli(renew=True,answer=self.other,success=False))
        self.assertTrue(self.secret.read_text()==self.invitation)

    def test_renew_interruption_and_external_change_preserve_prior_file(self):
        self.cli('--code')
        self.env['RENEW_FAIL']='1'
        inode=self.secret.stat().st_ino
        self.assertTrue(self.cli(renew=True,answer=self.other,success=False))
        self.assertEqual(inode,self.secret.stat().st_ino)
        self.expect_files()
        del self.env['RENEW_FAIL']
        changed=secrets.token_urlsafe(48)
        self.seen.add(changed)
        self.assertTrue(self.cli(renew=True,answer=self.other,success=False,
                                 before_send=lambda:self.secret.write_text(changed)))
        self.assertTrue(self.secret.read_text()==changed)
        self.assertFalse((self.home/'.stob-cli.update').exists())

    def test_desktop_config_and_runtime_survive_removing_transient_package(self):
        self.desktop_setup()
        self.cli()
        self.expect_files()
        self.expect_desktop()
        self.assertFalse(self.backups())
        shutil.rmtree(self.source)
        self.handshake()

    def test_config_merge_backup_and_safe_repeat(self):
        prior={'mcpServers':{'unrelated':{'command':'some other tool','args':['a b']}},
               'preferences':{'theme':'dark','locale':'en-GB'}}
        self.desktop_setup(prior)
        old=self.config.read_bytes()
        self.cli()
        self.expect_files()
        document=self.expect_desktop()
        del document['mcpServers']['stob']
        self.assertEqual(document,prior)
        self.assertEqual(len(self.backups()),1)
        self.assertEqual(self.backups()[0].read_bytes(),old)
        self.assertFalse(self.backups()[0].stat().st_mode&0o077)
        current=self.config.read_bytes()
        self.cli()
        self.assertEqual(current,self.config.read_bytes())
        self.assertEqual(len(self.backups()),1)
        self.cli(answer=self.other,success=False)
        self.assertEqual(current,self.config.read_bytes())
        self.expect_files()

    def test_malformed_and_ambiguous_configs_are_preserved(self):
        for original in ['{','[]','null','{"mcpServers":[]}','{"mcpServers":null}',
                         '{"mcpServers":{},"mcpServers":{}}',
                         r'{"mcpServers":{},"mcpS\u0065rvers":{}}']:
            with self.subTest(original=original):
                self.desktop_setup(original)
                self.cli(success=False)
                self.assertFalse(self.root.exists() or self.backups())
                self.assertEqual(self.config.read_text(),original)

    def test_conflicting_stob_registration_is_preserved(self):
        original={'mcpServers':{'stob':{'command':'/existing/bin/stob','args':['other']}}}
        self.desktop_setup(original)
        self.cli(success=False)
        self.assertEqual(json.loads(self.config.read_text()),original)
        self.assertFalse(self.root.exists() or self.backups())

    def test_symlink_hardlink_and_unsafe_mode_on_config(self):
        self.desktop_setup()
        outside=self.sandbox/'external'
        outside.write_text('{}')
        outside.chmod(0o600)
        self.config.symlink_to(outside)
        self.cli(success=False)
        self.assertTrue(self.config.is_symlink())
        self.config.unlink()
        os.link(outside,self.config)
        self.cli(success=False)
        self.assertTrue(self.config.samefile(outside))
        self.config.unlink()
        self.desktop_setup('{}')
        self.config.chmod(0o666)
        self.cli(success=False)
        self.assertFalse(self.root.exists() or self.backups())
        self.assertEqual(outside.read_text(),'{}')
        self.assertEqual(self.config.read_text(),'{}')

    def test_foreign_or_linked_install_directory_is_untouched(self):
        self.desktop_setup()
        outside=self.sandbox/'elsewhere'
        outside.mkdir(mode=0o700)
        self.root.symlink_to(outside,target_is_directory=True)
        self.cli(success=False)
        self.assertEqual(list(outside.iterdir()),[])
        self.root.unlink()
        self.root.mkdir(mode=0o700)
        marker=self.root/'foreign.txt'
        marker.write_text('preserve')
        self.cli(success=False)
        self.assertFalse(self.config.exists())
        self.assertEqual(list(self.root.iterdir()),[marker])
        self.assertEqual(marker.read_text(),'preserve')

    def test_concurrent_config_change_aborts_registration(self):
        self.desktop_setup({'preferences':{'locale':'en-GB'}})
        external='{"mcpServers":{"third-party":{"command":"other"}}}'
        def update():
            self.config.write_text(external)
        self.assertTrue(self.cli(before_send=update,success=False))
        self.assertEqual(self.config.read_text(),external)
        self.assertFalse(self.root.exists() or self.backups())

    def test_concurrent_creation_does_not_overwrite_user_config(self):
        self.desktop_setup()
        self.assertTrue(self.cli(before_send=lambda:self.config.write_text('{}'),success=False))
        self.assertEqual(self.config.read_text(),'{}')
        self.assertFalse(self.root.exists() or self.backups())
        self.assertEqual(list(self.desktop.iterdir()),[self.config])

    def test_symlink_to_desktop_directory_does_not_redirect_installation(self):
        outside=self.sandbox/'outside'
        outside.mkdir(mode=0o700)
        self.desktop.parent.mkdir(parents=True)
        self.desktop.symlink_to(outside,target_is_directory=True)
        self.cli(success=False)
        self.assertEqual(list(outside.iterdir()),[])
        self.assertFalse(self.root.exists())

    def test_source_integrity_checked_before_prompt(self):
        self.desktop_setup()
        manifest=self.source/'extension/manifest.json'
        manifest.write_bytes(manifest.read_bytes()+b' ')
        self.assertFalse(self.cli(success=False))
        self.assertFalse(self.config.exists() or self.root.exists())

    def test_installed_server_integrity_checked_before_responding(self):
        self.desktop_setup()
        self.cli()
        script=self.root/'extension/server/index.js'
        script.write_bytes(script.read_bytes()+b' ')
        self.handshake(success=False)

    def test_code_conflict_preserves_existing_desktop_registration(self):
        self.desktop_setup()
        self.cli()
        saved=self.config.read_bytes()
        (self.home/'code-failure').touch()
        self.cli('--code',success=False)
        self.assertTrue(self.registration.exists())
        self.assertEqual(saved,self.config.read_bytes())
        self.expect_files()
        self.handshake()

    def test_runtime_rejects_unprotected_or_linked_credential(self):
        self.desktop_setup()
        self.cli()
        self.secret.chmod(0o644)
        self.handshake(success=False)
        self.secret.chmod(0o600)
        outside=self.sandbox/'external-access'
        self.secret.rename(outside)
        self.secret.symlink_to(outside)
        self.handshake(success=False)

    def test_code_registers_absolute_paths_without_credentials(self):
        self.cli('--code')
        self.assertFalse(self.config.exists())
        self.expect_files()
        calls=[json.loads(line) for line in self.registration.read_text().splitlines()]
        self.assertEqual(calls,[{'args':['mcp','add','--scope','user','--transport','stdio','stob',
                                        '--',str(NODE),str(self.wrapper)],'invitation_in_env':False}])
        shutil.rmtree(self.source)
        self.handshake()

    def test_code_registration_failure_rolls_back_only_new_install(self):
        (self.home/'code-failure').touch()
        self.cli('--code',success=False)
        self.assertTrue(self.registration.exists())
        self.assertFalse(self.root.exists() or self.config.exists())
        self.verify_absent(self.registration.read_bytes())

    def expect_host(self,host):
        before=[{'name':'other','enabled':False,'args':['--preserve']}]
        registry=self.home/(host+'-registry')
        registry.write_text(json.dumps(before))
        self.cli('--'+host)
        self.assertFalse(self.registration.exists() or self.config.exists())
        self.expect_files()
        codex=host=='codex'
        inventory=['mcp','list' if codex else 'status','--json']
        launch=(['--',str(NODE),str(self.wrapper)] if codex else
                ['--command',str(NODE),'--arg',str(self.wrapper),'--no-probe','--approval','prompt'])
        calls=[json.loads(row) for row in (self.home/(host+'-calls')).read_text().splitlines()]
        self.assertEqual(calls,[[inventory,False],[inventory,False],[['mcp','add','stob']+launch,False]])
        self.assertEqual(json.loads(registry.read_text()),before+[{'name':'stob','enabled':True,'args':launch}])
        prior=registry.read_bytes()
        self.assertFalse(self.cli('--'+host,success=False))
        self.assertEqual(registry.read_bytes(),prior)
        shutil.rmtree(self.source)
        self.handshake()

    def test_codex_uses_local_stdio_and_preserves_other_servers(self):
        self.expect_host('codex')

    def test_openclaw_uses_local_stdio_with_running_gateway_support(self):
        self.expect_host('openclaw')

    def test_missing_cli_fails_before_secret_prompt(self):
        for host in ('codex','openclaw'):
            (self.bin/host).unlink()
            self.assertFalse(self.cli('--'+host,success=False))
        self.assertFalse(self.root.exists())

    def test_invalid_registry_fails_before_secret_prompt(self):
        for host in ('codex','openclaw'):
            for value in ('private-cli-marker','{"ok":false}', '[{}]', '{"servers":[{"unknown":1}]}'):
                (self.home/'invalid-inventory').write_text(value)
                self.assertFalse(self.cli('--'+host,success=False))
        self.assertFalse(self.root.exists())

    def test_concurrent_add_is_preserved_even_if_disabled(self):
        for host in ('codex','openclaw'):
            registry=self.home/(host+'-registry')
            external=json.dumps([{'name':'stob','enabled':False,'args':['keep']}])
            self.assertTrue(self.cli('--'+host,before_send=lambda:registry.write_text(external),success=False))
            self.assertEqual(registry.read_text(),external)
            self.assertFalse(self.root.exists())

    def test_registration_failures_preserve_old_install_only(self):
        (self.home/'registration-failure').touch()
        for host in ('codex','openclaw'):
            self.assertTrue(self.cli('--'+host,success=False))
            self.assertFalse(self.root.exists())
        self.desktop_setup()
        self.cli()
        prior=self.config.read_bytes()
        for host in ('codex','openclaw'):
            self.assertTrue(self.cli('--'+host,success=False))
            self.assertEqual(self.config.read_bytes(),prior)
            self.expect_files()

    def test_multiple_hosts_share_one_local_identity(self):
        self.desktop_setup()
        self.cli()
        prior=self.config.read_bytes()
        self.cli('--codex')
        self.cli('--openclaw',answer=self.other,success=False)
        self.assertFalse((self.home/'openclaw-registry').exists())
        self.cli('--openclaw')
        self.expect_files()
        self.assertEqual(self.config.read_bytes(),prior)
        self.handshake()

    def test_multiple_or_unknown_targets_rejected_without_prompt(self):
        for args in [('--codex','--openclaw'),('--openclaw','--code'),('--unknown',)]:
            self.assertFalse(self.cli(*args,success=False))
        self.assertFalse(self.root.exists())

    @unittest.skipUnless(os.environ.get('STOB_TEST_CODEX')=='1','Optional isolated Codex CLI check')
    def test_real_codex_cli_in_isolated_home(self):
        codex=shutil.which('codex')
        self.assertIsNotNone(codex)
        (self.bin/'codex').unlink()
        (self.bin/'codex').symlink_to(codex)
        location=self.home/'.codex'
        location.mkdir(mode=0o700)
        self.env['CODEX_HOME']=str(location)
        config=location/'config.toml'
        config.write_text('project_doc_max_bytes = 31600\n[mcp_servers.other]\ncommand = "preserve"\nenabled = false\n')
        self.cli('--codex')
        self.verify_absent(config.read_bytes())
        self.assertIn('project_doc_max_bytes = 31600',config.read_text())
        result=subprocess.run([codex,'mcp','list','--json'],env=self.env,cwd=self.home,
                              capture_output=True,check=True,timeout=10)
        self.verify_absent(result.stdout,result.stderr)
        servers={s['name']:s for s in json.loads(result.stdout)}
        self.assertFalse(servers['other']['enabled'])
        self.assertEqual(servers['other']['transport']['command'],'preserve')
        self.assertEqual(servers['stob']['transport']['type'],'stdio')
        self.assertEqual(servers['stob']['transport']['command'],str(NODE))
        self.assertEqual(servers['stob']['transport']['args'],[str(self.wrapper)])
        self.assertTrue(servers['stob']['enabled'])
        saved=config.read_bytes()
        self.assertFalse(self.cli('--codex',success=False))
        self.assertEqual(config.read_bytes(),saved)
        self.handshake()


if __name__=='__main__':
    unittest.main()
