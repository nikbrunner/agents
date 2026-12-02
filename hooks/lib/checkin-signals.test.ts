import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { calendar, checkouts, extra, gather, ledger, rexPanes } from "./checkin-signals.ts";

const T = new Date(2026, 10, 27, 10, 0, 0);
const root = mkdtempSync(join(tmpdir(), "checkin-signals-"));
const bin = join(root, "bin");
mkdirSync(bin);
const fake = (name: string, body: string) => {
  writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
  chmodSync(join(bin, name), 0o755);
};
process.env.PATH = `${bin}:${process.env.PATH}`;

test("rex panes skip Bob's own pane and read the cwd of a working one", async () => {
  fake(
    "rex",
    `case "$*" in
  "ls --json") echo '{"sessions":[{"session_id":"s1","label":"web"}]}' ;;
  "block ls -s s1 --json") echo '{"blocks":[{"block_id":"b-own","label":"Bob"},{"block_id":"b-1","label":"Agents"},{"block_id":"b-2","label":"Shell"},{"block_id":"b-3","label":"Log"}]}' ;;
  *b-1*program_status) echo '{"records":[{"id":7},{"state":"working"}]}' ;;
  *b-1*process) echo '{"foreground":{"cwd":"/repos/web"}}' ;;
  *b-2*program_status) echo '{"records":[{"state":"idle"}]}' ;;
  *b-3*program_status) echo '{"records":[{"id":1}]}' ;;
esac`,
  );
  process.env.REX_BLOCK = "b-own";
  assert.deepEqual(
    [...(await rexPanes())],
    [
      ["b-1", { name: "web › Agents", state: "working", cwd: "/repos/web" }],
      ["b-2", { name: "web › Shell", state: "idle", cwd: "" }],
    ],
  );
});

test("a checkout has a branch line and a dirty line", async () => {
  fake(
    "lager",
    `echo '{"rows":[{"found_path":"/r/a","branch":{"value":"main"},"changes":{"state":"dirty"}},{"found_path":"/r/b"},{"found_path":null}]}'`,
  );
  assert.deepEqual(await checkouts(), ["/r/a on main", "/r/a dirty", "/r/b on undefined"]);
});

test("the calendar asks for today and drops all-day and declined events", async () => {
  fake(
    "ical",
    `[ "$*" = "list -f 2026-11-27 -t 2026-11-27 -o json -c Work -c Home" ] || exit 9
echo '[{"title":"a"},{"title":"b","all_day":true},{"title":"c","self_status":"declined"}]'`,
  );
  assert.deepEqual(
    (await calendar(["Work", "Home"], T)).map((e) => e.title),
    ["a"],
  );
});

test("the ledger reads today's blocks and skips broken ones", () => {
  const dir = join(root, "ledger");
  mkdirSync(dir, { recursive: true });
  assert.deepEqual(ledger(dir, T), []);
  writeFileSync(
    join(dir, "2026-11-27.json"),
    JSON.stringify([
      { start: "2026-11-27T09:00:00", end: "2026-11-27T10:00:00" },
      { start: "x" },
      null,
    ]),
  );
  const spans = ledger(dir, T);
  assert.equal(spans.length, 1);
  assert.equal(spans[0][2], "?");
  writeFileSync(join(dir, "2026-11-27.json"), "{}");
  assert.throws(() => ledger(dir, T), /ledger is not a list/);
});

test("an extra command gives its lines with whitespace squeezed", async () => {
  assert.deepEqual(await extra("printf 'a   b\\n\\n  c\\n'"), ["a b", "c"]);
  await assert.rejects(extra("false | cat"), /exit 1/);
});

test("gather keeps the job order, turns errors into text and times out slow jobs", async () => {
  const jobs = new Map<string, () => unknown>([
    ["slow", () => new Promise((resolve) => setTimeout(resolve, 2000))],
    ["fails", () => Promise.reject(new Error("boom"))],
    ["sync", () => 42],
  ]);
  assert.deepEqual(
    [...(await gather(jobs, 100))],
    [
      ["slow", [null, "timed out"]],
      ["fails", [null, "boom"]],
      ["sync", [42, null]],
    ],
  );
});
