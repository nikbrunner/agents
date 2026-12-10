interface SessionEntryLike {
	type: string;
	message?: { role?: string };
	customType?: string;
	data?: unknown;
}

export type NamingStage = "provisional" | "settle";

export const AUTO_NAME_ENTRY_TYPE = "auto-name-session";
export const PROMPT_ENTRY_TYPE = "auto-name-session-prompt";

export const PROVISIONAL_SYSTEM_PROMPT =
	"You name a coding session from its first developer prompt. The developer finds the session again weeks later in a fuzzy picker, so name the area of work, not the current step: broad, plain and durable. If the prompt gives no clear task, name its most likely subject. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

export const SETTLE_SYSTEM_PROMPT =
	"You give a coding session its lasting name from its first developer prompts. The developer finds the session again weeks later in a fuzzy picker, so name the area of work the prompts share, not the latest step: broad, plain and durable. Keep the current name word for word if it already fits. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

export const MAX_RECORDED_PROMPTS = 4;
const MAX_LISTED_PROMPT_CHARS = 300;
const MAX_TITLE_CHARS = 60;
const QUOTE_PAIRS: ReadonlyArray<readonly [string, string]> = [
	['"', '"'],
	["'", "'"],
	["“", "”"],
	["‘", "’"],
];

export function findAutoNameModel<T>(
	find: (provider: string, id: string) => T | undefined,
	model: { provider: string; id: string },
): T | undefined {
	return find(model.provider, model.id);
}

export function stage(promptCount: number, hasOwnName: boolean): NamingStage | null {
	if (hasOwnName) return null;
	if (promptCount === 1) return "provisional";
	if (promptCount === 3) return "settle";
	return null;
}

export function typedPrompt(text: string, source: string): string | undefined {
	if (source === "extension") return undefined;
	const prompt = text.replace(/\r\n/g, "\n").trim();
	return prompt && !prompt.startsWith("/") ? prompt.slice(0, MAX_LISTED_PROMPT_CHARS) : undefined;
}

export function collectPrompts(entries: ReadonlyArray<SessionEntryLike>): string[] {
	return entries
		.filter(isPromptEntry)
		.map((entry) => (entry.data as { text?: unknown } | undefined)?.text)
		.filter((text): text is string => typeof text === "string");
}

export function isLegacySession(entries: ReadonlyArray<SessionEntryLike>): boolean {
	return !tracksPrompts(entries) && entries.some((entry) => entry.type === "message" && entry.message?.role === "user");
}

export function tracksPrompts(entries: ReadonlyArray<SessionEntryLike>): boolean {
	return entries.some(isPromptEntry);
}

function isPromptEntry(entry: SessionEntryLike): boolean {
	return entry.type === "custom" && entry.customType === PROMPT_ENTRY_TYPE;
}

export function hasOwnName(entries: ReadonlyArray<SessionEntryLike>, currentName: string | undefined): boolean {
	const name = currentName?.trim();
	if (!name) return false;

	const lastMarker = entries.findLast((entry) => entry.type === "custom" && entry.customType === AUTO_NAME_ENTRY_TYPE);
	const markedName = (lastMarker?.data as { name?: unknown } | undefined)?.name;
	return markedName !== name;
}

export function buildNameMessage(currentName: string | undefined, prompts: ReadonlyArray<string>): string {
	const listed = prompts.map((prompt) => `- ${prompt.slice(0, MAX_LISTED_PROMPT_CHARS)}`).join("\n");
	return `Current name: ${currentName?.trim() || "(none)"}\n\nDeveloper prompts, oldest first:\n${listed}`;
}

export function sanitizeSessionName(value: string): string {
	const firstLine = value
		.split(/\r?\n/)
		.map((line) => line.trim())
		.find(Boolean);

	if (!firstLine) return "";

	return stripQuotePair(firstLine)
		.replace(/[.。]+$/, "")
		.slice(0, MAX_TITLE_CHARS)
		.trim();
}

function stripQuotePair(value: string): string {
	const pair = QUOTE_PAIRS.find(([open, close]) => value.length >= 2 && value.startsWith(open) && value.endsWith(close));
	return pair ? value.slice(1, -1) : value;
}
