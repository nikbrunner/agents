import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { check as bulkStage } from "../../../../hooks/bulk-stage.ts";
import { check as forcePush } from "../../../../hooks/force-push.ts";
import { check as inPlaceEdit } from "../../../../hooks/in-place-edit.ts";
import type { Decision } from "../../../../hooks/lib/cli.ts";
import { check as noVerify } from "../../../../hooks/no-verify.ts";
import { type Guard, loadGuards, check as secretWrapper } from "../../../../hooks/secret-wrapper.ts";
import { check as worktreeAdd } from "../../../../hooks/worktree-add.ts";

// A check that throws lets the command through, as the CLIs do.
const safe = (check: () => Decision | null): Decision | null => {
	try {
		return check();
	} catch {
		return null;
	}
};

export function bashGuards(guards: () => Guard[] = loadGuards) {
	return (pi: ExtensionAPI): void => {
		pi.on("tool_call", async (event, ctx) => {
			if (event.toolName !== "bash") return;
			const command = String((event.input as { command?: unknown }).command ?? "");
			const denies = [inPlaceEdit, bulkStage, worktreeAdd, (c: string) => secretWrapper(c, guards())];
			const deny = denies.map((check) => safe(() => check(command))).find(Boolean);
			if (deny) return { block: true, reason: deny.reason };
			for (const check of [forcePush, noVerify]) {
				const ask = safe(() => check(command));
				if (!ask) continue;
				if (!ctx.hasUI) return { block: true, reason: `No UI to confirm, so blocked: ${ask.reason}` };
				if (!(await ctx.ui.confirm(ask.reason, command))) {
					return { block: true, reason: `Nik declined: ${ask.reason}` };
				}
			}
		});
	};
}

export default bashGuards();
