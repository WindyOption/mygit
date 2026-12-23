#!/bin/bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
umask 077

output="mygit-backup-$(date +%Y%m%d-%H%M%S)-$$.zip"
temp=$(mktemp -d ./.backup.XXXXXXXX)
trap 'rm -f "$temp/archive.zip"; rmdir "$temp"' EXIT

echo "Backing up $PWD ..."
# Let find prune directories. NUL separators also handle newlines in filenames.
find -E . -mindepth 1 \
    \( -type d -path './noodles/data/image' -prune \) -o \
    \( -type d \( -name '.*' -o -iname node_modules -o -iname dist \
        -o -iname dist-lan -o -iname target -o -iname __pycache__ \) -prune \) -o \
    \( -type d -o -type f \) \
    ! -iname .DS_Store ! -iname Thumbs.db ! -iname desktop.ini \
    ! -iregex '\./mygit-backup-[0-9]{8}-[0-9]{6}-[0-9]+\.zip(\.part)?' -print0 |
    COPYFILE_DISABLE=1 tar -cf "$temp/archive.zip" --format zip --no-recursion --null -T -

mv -n "$temp/archive.zip" "$output"
if [[ -e "$temp/archive.zip" ]]; then
    echo "Backup already exists: $output" >&2
    exit 1
fi
echo "Backup saved to $PWD/$output"
