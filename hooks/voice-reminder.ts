// Reminds the agent of the nbr-voice rules on every turn.
//
//   voice-reminder.ts
//
// Prints one paragraph and exits 0.
import { run } from "./lib/cli.ts";

export const REMINDER =
  "nbr-voice: big rocks first, the main point in a line or two, then stop and let Nik ask. A reply shape a skill prescribes is delivered in full, big rock first. Plain words. Every draft in Nik's name goes through the nbr-voice rewrite pass.";

if (import.meta.main) {
  run(() => {
    console.log(REMINDER);
    return 0;
  });
}
