"""Pack just the production entry, game and media sprite, even if dist contains old releases."""
from io import BytesIO
from pathlib import Path
from sys import argv
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root, output = map(Path, argv[1:])
files = {name: (root / name).read_bytes() for name in ('index.html', 'game.js', 'toy-compat.mp3')}
if len(files['index.html']) > 1024 * 1024:
    raise ValueError('Toy index.html exceeds 1 MB before compression')
if b'src="./game.js"' not in files['index.html'] or not files['game.js']:
    raise ValueError('Missing relative Toy game script')
if b'./toy-compat.mp3' not in files['game.js'] or not files['toy-compat.mp3']:
    raise ValueError('Missing native audio sprite')
buffer = BytesIO()
with ZipFile(buffer, 'w') as archive:
    for name, data in files.items():
        # Fix the timestamp and permissions for repeatable builds.
        info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)

with ZipFile(buffer) as archive:
    if archive.namelist() != list(files) or any(archive.read(n) != data for n, data in files.items()):
        raise ValueError('Invalid Toy archive')
size = output.write_bytes(buffer.getvalue())
print(output, size, 'bytes')
