import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";

const hook = (input: string) =>
  spawnSync(process.execPath, [new URL("./force-push.ts", import.meta.url).pathname], {
    input,
    encoding: "utf8",
  });
const bash = (command: string) => JSON.stringify({ tool_name: "Bash", tool_input: { command } });

test("a force push asks Nik through Claude's ask JSON", () => {
  const result = hook(bash("git push --force-with-lease origin main"));
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "Force push. Confirm?",
    },
  });
});

test("a plain push, a missing command and a bad payload pass silently", () => {
  for (const input of [bash("git push origin main"), "{}", "not json"]) {
    const result = hook(input);
    assert.deepEqual([result.status, result.stdout], [0, ""], input);
  }
});
