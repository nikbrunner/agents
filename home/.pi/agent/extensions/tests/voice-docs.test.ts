import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import voiceDocs, { filePath } from "../voice-docs.ts";

type Handler = (event: object, ctx: object) => Promise<unknown>;

const handlers: Record<string, Handler> = {};
voiceDocs({ on: (name: string, h: Handler) => (handlers[name] = h) } as unknown as ExtensionAPI);

const cwd = mkdtempSync(join(tmpdir(), "pi-voice-docs-"));
const file = (name: string, text: string) => {
	mkdirSync(join(cwd, name, ".."), { recursive: true });
	writeFileSync(join(cwd, name), text);
};
const CONTENT = [{ type: "text", text: "Successfully wrote" }];
const result = (toolName: string, input: object, isError = false) =>
	handlers.tool_result({ type: "tool_result", toolName, toolCallId: "1", input, content: CONTENT, isError }, { cwd });

test("a hard finding in an edit is appended to the tool result with the file and line", async () => {
	file("notes.md", "We leverage it.\n\nWe utilize it.\n");
	const patch = (await result("edit", { path: "notes.md", edits: [{ oldText: "x", newText: "We utilize it." }] })) as {
		content: { text: string }[];
	};
	assert.equal(patch.content.length, 2);
	assert.equal(patch.content[0], CONTENT[0]);
	assert.match(patch.content[1].text, /^Voice findings in the text \(nbr-voice\): notes\.md line 3: "utilize" → /);
	assert.doesNotMatch(patch.content[1].text, /line 1/);
});

test("a write lints its content, with the procedure scope for skills, and an @ path resolves", async () => {
	const text = "Kick off the tests.\n";
	file("guide.md", text);
	file("skills/a/SKILL.md", text);
	assert.equal(await result("write", { path: "guide.md", content: text }), undefined);
	assert.ok(await result("write", { path: "@skills/a/SKILL.md", content: text }));
});

test("a path drops a leading @, expands ~ and resolves against the cwd", () => {
	assert.equal(filePath("@docs/a.md", "/work"), "/work/docs/a.md");
	assert.equal(filePath("~/notes/a.md", "/work"), join(homedir(), "notes/a.md"));
	assert.equal(filePath("/abs/a.md", "/work"), "/abs/a.md");
	assert.equal(filePath("~other/a.md", "/work"), "/work/~other/a.md");
});

test("other files, other tools, failed calls, blank text and advisory findings pass", async () => {
	const long = Array.from({ length: 60 }, () => "word").join(" ") + ".";
	file("a.ts", "We utilize it.");
	file("blank.md", "We utilize it.");
	file("long.md", long);
	file("failed.md", "We utilize it.");
	for (const [tool, input, isError] of [
		["write", { path: "a.ts", content: "We utilize it." }, false],
		["write", { path: "blank.md", content: "  \n" }, false],
		["write", { path: "long.md", content: long }, false],
		["write", { path: "failed.md", content: "We utilize it." }, true],
		["read", { path: "failed.md" }, false],
		["edit", {}, false],
	] as const) {
		assert.equal(await result(tool, input, isError), undefined, JSON.stringify(input));
	}
});
