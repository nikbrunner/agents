// Denies git worktree add, since lager creates worktrees.
//
//   worktree-add.ts [--field tool_input.command] < command
import { type Decision, report, run } from "./lib/cli.ts";
import { gitCall } from "./lib/git.ts";
import { commands } from "./lib/shell.ts";

const REASON =
  "lager creates worktrees: run `lager worktree add <repo> <name>`, never git worktree add.";

function addsWorktree(words: string[]): boolean {
  const call = gitCall(words);
  return call?.sub === "worktree" && call.args[0] === "add";
}

export function check(command: string): Decision | null {
  return commands(command).some(addsWorktree) ? { decision: "deny", reason: REASON } : null;
}

if (import.meta.main) run((_, input) => report(check(input())));
