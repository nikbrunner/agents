import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { currentDatetime } from "./current-datetime.ts";

test("winter time in Berlin reads CET", () => {
  assert.equal(
    currentDatetime(new Date("2026-11-27T17:38:00Z"), "Europe/Berlin"),
    "Current date/time: 2026-11-27 18:38 CET (Friday)",
  );
});

test("summer time in Berlin reads CEST", () => {
  assert.equal(
    currentDatetime(new Date("2026-07-01T10:05:00Z"), "Europe/Berlin"),
    "Current date/time: 2026-07-01 12:05 CEST (Wednesday)",
  );
});

test("midnight reads 00 and UTC reads UTC", () => {
  assert.equal(
    currentDatetime(new Date("2026-07-01T00:05:00Z"), "UTC"),
    "Current date/time: 2026-07-01 00:05 UTC (Wednesday)",
  );
});

test("the cli prints the line for the local zone and exits 0", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./current-datetime.ts", import.meta.url).pathname],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^Current date\/time: \d{4}-\d\d-\d\d \d\d:\d\d \S+ \(\w+day\)\n$/);
});
