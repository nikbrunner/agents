import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { replyChecks, replyText } from "../reply-checks.ts";

type Handler = (event: object, ctx: object) => Promise<unknown> | unknown;
type Result = { entries: { customType: string; content: string }[]; continue: boolean } | undefined;

const PASS = async () => '{"ok": true}';
const extension = (projects = () => ["PROJ"], ask: (question: string) => Promise<string> = PASS) => {
	const handlers: Record<string, Handler> = {};
	replyChecks(projects, ask)({ on: (name: string, h: Handler) => (handlers[name] = h) } as unknown as ExtensionAPI);
	return handlers;
};

const prior = { type: "custom", customType: "other" };
const settle = (handlers: Record<string, Handler>, reply: string, extra: object = {}) =>
	handlers.agent_before_settle(
		{
			type: "agent_before_settle",
			entries: [prior],
			continue: false,
			outcome: "completed",
			context: {
				canContinue: false,
				contextMessages: [
					{ role: "user", content: "Question" },
					{
						role: "assistant",
						content: [
							{ type: "thinking", thinking: "We leverage." },
							{ type: "text", text: reply },
						],
					},
				],
			},
			...extra,
		},
		{},
	) as Promise<Result>;

test("the reply is the text blocks of the last assistant message", () => {
	const text = (t: string) => ({ type: "text", text: t });
	assert.equal(
		replyText([
			{ role: "assistant", content: [text("old")] },
			{ role: "assistant", content: [text("a"), { type: "toolCall" }, text("b")] },
			{ role: "toolResult", content: [text("out")] },
		]),
		"a\nb",
	);
	assert.equal(replyText([{ role: "user", content: "x" }]), "");
});

test("a hard voice finding and a bare key go back once in one message, after earlier entries", async () => {
	const handlers = extension();
	const result = await settle(handlers, "We leverage the cache for PROJ-42 and #42.");
	assert.equal(result?.continue, true);
	assert.equal(result?.entries[0], prior);
	assert.equal(result?.entries.length, 2);
	const content = result!.entries[1].content;
	assert.match(content, /^Voice findings in the reply \(nbr-voice\): leverage → /);
	assert.match(content, /\n\nBare ticket key or PR\/issue number in the reply: #42, PROJ-42\./);
	assert.equal(await settle(handlers, "We leverage it again."), undefined);
	handlers.before_agent_start({}, {});
	assert.ok(await settle(handlers, "We leverage it again."));
});

test("a clean reply, an advisory finding alone, an aborted or failed run and an empty reply pass", async () => {
	const handlers = extension();
	const long = Array.from({ length: 60 }, () => "word").join(" ") + ".";
	assert.equal(await settle(handlers, "The build fails on a missing import. PROJ-42 Add search is done."), undefined);
	assert.equal(await settle(handlers, long), undefined);
	assert.equal(await settle(handlers, "We leverage it.", { outcome: "aborted" }), undefined);
	assert.equal(await settle(handlers, "We leverage it.", { outcome: "error" }), undefined);
	assert.equal(await settle(handlers, "  "), undefined);
});

test("a clear-and-warm verdict sends back a run Nik started, and only that kind of run", async () => {
	const handlers = extension(undefined, async () => '{"ok": false, "reason": "Lead with the cause."}');
	await handlers.before_agent_start({ messageType: "custom" }, {});
	assert.equal(await settle(handlers, "The build fails on a missing import."), undefined);
	await handlers.before_agent_start({ messageType: "user", prompt: "Why does the build fail?" }, {});
	const result = await settle(handlers, "Some context first.\n\nThe build fails on a missing import.");
	assert.match(result!.entries[1].content, /^Clear and warm \(nbr-voice\): Lead with the cause\. Rewrite the reply/);
});

test("the judge reads the final reply, not the texts before a tool call", async () => {
	let asked = "";
	const handlers = extension(undefined, async (question) => {
		asked = question;
		return '{"ok": true}';
	});
	await handlers.before_agent_start({ messageType: "user", prompt: "Were these reviewed?" }, {});
	await handlers.agent_before_settle(
		{
			entries: [],
			outcome: "completed",
			context: {
				contextMessages: [
					{ role: "user", content: "Were these reviewed?" },
					{ role: "assistant", content: [{ type: "text", text: "No, they were not." }, { type: "toolCall" }] },
					{ role: "toolResult", content: [{ type: "text", text: "launched" }] },
					{ role: "assistant", content: [{ type: "text", text: "The review runs." }] },
				],
			},
		},
		{},
	);
	assert.match(asked, /<reply>\nThe review runs\.\n<\/reply>/);
	assert.doesNotMatch(asked, /No, they were not/);
});

test("a throwing check fails open while the other still reports", async () => {
	const handlers = extension(() => {
		throw new Error("unreadable");
	});
	const result = await settle(handlers, "We leverage it for #42.");
	assert.match(result!.entries[1].content, /^Voice findings in the reply/);
	assert.doesNotMatch(result!.entries[1].content, /Bare ticket key/);
});
