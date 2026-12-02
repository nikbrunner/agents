// Reminds the agent on every turn to check its skills before it acts.
//
//   skills-reminder.ts
//
// Prints one sentence and exits 0. Each harness keeps its own list of skills in context, and the
// sentence points at it.
import { run } from "./lib/cli.ts";

export const REMINDER =
  "Before you act, check your available skills and load the one that fits this step.";

if (import.meta.main) {
  run(() => {
    console.log(REMINDER);
    return 0;
  });
}
