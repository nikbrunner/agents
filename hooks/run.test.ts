import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";

const RUN = new URL("./run", import.meta.url).pathname;
const run = (args: string[], input = "") => spawnSync(RUN, args, { input, encoding: "utf8" });

test("a name runs the CLI of that name in this folder", () => {
  const result = run(["one-question", "2"]);
  assert.deepEqual([result.status, result.stdout], [2, ""]);
  assert.match(result.stderr, /^Ask one question/);
});

test("a path runs as given", () => {
  const result = run([new URL("./bulk-stage.ts", import.meta.url).pathname], "git add -A");
  assert.equal(result.status, 2);
});

test("the contract flags pass through to the CLI", () => {
  const payload = JSON.stringify({ tool_input: { command: "git worktree add ../y" } });
  assert.equal(run(["worktree-add", "--field", "tool_input.command"], payload).status, 2);
});

test("the Node it starts strips types and knows regex modifiers", () => {
  const result = run(
    [new URL("./voice.ts", import.meta.url).pathname, "--scope", "reply"],
    "Look, it works.",
  );
  assert.equal(result.status, 2);
});

test("without arguments it prints its usage and exits 0", () => {
  const result = run([]);
  assert.deepEqual([result.status, result.stdout], [0, ""]);
  assert.match(result.stderr, /^usage: run/);
});
