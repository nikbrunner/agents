import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";

const hook = (input: string) =>
  spawnSync(process.execPath, [new URL("./no-verify.ts", import.meta.url).pathname], {
    input,
    encoding: "utf8",
  });
const bash = (command: string) => JSON.stringify({ tool_name: "Bash", tool_input: { command } });

test("a commit that skips the git hooks asks Nik through Claude's ask JSON", () => {
  const result = hook(bash('git commit -n -m "x"'));
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: "--no-verify skips the git hooks. Confirm?",
    },
  });
});

test("a plain commit, a missing command and a bad payload pass silently", () => {
  for (const input of [bash('git commit -m "x"'), "{}", "not json"]) {
    const result = hook(input);
    assert.deepEqual([result.status, result.stdout], [0, ""], input);
  }
});
