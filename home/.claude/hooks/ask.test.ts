import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import { ask } from "./ask.ts";

test("a decision becomes PreToolUse JSON on stdout, and no decision prints nothing", () => {
  const lines: string[] = [];
  const log = vi.spyOn(console, "log").mockImplementation((line: string) => {
    lines.push(line);
  });
  assert.equal(ask(null), 0);
  assert.equal(ask({ decision: "deny", reason: "No." }), 0);
  assert.deepEqual(
    lines.map((line) => JSON.parse(line)),
    [
      {
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: "No.",
        },
      },
    ],
  );
  log.mockRestore();
});
