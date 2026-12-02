// Asks before a commit or push that skips the git hooks: --no-verify, or -n on a commit. check()
// returns the ask for glue that can ask; run alone, the CLI blocks.
//
//   no-verify.ts [--field tool_input.command] < command
import { type Decision, report, run } from "./lib/cli.ts";
import { gitCall, short } from "./lib/git.ts";
import { commands } from "./lib/shell.ts";

const REASON = "--no-verify skips the git hooks. Confirm?";

function skipsHooks(words: string[]): boolean {
  const call = gitCall(words);
  if (call?.sub !== "commit" && call?.sub !== "push") return false;
  return (
    call.args.includes("--no-verify") ||
    (call.sub === "commit" && call.args.some((a) => short(a, "n")))
  );
}

export function check(command: string): Decision | null {
  return commands(command).some(skipsHooks) ? { decision: "ask", reason: REASON } : null;
}

if (import.meta.main) run((_, input) => report(check(input())));
