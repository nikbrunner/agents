import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { bashGuards } from "../bash-guards.ts";

type Handler = (event: object, ctx: object) => unknown;

const handler = (guards = () => [{ secret: "pass://Vault/item/TOKEN", wrapper: "/bin/with-token" }]) => {
	const handlers: Record<string, Handler> = {};
	bashGuards(guards)({ on: (name: string, h: Handler) => (handlers[name] = h) } as unknown as ExtensionAPI);
	return handlers.tool_call;
};

const ctx = (answer?: boolean) => {
	const asked: string[] = [];
	return {
		asked,
		hasUI: answer !== undefined,
		ui: { confirm: async (title: string) => (asked.push(title), answer) },
	};
};

const bash = (command: string) => ({ type: "tool_call", toolName: "bash", toolCallId: "1", input: { command } });

test("in-place edits, bulk staging, worktree add and a bare secret are blocked with the reason", async () => {
	for (const [command, pattern] of [
		["sed -i 's/a/b/' README.md", /never sed -i/],
		["git add -A", /Stage by name/],
		["git worktree add ../x", /lager creates worktrees/],
		["echo pass://Vault/item/TOKEN", /Run \/bin\/with-token instead/],
	] as const) {
		const result = (await handler()(bash(command), ctx(true))) as { block: boolean; reason: string };
		assert.equal(result.block, true, command);
		assert.match(result.reason, pattern);
	}
});

test("a force push asks Nik and goes through when he confirms", async () => {
	const c = ctx(true);
	assert.equal(await handler()(bash("git push --force"), c), undefined);
	assert.deepEqual(c.asked, ["Force push. Confirm?"]);
});

test("a declined ask and an ask without a UI block", async () => {
	const declined = (await handler()(bash("git commit --no-verify -m x"), ctx(false))) as { reason: string };
	assert.match(declined.reason, /^Nik declined: --no-verify skips the git hooks/);
	const noUI = (await handler()(bash("git push -f"), ctx())) as { reason: string };
	assert.match(noUI.reason, /^No UI to confirm, so blocked: Force push/);
});

test("other commands, other tools and a throwing check go through", async () => {
	const c = ctx(true);
	assert.equal(await handler()(bash("git status"), c), undefined);
	assert.equal(await handler()({ ...bash("sed -i x a.md"), toolName: "read" }, c), undefined);
	const broken = handler(() => {
		throw new Error("unreadable");
	});
	assert.equal(await broken(bash("echo pass://Vault/item/TOKEN"), c), undefined);
	assert.deepEqual(c.asked, []);
});
