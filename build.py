"""Build the Claude Desktop extension with only the two reviewed runtime files."""
from pathlib import Path
from hashlib import sha256
import json
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parent
src = root / 'extension'
target = root / 'Stob-AI.mcpb'
files = ['manifest.json','server/index.js']
manifest = json.loads((src / files[0]).read_text(encoding='utf-8'))
assert manifest['server']['entry_point'] == files[1]
assert manifest['user_config']['invitation']['sensitive'] is True
assert manifest['server']['mcp_config']['env'] == {'STOB_INVITATION':'${user_config.invitation}'}
assert [x['name'] for x in manifest['tools']] == ['status','onboard','quote','approve_domains','checkout','connect_crm','crm_status','subscription','cancel_subscription']
assert manifest['version'] == json.loads((root/'package.json').read_text())['version']
installer = (root/'bin/stob-cli.cjs').read_text()
package = json.loads((root/'package.json').read_text())
assert package['name'] == 'stob-cli' and package['bin'] == {'stob-cli':'bin/stob-cli.cjs'}
assert sha256((root/'package.json').read_bytes()).hexdigest() in installer
for filename in files:
    digest = sha256((src/filename).read_bytes()).hexdigest()
    assert f"'extension/{filename}': '{digest}'" in installer, 'Installer hash mismatch'
with ZipFile(target, 'w') as bundle:
    for filename in files:
        path = src / filename
        assert path.is_file() and not path.is_symlink()
        entry = ZipInfo(filename, (2026, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(target) as bundle:
    assert bundle.testzip() is None and bundle.namelist() == files
    assert all(bundle.read(f) == (src / f).read_bytes() for f in files)
line = sha256(target.read_bytes()).hexdigest() + '  ' + target.name + '\n'
(root / 'SHA256SUMS').write_text(line, encoding='ascii')
print(line, end='')
