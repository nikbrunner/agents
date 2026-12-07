# Docs check

Finds documentation the diff under review made stale. Diff-driven and conservative: a finding needs
a changed symbol, path, command, or behavior that a doc still describes the old way.

1. Read the diff: `git diff --cached` for one commit, `git diff HEAD` plus the untracked files from
   `git ls-files --others --exclude-standard` when `nbr-git-commit-buckets` reviews the whole tree.
2. Name what changed: structure (files, modules, paths), behavior, configuration (keys, flags, env,
   scripts), conventions.
3. Collect candidate docs: every doc on the resolved docs list, minus the skip list.
4. Search them for each changed name and read the hits.
5. Report each finding with `path:line`, the class, and the edit that fixes it.

| Class  | Meaning                                                         |
| ------ | --------------------------------------------------------------- |
| STALE  | A doc states something the diff made false                      |
| DRIFT  | Two docs, or a doc and a config, now disagree                   |
| GAP    | The diff adds a surface (command, key, convention) no doc names |
| SCHEMA | A documented format or example no longer matches the code       |

ADRs in `docs/adr/` are docs too. A diff that undoes an ADR's chosen option is STALE; its fix is
reverting that part of the diff, or a superseding ADR through `nbr-adr`. A diff can also make a new
choice and drop a visible alternative, such as a swapped dependency or a replaced approach. When
that choice passes the bar of `nbr-adr` and has no ADR, it is a GAP whose fix is that ADR.

No findings is a result: the gate says "docs in sync".

Skip `plans/`, `tmp/`, `handoffs/`, `ROADMAP.md`, `CHANGELOG.md`, `node_modules/`, `dist/`, and
generated files.
