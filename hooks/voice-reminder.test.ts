import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { REMINDER } from "./voice-reminder.ts";

test("the cli prints the reminder and exits 0", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./voice-reminder.ts", import.meta.url).pathname],
    { encoding: "utf8" },
  );
  assert.deepEqual([result.status, result.stdout], [0, `${REMINDER}\n`]);
});

test("the reminder names the voice rules", () => {
  assert.match(REMINDER, /^nbr-voice, before you send:\n- Clear and warm/);
  assert.match(REMINDER, /- Quantity: .*\n- Quality: .*\n- Manner: /);
  assert.match(REMINDER, /rewrite pass\.$/);
});
