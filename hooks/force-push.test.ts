import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { check } from "./force-push.ts";

const decision = (command: string) => check(command)?.decision ?? null;

test("a force push asks", () => {
  for (const command of [
    "git push --force",
    "git push -f origin main",
    "git push --force-with-lease",
    "git push --force-with-lease=main:abc origin main",
    "git push origin +main",
    "git push origin +HEAD:main",
  ]) {
    assert.equal(decision(command), "ask", command);
  }
});

test("a plain push passes", () => {
  assert.equal(decision("git push origin main"), null);
});

test("the reason asks Nik to confirm", () => {
  assert.ok(check("git push --force")?.reason.endsWith("Confirm?"));
});

test("run alone, the cli blocks with the reason on stderr", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./force-push.ts", import.meta.url).pathname],
    {
      input: "git push -f",
      encoding: "utf8",
    },
  );
  assert.deepEqual(
    [result.status, result.stdout, result.stderr],
    [2, "", "Force push. Confirm?\n"],
  );
});
