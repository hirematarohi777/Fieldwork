"""Optional Aseprite pipeline for exporting an original project sprite."""
import argparse
import shutil
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sprite', type=Path, help='An editable .ase or .aseprite file')
    parser.add_argument('output_dir', type=Path)
    parser.add_argument('--aseprite', default='aseprite', help='Aseprite executable')
    args = parser.parse_args()
    executable = shutil.which(args.aseprite)
    if not executable:
        parser.error('Aseprite executable not found. Install it and pass --aseprite if needed.')
    if not args.sprite.is_file() or args.sprite.suffix.lower() not in {'.ase', '.aseprite'}:
        parser.error('Pass an existing .ase or .aseprite file.')
    args.output_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        executable, '-b', str(args.sprite.resolve()), '--list-tags', '--sheet-type', 'horizontal',
        '--sheet', str((args.output_dir / 'sprite.png').resolve()),
        '--data', str((args.output_dir / 'sprite.json').resolve()),
    ], check=True)


if __name__ == '__main__':
    main()
