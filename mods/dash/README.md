# dash

A session dashboard in the band above the prompt: repo and branch, changed files, the last commit,
the branch's pull request and issue, model and account, context window and usage limits, cache state
and cost, open tasks, and a one-line summary of what the agent is doing. At 150 columns and wider it
splits into two columns.

On a terminal of 144 columns and wider, the dash sits in a pane beside the transcript (fullscreen
mode) and the band steps aside. `/dash side` opens that pane at any width; closing the pane brings
the band back.

`/dash` hides and shows it.

The git rows follow a commit, staging, a branch switch, a push or a fetch within a second or two,
whoever runs it. A file edited outside the session shows at the next prompt or tool call.

The `pr` row links the branch's open pull request, found with `gh` on a GitHub remote and with `bkt`
on a Bitbucket one. The dash looks it up at session start, on a branch switch and after every turn.
For the `issue` row a Jira key in the branch name comes first, then the first issue the GitHub pull
request closes. Without either, it takes the last GitHub issue URL or Jira key named in a typed
prompt or a reply. A Jira key counts when its project is listed in
`~/.config/agents/ticket-projects`, one key per line, and links to `<base>/browse/<key>`, with the
base URL from `~/.config/agents/ticket-url`. Both rows show `n/a` when nothing is found.

Its **Review** and **Audit** buttons run `/ponytail-review` and `/ponytail-audit` from the ponytail
plugin.

Pressing a changed file opens it in the `Editor` block of the current Rex session: in its nvim when
one runs there, else as `nvim <file>` in its shell. The Edit tab then takes the focus.

The dash shows one title, the session's name, and in Rex it labels its pane with the same name, so
Rex's session switcher lists the pane by it. The name is short, broad and settles early: after the
first prompt the dash asks Haiku for a provisional name, and after the third prompt for the lasting
one, which keeps the current name when it still fits. The dash renames the session with `/rename`.
The second prompt and every prompt after the third leave the name alone.

Only what you type counts as a prompt: slash commands, skill and template expansions, messages from
other sessions, task notifications and prompts that plugins or buttons send do not. The dash keeps
the count and the first three prompts with the conversation, so a resume or a compaction carries
them on and a session past its third prompt keeps its name.

A session named `<topic> · <persona>` (`claude -n` or `/rename`) keeps its persona; only the topic
is named. A name you give yourself without a persona stays as given, and the dash asks nothing for
it. A `/rename` you run while the dash is asking Haiku wins. The name the dash set last is kept with
the conversation as well.

## Settings

| Variable     | Does                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `DASH_BADGE` | Shows a red badge with this text next to the account, such as `WORK` for a second login. Optional |

Set it in the `env` block of Claude Code's `settings.json`, or in the shell function that starts
that login.

The task rows read Claude Code's task list. Newer models have the tools for that list only with
`CLAUDE_CODE_ENABLE_TODO_TOOLS` set to `1` in the same `env` block.

The cache row counts down from one hour, so it matches `"promptCacheTtl": "1h"`. With another cache
setting, the countdown is off.

While the cache-tax plugin's `/keepwarm` window runs and the cache is warm, the row adds
`kept warm until HH:MM`, read from cache-tax's store file under the plugins folder of Claude's
config directory.

## Cost

The one-line summaries and the topic of the session name come from small Haiku calls during the
session, billed to the Claude account the session runs on.
