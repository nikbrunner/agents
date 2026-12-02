import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { voiceContext } from "../../../../hooks/voice-context.ts";
import { REMINDER } from "../../../../hooks/voice-reminder.ts";

const SECTION = "nbr-voice";

// The voice context goes into a prompt section, which Pi patches in place. A handler that returns
// systemPrompt forces the whole prompt and Pi drops the sections from it, so once an earlier handler
// has forced it, the context is appended to the forced text instead.
export default function voiceContextExtension(pi: ExtensionAPI): void {
	pi.on("before_agent_start", (event) => {
		const message =
			event.messageType === "user" ? { customType: "voice-reminder", content: REMINDER, display: false } : undefined;
		let context: string | null = null;
		try {
			context = voiceContext();
		} catch {
			// no context, as without the skill
		}
		if (context === null) return { message };
		const options = event.systemPromptOptions;
		if (options.forceSystemPrompt === undefined) {
			options.sections[SECTION] = context;
			return { message };
		}
		return { message, systemPrompt: `${event.systemPrompt}\n\n<${SECTION}>\n${context}\n</${SECTION}>` };
	});
}
