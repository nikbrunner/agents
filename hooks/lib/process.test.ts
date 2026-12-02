import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { test } from "vite-plus/test";
import { runCommand } from "./process.ts";

test("stdout comes back, stdin goes in", async () => {
  assert.equal(await runCommand(["sh", "-c", "tr a-z A-Z"], 5000, "hello"), "HELLO");
});

test("a command runs in the given cwd", async () => {
  const dir = realpathSync(tmpdir());
  assert.equal((await runCommand(["pwd"], 5000, undefined, dir)).trim(), dir);
});

test("a command that ignores a large input fails without a crash", async () => {
  await assert.rejects(runCommand(["sh", "-c", "exit 1"], 5000, "x".repeat(2_000_000)), /exit 1/);
});

test("a failure carries the last line of stderr", async () => {
  await assert.rejects(
    runCommand(["sh", "-c", "echo one >&2; echo two >&2; exit 3"], 5000),
    /^Error: two$/,
  );
  await assert.rejects(runCommand(["sh", "-c", "exit 4"], 5000), /exit 4/);
});

test("a slow command times out and its group is killed", async () => {
  const start = performance.now();
  await assert.rejects(runCommand(["sh", "-c", "sleep 5 & sleep 5"], 200), /timed out/);
  assert.ok(performance.now() - start < 2000);
});
