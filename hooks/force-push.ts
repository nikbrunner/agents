// Asks before a force push: --force, --force-with-lease, -f, or a +refspec. check() returns the
// ask for glue that can ask; run alone, the CLI blocks.
//
//   force-push.ts [--field tool_input.command] < command
import { type Decision, report, run } from "./lib/cli.ts";
import { gitCall, short } from "./lib/git.ts";
import { commands } from "./lib/shell.ts";

const REASON = "Force push. Confirm?";

function forcePushes(words: string[]): boolean {
  const call = gitCall(words);
  return (
    call?.sub === "push" &&
    call.args.some((a) => a.startsWith("--force") || a.startsWith("+") || short(a, "f"))
  );
}

export function check(command: string): Decision | null {
  return commands(command).some(forcePushes) ? { decision: "ask", reason: REASON } : null;
}

if (import.meta.main) run((_, input) => report(check(input())));
