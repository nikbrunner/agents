import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { REMINDER } from "./skills-reminder.ts";

test("the cli prints the reminder and exits 0", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./skills-reminder.ts", import.meta.url).pathname],
    {
      encoding: "utf8",
    },
  );
  assert.deepEqual([result.status, result.stdout], [0, `${REMINDER}\n`]);
});

test("the reminder points at the skills and the current step", () => {
  assert.match(REMINDER, /available skills/);
  assert.match(REMINDER, /this step/);
});
