import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { documentReason } from "../../../../hooks/lib/voice.ts";
import { checks } from "../../../../hooks/voice.ts";

type Input = { path?: string; content?: string; edits?: { newText?: string }[] };

// The file a write or edit names, resolved as Pi's tools resolve it: a leading @ dropped, ~ expanded,
// a relative path against the session's cwd.
export function filePath(path: string, cwd: string): string {
	path = path.replace(/^@/, "");
	if (path === "~" || path.startsWith("~/")) path = join(homedir(), path.slice(1));
	return resolve(cwd, path);
}

// Lints the Markdown a write or edit just wrote, inside the file on disk. A hard finding reaches the
// model in the tool result.
export function check(toolName: string, input: Input, cwd: string): Promise<string | null> {
	if (!input.path) return Promise.resolve(null);
	const written = toolName === "write" ? [input.content ?? ""] : (input.edits ?? []).map((e) => e.newText ?? "");
	return documentReason(filePath(input.path, cwd), written, checks);
}

export default function voiceDocs(pi: ExtensionAPI): void {
	pi.on("tool_result", async (event, ctx) => {
		if (event.isError || (event.toolName !== "write" && event.toolName !== "edit")) return;
		const why = await check(event.toolName, event.input as Input, ctx.cwd).catch(() => null);
		if (!why) return;
		return {
			content: [...event.content, { type: "text", text: why }],
			structuredContent: event.structuredContent,
		};
	});
}
