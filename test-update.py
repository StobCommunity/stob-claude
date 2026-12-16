"""Offline migration checks. Run from a Git clone that includes 1.1.2, 1.2.0 both editions of 1.3.0, 1.5.0 and 1.6.0."""
from pathlib import Path
import os
import secrets
import shutil
import stat
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent
NODE = shutil.which('node')
LAUNCHER = 'bin/stob-claude.cjs'
PUBLIC = 'bin/stob-cli.cjs'
# Pin the old Git blobs independently of the launcher's SHA-256 checks.
BLOBS = {
    LAUNCHER: '023133e38891a9e404f0cad6b7a8fbf614af6aac',
    'extension/manifest.json': 'c5e92feea9039e970b61022d6507569dd2045b20',
    'extension/server/index.js': '35b24bd1473ec42a697f4e539847d8ad0f1585cb',
    'package.json': 'd8e74aebcb3b8b343813eb60b0fb7de7b2820024',
}
BLOBS_120 = {
    LAUNCHER: '9098ae684d258d854109babb266b027feeba1272',
    'extension/manifest.json': 'b9aaf7d96847c8dd812b41cbcfae85258dc9fcfc',
    'extension/server/index.js': '5cee81aa7411ff4b41691fb7929de5b603ed14c8',
    'package.json': '3ab73ccd993998db0d151c875bbbb4d4bd933623',
}
BLOBS_130 = {
    LAUNCHER: '3a8dfe08efc4827cbfb796d3f50c2a5e00dab1af',
    'extension/manifest.json': '747150c2182dbbfdff41b051dc2e4a8a81cda103',
    'extension/server/index.js': 'db719d910442947bada43648c0e404f2c526c39b',
    'package.json': '5cd3c98556946c505e4b898dc9e6b4a080bca7b7',
}
BLOBS_130_RENEW = {**BLOBS_130, LAUNCHER: '657c2395519eccae7c0054954cc7e38c5ee1e0c3'}
BLOBS_150 = {
    LAUNCHER: '7bcabc97a34d18eb3ada854be9894b79c2085451',
    'extension/manifest.json': 'd094cb0d1d8171ed84faac2827842fd1c6c15ed1',
    'extension/server/index.js': 'e89ee1354d1f0a6dba8bc69bae874ce842eab781',
    'package.json': 'b47fee89a7f9fb7cf508de278223954eeff259f6',
}
BLOBS_160 = {
    LAUNCHER: '00c590673a328f650b8bec84df3a73aa71f65cdc',
    'extension/manifest.json': '67f32b6a8a2c2a0deab998acc781bce4bfb86d9c',
    'extension/server/index.js': 'dda75f3ed07a0b79011b537e02d753f7cb2e55ab',
    'package.json': '4e9b61a808a443d582ecd2233f1bf1928ba179f9',
}
GUARD = r"""
const fs = require('node:fs');
const forbidden = () => { fs.writeFileSync('unexpected','blocked'); throw Error(); };
for (const name of ['execFile','execFileSync','spawn','spawnSync','exec','execSync','fork'])
  require('node:child_process')[name] = forbidden;
require('node:net').Socket.prototype.connect = forbidden;
require('node:https').request = forbidden;
globalThis.fetch = forbidden;
if (process.env.FAIL) {
  const [method,step] = process.env.FAIL.split('/');
  const original = fs[method];
  let count = 0;
  fs[method] = (...args) => {
    if (++count === Number(step)) {
      if (process.env.CONFLICT) fs.writeFileSync(args[1],'external edit',{flag:'wx'});
      throw Error('Injected failure');
    }
    return original(...args);
  };
}
"""


class Update(unittest.TestCase):
    origins = BLOBS

    @classmethod
    def setUpClass(cls):
        cls.old = {name:subprocess.check_output(['git','cat-file','blob',oid], cwd=ROOT,
                   env={**os.environ, 'GIT_NO_LAZY_FETCH':'1'}) for name,oid in cls.origins.items()}

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix='Stob update ')
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.guard = self.home/'offline.cjs'
        self.guard.write_text(GUARD)
        self.config = self.home/'host-config'
        self.config.write_text('untouched')
        self.lock = self.home/'.stob-claude.update'
        self.install = self.home/'.stob-claude'
        self.install.mkdir(mode=0o700)
        for folder in ['bin','extension','extension/server']:
            (self.install/folder).mkdir(mode=0o700)
        for name,data in self.old.items():
            p = self.install/name
            p.write_bytes(data)
            p.chmod(0o700 if name == LAUNCHER else 0o600)
        self.token = secrets.token_urlsafe(48).encode()
        self.secret = self.install/'invitation'
        self.secret.write_bytes(self.token)
        self.secret.chmod(0o600)

    def snapshot(self):
        def state(p):
            s = p.lstat()
            data = os.readlink(p) if p.is_symlink() else p.read_bytes() if p.is_file() else None
            return (s.st_ino, s.st_mode, s.st_nlink, data)
        return {p.relative_to(self.home):state(p) for p in self.home.rglob('*')}

    def update(self, success=False, *, fail='', conflict=False, source=ROOT, args=('update',)):
        result = subprocess.run([NODE,'--require',str(self.guard),str(source/PUBLIC),*args],
            cwd=self.home, env={'HOME':str(self.home),'PATH':'','FAIL':fail,
            'CONFLICT':'1' if conflict else ''}, input=b'',capture_output=True,timeout=5)
        output = result.stdout + result.stderr
        self.assertFalse(self.token in output or b'Stob invitation (hidden)' in output)
        self.assertFalse((self.home/'unexpected').exists())
        self.assertEqual(self.config.read_text(),'untouched')
        self.assertEqual(result.returncode == 0,success,output.decode(errors='replace')[:250])
        return output

    def unchanged(self,**kwargs):
        before = self.snapshot()
        self.update(**kwargs)
        self.assertTrue(before == self.snapshot(),'A failed update changed local files')

    def test_upgrade_preserves_invitation_and_repeat_is_noop(self):
        identity = self.secret.stat()
        self.assertIn(b'1.6.1',self.update(True))
        self.assertFalse(self.lock.exists())
        self.assertTrue(self.secret.read_bytes() == self.token)
        self.assertEqual(self.secret.stat().st_ino,identity.st_ino)
        self.assertEqual(self.secret.stat().st_mtime_ns,identity.st_mtime_ns)
        self.assertEqual(stat.S_IMODE(self.secret.stat().st_mode),0o600)
        for name in BLOBS:
            file = self.install/name
            self.assertTrue(file.read_bytes() == (ROOT/(PUBLIC if name == LAUNCHER else name)).read_bytes(),name)
            self.assertEqual(stat.S_IMODE(file.stat().st_mode),0o700 if name==LAUNCHER else 0o600)
        before = self.snapshot()
        self.assertIn(b'already',self.update(True))
        self.assertTrue(self.snapshot()==before)

    def test_refuses_each_modified_file(self):
        for name,original in self.old.items():
            with self.subTest(name=name):
                file = self.install/name
                file.write_bytes(original+b' ')
                self.unchanged()
                file.write_bytes(original)

    def test_refuses_files_mixed_between_supported_versions(self):
        other = BLOBS if self.origins is BLOBS_120 else BLOBS_120
        for name,oid in other.items():
            with self.subTest(name=name):
                file = self.install/name
                file.write_bytes(subprocess.check_output(['git','cat-file','blob',oid], cwd=ROOT,
                    env={**os.environ, 'GIT_NO_LAZY_FETCH':'1'}))
                self.unchanged()
                file.write_bytes(self.old[name])

    def test_refuses_unsupported_layout_and_missing_installation(self):
        self.unchanged(args=('update','--codex'))
        (self.install/'extension/server/unrelated').write_text('keep')
        self.unchanged()
        self.install.rename(self.home/'other')
        self.unchanged()
        self.install.symlink_to(self.home/'other',target_is_directory=True)
        self.unchanged()

    def test_refuses_unsafe_or_invalid_invitation(self):
        self.secret.chmod(0o644)
        self.unchanged()
        self.secret.chmod(0o600)
        self.secret.write_bytes(b'invalid')
        self.unchanged()
        self.secret.write_bytes(self.token)
        outside = self.home/'elsewhere'
        os.link(self.secret,outside)
        self.unchanged()
        self.secret.unlink()
        self.unchanged()
        self.secret.symlink_to(outside)
        self.unchanged()

    def test_refuses_linked_or_unsafe_code_and_directories(self):
        file = self.install/LAUNCHER
        file.chmod(0o755)
        self.unchanged()
        file.chmod(0o700)
        os.link(file,self.home/'alternate')
        self.unchanged()
        (self.home/'alternate').unlink()
        folder = self.install/'extension'
        folder.chmod(0o775)
        self.unchanged()
        folder.chmod(0o700)
        folder.rename(self.home/'external')
        folder.symlink_to(self.home/'external',target_is_directory=True)
        self.unchanged()

    def test_conflicting_transaction_is_left_alone(self):
        self.lock.mkdir(mode=0o700)
        (self.lock/'keep').write_text('prior recovery')
        self.unchanged()

    def test_rejects_corrupt_update_package(self):
        source = self.home/'source'
        for name in BLOBS:
            if name == LAUNCHER: name = PUBLIC
            (source/name).parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(ROOT/name,source/name)
        for name in ('extension/manifest.json','extension/server/index.js','package.json'):
            with self.subTest(name=name):
                (source/name).write_text('damaged')
                self.unchanged(source=source)
                shutil.copy2(ROOT/name,source/name)

    def test_rollback_restores_all_files_at_each_failure_point(self):
        for op in ('writeFileSync','renameSync','linkSync','unlinkSync'):
            for i in range(1,5):
                with self.subTest(op=op,step=i):
                    self.unchanged(fail=f'{op}/{i}')

    def test_simultaneous_conflicting_edit_and_original_are_preserved(self):
        result = self.update(fail='linkSync/2',conflict=True)
        self.assertIn(b'recovery',result)
        self.assertEqual((self.install/'extension/manifest.json').read_text(),'external edit')
        self.assertTrue((self.lock/'old-1').read_bytes()==self.old['extension/manifest.json'])
        self.assertTrue(self.secret.read_bytes()==self.token)
        self.assertTrue((self.install/LAUNCHER).read_bytes()==self.old[LAUNCHER])


class UpdateFrom120(Update):
    origins = BLOBS_120


class UpdateFrom130(Update):
    origins = BLOBS_130


class UpdateFrom130Renew(Update):
    origins = BLOBS_130_RENEW


class UpdateFrom150(Update):
    origins = BLOBS_150


class UpdateFrom160(Update):
    origins = BLOBS_160


if __name__ == '__main__':
    unittest.main()
