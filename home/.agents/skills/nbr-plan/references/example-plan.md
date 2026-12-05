# Worktrees from existing branches

- [Scope](#scope)
- [Out of scope](#out-of-scope)
- [1. Add a worktree from any branch on the command line · lager](#1-add-a-worktree-from-any-branch-on-the-command-line--lager)
- [2. Fetch on request · lager](#2-fetch-on-request--lager)
- [3. Pick a branch in the worktrees popup · lager](#3-pick-a-branch-in-the-worktrees-popup--lager)
- [4. List branches on the command line · lager](#4-list-branches-on-the-command-line--lager)
- [5. Send agents to lager for worktrees · agents](#5-send-agents-to-lager-for-worktrees--agents)
- [6. Teach your tools the new layout · dots](#6-teach-your-tools-the-new-layout--dots)
- [7. Point your work skill at the global rule · work agents](#7-point-your-work-skill-at-the-global-rule--work-agents)
- [8. Drop the folder table from the team skill · shop-web](#8-drop-the-folder-table-from-the-team-skill--shop-web)
- [After the commits](#after-the-commits)

Today lager creates a worktree only on a new branch, or on a local branch whose name you type. After
this plan you can start a worktree from any local or remote branch, in the worktrees popup or on the
command line. Lager also becomes the one place your agents and tools go for worktrees. Every
worktree on your machine ends up in the same folder layout.

```text
~/repos/work/
├── shop-web/                    main checkout
└── shop-web.worktrees/          every worktree of shop-web, created by lager
    ├── dark-checkout-spike/
    └── holiday-banner/
```

The screens are drawn on the Lager canvas, in the row "Worktrees · add from an existing branch":
`<link to the canvas row>`

## Scope

- Start a worktree from a local or a remote branch, on the command line and in the popup
- A remote branch gets a local copy that tracks it, so pull and push work in the new worktree
- The worktree name is optional and comes from the branch, because your topic folders drop the type
  prefix anyway (`feat/session-tabs` gives `session-tabs`)
- Lager refuses a branch that is checked out in another worktree before it creates anything, because
  Git would refuse it halfway through
- Lager fetches only when you ask, so adding a worktree works offline
- Agents, skills and tools create worktrees through lager, so one place decides paths and names
- The four existing worktrees move into the new layout

## Out of scope

- Moving an existing branch. Lager only reports how far it is behind or ahead, because moving it
  could throw away work.
- Helm, because you are retiring it. Its `w` keeps creating worktrees in the old place until then.
- A `lager worktree move` command, because the four moves are a one-off.

## 1. Add a worktree from any branch on the command line · lager

`lager worktree add shop-web --branch origin/feat/session-tabs` creates the worktree `session-tabs`
on a local branch that tracks the remote one. A ticket key at the start of the name moves to the end
of the session label: `shop-web · Sign in page · PROJ-42`.

```mermaid
flowchart TD
  start["worktree add --branch X"] --> local{"Local branch X?"}
  local -- yes --> busy{"Checked out elsewhere?"}
  local -- no --> remote{"Remote branch X?"}
  remote -- no --> none["Refuse: no such branch"]
  remote -- yes --> track["Create a local branch that tracks X"]
  busy -- yes --> refuse["Refuse, and name the worktree that has it"]
  busy -- no --> create["Create the worktree, named after the branch"]
  track --> create
```

### Scope

- `--branch` finds local and remote branches, local first, the way `git worktree add` guesses
- A remote branch gets a tracking local branch
- The name is optional and derived from the branch; a name you give wins
- A branch checked out elsewhere is refused, and the message names the worktree
- For an existing local branch, the output says how far it is behind or ahead of its remote
- A leading ticket key moves to the end of the session label
- Docs, JSON reference and help text for `worktree add`
- Done when: an end-to-end test against a real temporary repo covers each point above

### Implementation details

The branch choice gains a third case next to "new branch" and "existing local branch":

```rust
enum BranchChoice {
    New { name: String, start: Option<String> },
    Existing(String),
    Track { remote_ref: String, local: String }, // new
}
```

- `src/application/worktrees.rs` resolves `refs/heads/<b>` first, then `refs/remotes/<b>`. When the
  local copy of a remote branch exists already, it becomes `Existing` with ahead/behind.
- `src/infrastructure/git.rs` gets three Git calls: a remote ref lookup,
  `git rev-list --left-right --count` for ahead/behind, and
  `git worktree add --track -b <local> <path> <remote_ref>`.
- Exit `2` when the branch gives no usable name, exit `1` when it is checked out elsewhere.
- `worktree add --json` gains `upstream`, `ahead` and `behind`, each nullable, and a new schema
  version.
- Tests in `tests/worktree_e2e.rs`, with a bare repository as the remote.

### Commit

```text
feat: add a worktree from any local or remote branch
```

## 2. Fetch on request · lager

`--fetch` updates the remote branches before lager looks for yours. Each remote is fetched on its
own, so one that is down doesn't block the rest. It shows up as a warning.

### Scope

- `--fetch` on `worktree add`
- Each remote fetched separately; a failed one becomes a warning, and the worktree is still created
  when the branch is found
- Lager remembers when the last fetch happened, for the popup in slice 3
- Done when: a test with one working and one broken remote creates the worktree and names the broken
  remote

### Out of scope

- Pruning settings. Your Git config decides, because lager passes no `--prune`.

### Implementation details

```rust
fn fetch_remotes(repository: &Repository) -> Vec<FetchError>;
fn last_fetch(repository: &Repository) -> Option<SystemTime>; // mtime of FETCH_HEAD
```

- `fetch_remotes` runs `git fetch <remote>` per remote; Git's output goes to stderr.
- Warning line: `lager: warning: fetch origin failed: …`
- In `docs/reference/cli.md`, "Lager never fetches" becomes the fetch rule.

### Commit

```text
feat: fetch remotes on request before adding a worktree
```

## 3. Pick a branch in the worktrees popup · lager

In the worktrees popup, `a` now opens three tabs. You pick a branch, and lager shows the plan with
the derived name, which you can still change.

```text
 New │ Local │ Remote                     [ ] switch · / filter · f fetch
─────┴───────┴──────────────────────────────────────────────────────────
  feat/session-tabs        2 h ago   origin
  fix/price-rounding       1 d ago   origin   checked out in shop-web
  PROJ-57-gift-cards       3 d ago   origin   2 behind
```

### Scope

- The name field becomes the New tab; Local and Remote list branches, newest first
- Each row shows where the branch is checked out, and Enter refuses such a row
- `/` filters, `f` fetches in the background while the list stays usable
- `[` and `]` switch tabs, because Tab already moves the selection in popups. All new keys are
  configurable and listed in the help view.
- The New tab refuses a name whose branch already exists and points you to Local, the same rule as
  the command line
- Done when: the popup tests cover switching tabs, picking a local and a remote branch, a refused
  row, and a failed fetch

### Implementation details

The branch list is a service in `src/application/worktrees.rs`, reused by slice 4:

```rust
struct BranchRow {
    name: String,
    remote: Option<String>,
    committed_at: DateTime,
    checked_out: Option<PathBuf>,
    local: Option<String>, // remote rows: the matching local branch
    ahead: Option<u32>,
    behind: Option<u32>,
}
```

- The list reads `git for-each-ref --sort=-committerdate refs/heads refs/remotes`, without `*/HEAD`.
- The fetch runs on a background thread, the way the popup's other lookups already do.
- The wording follows the popup boards on the canvas; their stickies get marked as decided.

### Commit

```text
feat: pick a local or remote branch in the worktrees popup
```

## 4. List branches on the command line · lager

`lager worktree branches shop-web` prints what the Local tab shows, and `--remote` what the Remote
tab shows. With `--json`, skills ask lager for branch state instead of calling Git themselves.

### Scope

- `worktree branches`, built on slice 3's branch list
- The JSON shape documented in the reference docs
- Done when: tests cover the plain and the JSON output

### Implementation details

The JSON shape, documented in `docs/reference/worktree-json.md`:

```json
{
  "schema_version": 1,
  "last_fetch": "2026-11-25T10:12:00Z",
  "branches": [
    {
      "name": "feat/session-tabs",
      "remote": "origin",
      "commit": "a1b2c3d",
      "committed_at": "2026-11-25T08:40:00Z",
      "checked_out": null,
      "local": null,
      "ahead": null,
      "behind": null
    }
  ],
  "errors": []
}
```

### Commit

```text
feat: list a repository's branches for worktrees
```

## 5. Send agents to lager for worktrees · agents

Your global instructions and skills stop describing worktree folders and tell agents to run
`lager worktree add`.

### Scope

- The worktree section of the global AGENTS.md: the layout, and lager as the way to create one
- nbr-bob and nbr-dispatch call `lager worktree add` and take the session label from lager
- Done when: a search for the old `<repo>-<topic>` layout in the repo comes back empty

### Commit

```text
Create worktrees through lager in every agent instruction
```

## 6. Teach your tools the new layout · dots

Your tools stop keeping their own worktree settings and recognize `<repo>.worktrees/`.

### Scope

- lazygit and lazyjira lose their worktree settings
- Neovim keeps sessions for worktrees in `<repo>.worktrees/`
- zoxide skips `*.worktrees`
- `bic` resolves a worktree under `<repo>.worktrees/` to its repository
- Done when: a moved worktree opens with a Neovim session, and `bic` resolves it

### Commit

```text
Teach lazygit, lazyjira, Neovim, zoxide and bic the lager worktree layout
```

## 7. Point your work skill at the global rule · work agents

Your personal work skill `release-checklist` still describes the old layout.

### Scope

- `release-checklist` points at the global instructions instead of the team skill's folder table
- Done when: the work agents repo mentions no worktree layout of its own

### Commit

```text
Point the worktree naming at the global instructions
```

## 8. Drop the folder table from the team skill · shop-web

The shared skill `team-onboarding` keeps "create a worktree" but drops its folder table. It doesn't
mention lager, because team skills stay neutral.

### Scope

- Remove the folder table and the `../<folder>` path
- Done when: the commit is on a branch for the team PR

### Commit

```text
Leave the worktree layout to each developer
```

## After the commits

Open the team PR on shop-web with slice 8's commit.

Then move the four worktrees. Close each worktree's Rex session, move it with `git worktree move`,
and open it again with `lager session open`. Only clean worktrees move; a dirty one waits for you.

| Now                                               | After                                         |
| ------------------------------------------------- | --------------------------------------------- |
| `work/shop-api-PROJ-57-gift-cards`                | `work/shop-api.worktrees/PROJ-57-gift-cards`  |
| `work/shop-api-wishlist-export`                   | `work/shop-api.worktrees/wishlist-export`     |
| `work/shop-web-dark-checkout-spike`               | `work/shop-web.worktrees/dark-checkout-spike` |
| `work/shop-web.worktrees/shop-web-holiday-banner` | `work/shop-web.worktrees/holiday-banner`      |
