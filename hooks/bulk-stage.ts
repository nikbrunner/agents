// Denies bulk staging: git add -A, ., *, :/ or -u, and git commit -a or with ., * or :/ as its path.
//
//   bulk-stage.ts [--field tool_input.command] < command
import { type Decision, report, run } from "./lib/cli.ts";
import { gitCall, short } from "./lib/git.ts";
import { commands } from "./lib/shell.ts";

const HUNKS = "~/.agents/skills/nbr-git-commit/scripts/hunks.py";
const BULK = /^(?:\.{1,2}\/?|\.{0,2}\/?\*|:\/?|:\([^\n]*)$/;
const REASON =
  "Stage by name (git add path/a path/b), or by hunk with nbr-git-commit's hunks.py (" +
  HUNKS +
  "). Never git add -A, ., *, :/ or -u, and never git commit -a or with ., * or :/ as its path.";

function stagesInBulk(words: string[]): boolean {
  const call = gitCall(words);
  if (call?.sub === "add") {
    return call.args.some(
      (a) => BULK.test(a) || a === "--all" || a === "--update" || short(a, "A") || short(a, "u"),
    );
  }
  if (call?.sub === "commit") {
    const positional: string[] = [];
    let skip = false;
    for (const arg of call.args) {
      if (skip) skip = false;
      else if (/^-[a-zA-Z]+$/.test(arg) && "mFCc".includes(arg.at(-1)!)) skip = true;
      else if (!arg.startsWith("-")) positional.push(arg);
    }
    return (
      call.args.includes("--all") ||
      call.args.some((a) => short(a, "a")) ||
      positional.some((p) => BULK.test(p))
    );
  }
  return false;
}

export function check(command: string): Decision | null {
  return commands(command).some(stagesInBulk) ? { decision: "deny", reason: REASON } : null;
}

if (import.meta.main) run((_, input) => report(check(input())));
