// Turns a check's decision into the answer of a PreToolUse hook, which Claude Code reads on exit 0.
import type { Decision } from "../../../hooks/lib/cli.ts";

export function ask(decision: Decision | null): number {
  if (decision) {
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: decision.decision,
          permissionDecisionReason: decision.reason,
        },
      }),
    );
  }
  return 0;
}
