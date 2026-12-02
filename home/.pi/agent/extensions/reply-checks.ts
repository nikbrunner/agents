import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { askClaude, judge, sendBack, writeLog } from "../../../../hooks/big-rocks.ts";
import { lint, loadRules, reason } from "../../../../hooks/lib/voice.ts";
import { bareKeys, loadProjects, reason as ticketReason } from "../../../../hooks/ticket-titles.ts";
import { checks } from "../../../../hooks/voice.ts";

type Message = { role?: string; content?: unknown };

const textOf = (message: Message | undefined): string =>
	Array.isArray(message?.content)
		? message.content
				.filter((block) => block?.type === "text")
				.map((block) => block.text ?? "")
				.join("\n")
		: "";

export function replyText(messages: readonly Message[]): string {
	return textOf(messages.findLast((m) => m.role === "assistant"));
}

// Every assistant text since the last user message: the reply as Nik reads it, with the text before
// each tool call included.
export function turnText(messages: readonly Message[]): string {
	const start = messages.findLastIndex((m) => m.role === "user") + 1;
	return messages
		.slice(start)
		.filter((m) => m.role === "assistant")
		.map(textOf)
		.filter((text) => text.trim())
		.join("\n\n");
}

const safely = async (check: () => string | null | Promise<string | null>): Promise<string | null> => {
	try {
		return await check();
	} catch {
		return null;
	}
};

// Checks the run's final reply for voice, bare ticket keys and, on a run Nik's prompt started,
// whether the run's whole text keeps to its big rocks. A finding sends the reply back once per
// run, as Claude's Stop hooks do with stop_hook_active.
export function replyChecks(
	projects: () => string[] = loadProjects,
	ask: (question: string) => Promise<string> = askClaude,
	log: typeof writeLog = () => {},
) {
	return (pi: ExtensionAPI): void => {
		let sentBack = false;
		let prompt: string | null = null;
		pi.on("before_agent_start", (event: { messageType?: string; prompt?: string }) => {
			sentBack = false;
			prompt = event.messageType === "user" ? (event.prompt ?? "") : null;
		});
		pi.on("agent_before_settle", async (event, ctx) => {
			if (sentBack || event.outcome !== "completed") return;
			const reply = replyText(event.context.contextMessages as Message[]);
			if (!reply.trim()) return;
			const reasons = [
				await safely(async () => reason(lint(reply, checks, await loadRules(), ["reply"]), ["reply"])),
				await safely(() => {
					const keys = bareKeys(reply, projects());
					return keys.length ? ticketReason(keys) : null;
				}),
				prompt === null
					? null
					: await safely(async () => {
							const turn = turnText(event.context.contextMessages as Message[]);
							const finding = await judge(prompt ?? "", turn, ask, (judged) =>
								log({ ...judged, model: ctx?.model?.id ?? null }),
							);
							return finding ? sendBack(finding.use) : null;
						}),
			].filter((why) => why !== null);
			if (!reasons.length) return;
			sentBack = true;
			return {
				entries: [
					...event.entries,
					{ type: "custom_message", customType: "reply-checks", content: reasons.join("\n\n"), display: true },
				],
				continue: true,
			};
		});
	};
}

export default replyChecks(loadProjects, askClaude, writeLog);
