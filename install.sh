#!/usr/bin/env bash
# Link the agent config from symlinks.yml into ~, restore the third-party skills from
# skills-lock.json, link them into ~/.agents/skills, and point the Claude Code skill directories at
# it. Own skills live in home/.agents/skills itself, so a new one needs no install. Arguments go to
# the linker (--dry-run, --verbose, ...).
set -e

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
target="$HOME/.agents/skills"

"$repo/scripts/symlinks.sh" "$@"
echo

for arg in "$@"; do
    if [ "$arg" = "--dry-run" ]; then
        echo "Dry run: skipping the skill links."
        exit 0
    fi
done

(cd "$repo" && npx -y skills experimental_install -y >/dev/null)

mkdir -p "$target"

for link in "$target"/*; do
    if [ -L "$link" ] && [ ! -e "$link" ] && [[ "$(readlink "$link")" == "$repo"/* ]]; then
        rm "$link"
        echo "removed stale $link"
    fi
done

for skill in "$repo"/.agents/skills/*/; do
    [ -d "$skill" ] || continue
    skill="${skill%/}"
    dest="$target/$(basename "$skill")"

    if [ -e "$dest" ] && [ ! -L "$dest" ]; then
        echo "skipped $dest: a real file or directory is in the way" >&2
        continue
    fi

    ln -sfn "$skill" "$dest"
    echo "linked $dest"
done

for home in "$HOME/.claude" "$HOME/.claude-work"; do
    [ -d "$home" ] || continue
    dest="$home/skills"

    if [ -e "$dest" ] && [ ! -L "$dest" ]; then
        echo "skipped $dest: a real file or directory is in the way" >&2
        continue
    fi

    ln -sfn "$target" "$dest"
    echo "linked $dest"
done
