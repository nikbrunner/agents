import { expect, test } from "vite-plus/test";
import {
	AUTO_NAME_ENTRY_TYPE,
	buildNameMessage,
	collectPrompts,
	findAutoNameModel,
	hasOwnName,
	PROMPT_ENTRY_TYPE,
	sanitizeSessionName,
	stage,
	typedPrompt,
} from "../lib/auto-name-session.ts";

test("selects the Codex model for automatic session names", () => {
	const calls: string[] = [];
	const model = { id: "gpt-5.6-luna" };

	const result = findAutoNameModel((provider, id) => {
		calls.push(`${provider}/${id}`);
		return model;
	}, { provider: "openai-codex", id: "gpt-5.6-luna" });

	if (result !== model) throw new Error("Expected the selected model to be returned");
	if (JSON.stringify(calls) !== JSON.stringify(["openai-codex/gpt-5.6-luna"])) {
		throw new Error(`Unexpected model lookup: ${JSON.stringify(calls)}`);
	}
});

test.each([
	[0, false, null],
	[1, false, "provisional"],
	[2, false, null],
	[3, false, "settle"],
	[4, false, null],
	[12, false, null],
	[1, true, null],
	[3, true, null],
] as const)("stage(%i, %s) is %s", (promptCount, ownName, expected) => {
	expect(stage(promptCount, ownName)).toBe(expected);
});

const marker = (name: string) => ({ type: "custom", customType: AUTO_NAME_ENTRY_TYPE, data: { name } });
const promptEntry = (text: unknown) => ({ type: "custom", customType: PROMPT_ENTRY_TYPE, data: { text } });

test("collects the recorded prompts in order and ignores everything else", () => {
	const entries = [
		promptEntry("first"),
		{ type: "message", message: { role: "user", content: "an expanded skill body" } },
		{ type: "custom", customType: "other", data: { text: "not ours" } },
		promptEntry(42),
		promptEntry("second"),
	];

	expect(collectPrompts(entries)).toEqual(["first", "second"]);
});

test.each([
	["fix the login bug", "interactive", "fix the login bug"],
	["  fix\r\nthe bug  ", "rpc", "fix\nthe bug"],
	["", "interactive", undefined],
	["   ", "interactive", undefined],
	["/name something", "interactive", undefined],
	["  /skill:plan write it", "interactive", undefined],
	["fix the login bug", "extension", undefined],
])("typedPrompt(%j, %s) is %j", (text, source, expected) => {
	expect(typedPrompt(text, source)).toBe(expected);
});

test("a name without an extension marker is the person's own", () => {
	expect(hasOwnName([], "Hand picked")).toBe(true);
	expect(hasOwnName([marker("Auto name")], "Hand picked")).toBe(true);
});

test("a name the extension set is not the person's own", () => {
	expect(hasOwnName([marker("First"), marker("Second")], "Second")).toBe(false);
});

test("no name is not an own name", () => {
	expect(hasOwnName([], undefined)).toBe(false);
	expect(hasOwnName([], "  ")).toBe(false);
});

test("builds the user message with the current name and truncated prompts", () => {
	expect(buildNameMessage(undefined, ["a".repeat(400), "second"])).toBe(
		`Current name: (none)\n\nDeveloper prompts, oldest first:\n- ${"a".repeat(300)}\n- second`,
	);
	expect(buildNameMessage("Billing setup", ["one"])).toBe(
		"Current name: Billing setup\n\nDeveloper prompts, oldest first:\n- one",
	);
});

test.each([
	["Session naming", "Session naming"],
	['  "Session naming"  ', "Session naming"],
	["“Session naming”", "Session naming"],
	["'Session naming'", "Session naming"],
	["Session naming...", "Session naming"],
	["Session naming。", "Session naming"],
	["\n\nSession naming\nsecond line", "Session naming"],
	[`${"a".repeat(59)} b`, "a".repeat(59)],
	["", ""],
])("sanitizes %j to %j", (raw, expected) => {
	expect(sanitizeSessionName(raw)).toBe(expected);
});
