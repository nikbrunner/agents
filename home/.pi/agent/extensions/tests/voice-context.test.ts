import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { REMINDER } from "../../../../../hooks/voice-reminder.ts";
import voiceContext from "../voice-context.ts";

type Handler = (event: object, ctx: object) => unknown;
type Result = { message?: { content: string }; systemPrompt?: string };

const handlers: Record<string, Handler> = {};
voiceContext({ on: (name: string, h: Handler) => (handlers[name] = h) } as unknown as ExtensionAPI);

const home = mkdtempSync(join(tmpdir(), "pi-voice-context-"));
const skill = join(home, ".agents/skills/nbr-voice");
mkdirSync(join(skill, "references"), { recursive: true });
writeFileSync(join(skill, "SKILL.md"), "---\nname: nbr-voice\n---\nVoice body.\n");
writeFileSync(join(skill, "references/conversation.md"), "Conversation guide.\n");

const start = (messageType: string, forceSystemPrompt?: string, HOME = home) => {
	const options = { sections: {} as Record<string, string>, forceSystemPrompt };
	const event = { type: "before_agent_start", messageType, systemPrompt: forceSystemPrompt ?? "Base", systemPromptOptions: options };
	const real = process.env.HOME;
	process.env.HOME = HOME;
	try {
		return { options, result: handlers.before_agent_start(event, {}) as Result };
	} finally {
		process.env.HOME = real;
	}
};

test("a user run gets the reminder as a message and the voice context as a prompt section", () => {
	const { options, result } = start("user");
	assert.equal(result.message?.content, REMINDER);
	assert.equal(result.systemPrompt, undefined);
	assert.match(options.sections["nbr-voice"], /^The nbr-voice skill is in force[^\n]*\n\nVoice body\.\n\nConversation guide\.$/);
});

test("a run started by a custom message gets the section and no reminder", () => {
	const { options, result } = start("custom");
	assert.equal(result.message, undefined);
	assert.ok(options.sections["nbr-voice"]);
});

test("a prompt an earlier handler forced gets the context appended", () => {
	const { options, result } = start("user", "Forced");
	assert.deepEqual(options.sections, {});
	assert.match(result.systemPrompt ?? "", /^Forced\n\n<nbr-voice>\nThe nbr-voice skill[\s\S]*Conversation guide\.\n<\/nbr-voice>$/);
});

test("without the skill there is the reminder alone", () => {
	const { options, result } = start("user", undefined, join(home, "missing"));
	assert.equal(result.message?.content, REMINDER);
	assert.deepEqual(options.sections, {});
});
