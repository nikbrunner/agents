import { complete } from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	AUTO_NAME_ENTRY_TYPE,
	buildNameMessage,
	collectPrompts,
	findAutoNameModel,
	hasOwnName,
	isLegacySession,
	MAX_RECORDED_PROMPTS,
	type NamingStage,
	PROMPT_ENTRY_TYPE,
	PROVISIONAL_SYSTEM_PROMPT,
	sanitizeSessionName,
	SETTLE_SYSTEM_PROMPT,
	stage,
	tracksPrompts,
	typedPrompt,
} from "./lib/auto-name-session";

const AUTO_NAME_MODEL = {
	provider: "openrouter",
	id: "deepseek/deepseek-v4.1-flash-1017",
} as const;

const SYSTEM_PROMPTS: Record<NamingStage, string> = {
	provisional: PROVISIONAL_SYSTEM_PROMPT,
	settle: SETTLE_SYSTEM_PROMPT,
};

export default function autoNameSessionExtension(pi: ExtensionAPI): void {
	let sessionToken = 0;
	let queue = Promise.resolve();

	pi.on("session_start", () => {
		sessionToken += 1;
		queue = Promise.resolve();
	});

	pi.on("session_shutdown", () => {
		sessionToken += 1;
	});

	pi.on("before_agent_start", async (event) => {
		const name = pi.getSessionName();
		if (!name) return;
		return {
			systemPrompt: `${event.systemPrompt}\n\nCurrent session name: ${name}`,
		};
	});

	pi.on("input", (event, ctx) => {
		const branch = ctx.sessionManager.getBranch();
		if (isLegacySession(branch)) return { action: "continue" };

		const prompt = typedPrompt(event.text, event.source);
		if (!prompt) {
			if (!tracksPrompts(branch)) pi.appendEntry(PROMPT_ENTRY_TYPE);
			return { action: "continue" };
		}

		const recorded = collectPrompts(branch);
		if (recorded.length >= MAX_RECORDED_PROMPTS) return { action: "continue" };

		const prompts = [...recorded, prompt];
		pi.appendEntry(PROMPT_ENTRY_TYPE, { text: prompt });

		const namingStage = stage(prompts.length, hasOwnName(ctx.sessionManager.getEntries(), pi.getSessionName()));
		if (namingStage) queueNaming(namingStage, prompts, ctx);
		return { action: "continue" };
	});

	function queueNaming(namingStage: NamingStage, prompts: ReadonlyArray<string>, ctx: ExtensionContext): void {
		const token = sessionToken;
		queue = queue.then(() => runNaming(token, namingStage, prompts, ctx));
	}

	async function runNaming(
		token: number,
		namingStage: NamingStage,
		prompts: ReadonlyArray<string>,
		ctx: ExtensionContext,
	): Promise<void> {
		try {
			if (token !== sessionToken) return;
			const currentName = pi.getSessionName();
			if (hasOwnName(ctx.sessionManager.getEntries(), currentName)) return;

			const hasUI = ctx.hasUI;
			if (hasUI) ctx.ui.notify("Auto-naming session…", "info");

			const name = await generateSessionName(namingStage, currentName, prompts, ctx);
			if (!name || name === currentName || token !== sessionToken || pi.getSessionName() !== currentName) return;

			pi.setSessionName(name);
			pi.appendEntry(AUTO_NAME_ENTRY_TYPE, { name });
			if (hasUI) ctx.ui.notify(`Session named: ${name}`, "info");
		} catch (error: unknown) {
			console.error("[auto-name-session] Failed to generate session name:", error);
		}
	}
}

async function generateSessionName(
	namingStage: NamingStage,
	currentName: string | undefined,
	prompts: ReadonlyArray<string>,
	ctx: ExtensionContext,
): Promise<string | undefined> {
	const model = findAutoNameModel((provider, id) => ctx.modelRegistry.find(provider, id), AUTO_NAME_MODEL);
	if (!model) {
		console.warn("[auto-name-session] Model not found");
		return undefined;
	}

	const auth = await ctx.modelRegistry.getApiKeyAndHeaders(model);
	if (!auth.ok || !auth.apiKey) {
		console.warn("[auto-name-session] No API key for", `${model.provider}/${model.id}`);
		return undefined;
	}

	const response = await complete(
		model,
		{
			systemPrompt: SYSTEM_PROMPTS[namingStage],
			messages: [
				{
					role: "user",
					content: [{ type: "text", text: buildNameMessage(currentName, prompts) }],
					timestamp: Date.now(),
				},
			],
		},
		{
			apiKey: auth.apiKey,
			headers: auth.headers,
			maxTokens: 256,
		},
	);

	const text = response.content
		.filter((part): part is { type: "text"; text: string } => part.type === "text")
		.map((part) => part.text)
		.join("\n")
		.trim();

	return sanitizeSessionName(text);
}
