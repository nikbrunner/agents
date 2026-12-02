import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { check } from "./no-verify.ts";

const decision = (command: string) => check(command)?.decision ?? null;

test("skipping the git hooks asks", () => {
  for (const command of [
    "git commit --no-verify -m x",
    "git push --no-verify",
    "git commit -n -m x",
    "git commit -nm x",
  ]) {
    assert.equal(decision(command), "ask", command);
  }
});

test("--no-verify outside git passes", () => {
  assert.equal(decision("things update --no-verify"), null);
});

test("the reason asks Nik to confirm", () => {
  assert.ok(check("git push --no-verify")?.reason.endsWith("Confirm?"));
});

test("run alone, the cli blocks with the reason on stderr", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./no-verify.ts", import.meta.url).pathname],
    {
      input: "git commit -n -m x",
      encoding: "utf8",
    },
  );
  assert.deepEqual(
    [result.status, result.stdout, result.stderr],
    [2, "", "--no-verify skips the git hooks. Confirm?\n"],
  );
});
