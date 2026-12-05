---
name: md
description: Open a Markdown file, or mdd's file picker, in a Rex pane beside this session.
argument-hint: "[path]"
disable-model-invocation: true
---

# md

Open `mdd` (mddog) in a focused Rex pane to the right of yours. Run one command and reply with one
line naming the pane.

With a path, resolve it against the working directory to an absolute path and open that file:

```sh
rex split -b "$REX_BLOCK" --label "<file name>" -- mdd <absolute path>
```

Without a path, open the picker in the working directory:

```sh
rex split -b "$REX_BLOCK" --label "mdd" -c "$PWD" -- mdd
```

Outside Rex (`$REX_BLOCK` unset), say so and give the absolute path instead.
