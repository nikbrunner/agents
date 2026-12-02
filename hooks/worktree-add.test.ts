import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { check } from "./worktree-add.ts";

const decision = (command: string) => check(command)?.decision ?? null;

test("git worktree add is denied", () => {
  assert.equal(decision("git worktree add ../x.worktrees/y -b feat/y"), "deny");
  assert.equal(decision("git -C ~/repos/x worktree add ../y"), "deny");
});

test("lager and git worktree list pass", () => {
  assert.equal(decision("lager worktree add ~/repos/x 'topic words' --fetch"), null);
  assert.equal(decision("git worktree list"), null);
});

test("the cli blocks with the reason on stderr", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./worktree-add.ts", import.meta.url).pathname],
    {
      input: "git worktree add ../y",
      encoding: "utf8",
    },
  );
  assert.deepEqual([result.status, result.stdout], [2, ""]);
  assert.ok(result.stderr.includes("lager worktree add"));
});
