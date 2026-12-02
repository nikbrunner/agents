import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { REMINDER } from "../../../../hooks/skills-reminder.ts";

export default function (pi: ExtensionAPI) {
  pi.on("before_agent_start", async (event, _ctx) => {
    const now = new Date();
    const datetime = now.toLocaleString("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
      weekday: "long",
    });

    return {
      systemPrompt:
        (event.systemPrompt ?? "") + `\n\nCurrent date/time: ${datetime}\n\n${REMINDER}`,
    };
  });
}
