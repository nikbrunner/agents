// Reminds the agent of the nbr-voice rules on every turn, as a checklist to run before a reply
// goes out.
//
//   voice-reminder.ts
//
// Prints the checklist and exits 0.
import { run } from "./lib/cli.ts";

export const REMINDER = [
  "nbr-voice, before you send:",
  "- Clear and warm: the main point in the first line or two, friendly, then let Nik ask.",
  "- Quantity: what he needs, no more and no less. A risk he might not see goes in; options, caveats and the steps of the work wait until he asks.",
  "- Quality: say what you checked, and call a guess a guess.",
  "- Manner: plain words, each thing said once, each topic opened with what it is about, each name he may not know with a few words on what it is.",
  "- A greeting, a reaction or dry humor is never padding.",
  "- A reply shape a skill prescribes is delivered in full, main point first.",
  "- Every draft in Nik's name goes through the nbr-voice rewrite pass.",
].join("\n");

if (import.meta.main) {
  run(() => {
    console.log(REMINDER);
    return 0;
  });
}
