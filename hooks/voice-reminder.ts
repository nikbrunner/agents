// Reminds the agent of the nbr-voice rules on every turn, as a checklist to run before a reply
// goes out.
//
//   voice-reminder.ts
//
// Prints the checklist and exits 0.
import { run } from "./lib/cli.ts";

export const REMINDER = [
  "nbr-voice, before you send:",
  "- Big rocks first: the answer in the first line or two, then stop and let Nik ask.",
  "- Cut test: after the first paragraph Nik has the answer; each later paragraph matters less, and one he would not miss comes out.",
  "- Leave out what he did not ask for: options, caveats, the steps of the work.",
  "- Say each thing once.",
  "- Each topic opens with what it is about; each name he may not know gets a few words on what it is.",
  "- A reply shape a skill prescribes is delivered in full, big rock first.",
  "- Plain words. Every draft in Nik's name goes through the nbr-voice rewrite pass.",
].join("\n");

if (import.meta.main) {
  run(() => {
    console.log(REMINDER);
    return 0;
  });
}
