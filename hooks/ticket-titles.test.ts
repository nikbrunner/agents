import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { bareKeys, loadProjects, reason } from "./ticket-titles.ts";

const PROJECTS = ["PROJ", "SHOP"];
const bare = (text: string) => bareKeys(text, PROJECTS);

test("project keys match without RegExp.escape", () => {
  const native = RegExp.escape;
  // @ts-expect-error Node 22 has no RegExp.escape
  delete RegExp.escape;
  try {
    assert.deepEqual(bareKeys("See PROJ-42 and A.B-7.", ["PROJ", "A.B"]), ["A.B-7", "PROJ-42"]);
  } finally {
    RegExp.escape = native;
  }
});

test("a key or number without a title is bare", () => {
  assert.deepEqual(bare("See PROJ-42 for details."), ["PROJ-42"]);
  assert.deepEqual(bare("Fixed in #32."), ["#32"]);
  assert.deepEqual(bare("PROJ-1, PROJ-2 and SHOP-10"), ["PROJ-1", "PROJ-2", "SHOP-10"]);
  assert.deepEqual(bare("für PROJ-42 ist"), ["PROJ-42"]);
  assert.deepEqual(bare("#\u{663} arabic digit"), ["#\u{663}"]);
});

test("a title after a space, comma or colon counts", () => {
  for (const text of [
    "PROJ-42 Add search is done.",
    "shop-web #32 (corner radius)",
    'PROJ-42, "Add search"',
    "PROJ-42: Add search",
    "SHOP-3 “Cart”",
    "PROJ-42\nNext line",
  ]) {
    assert.deepEqual(bare(text), [], text);
  }
});

test("a conventional-commit title counts for a number", () => {
  assert.deepEqual(bare("lazyjira #43 chore(main): release 0.15.1"), []);
});

test("code, links and URLs are not checked", () => {
  for (const text of [
    "[PROJ-42](https://x.io/PROJ-42) done",
    "`PROJ-42` in code",
    "```\nPROJ-42 and #9\n```\nok",
    "https://x.io/issues/#12 and https://x.io/PROJ-7",
  ]) {
    assert.deepEqual(bare(text), [], text);
  }
});

test("a key inside a word, path or entity is no key", () => {
  for (const text of [
    "äPROJ-42 x",
    "PROJ-42ä x",
    "x/#5 and x.#6 and [#7] and -#8",
    "#4-b and #4_b",
    "a&#38;b",
    "OTHER-7 here",
  ]) {
    assert.deepEqual(bare(text), [], text);
  }
});

test("a code span after a key leaves it bare", () => {
  assert.deepEqual(bare("PROJ-42 `code`"), ["PROJ-42"]);
});

test("a later mention of a key the reply has titled counts as titled", () => {
  for (const text of [
    'Speed comes through #30 "Cached inventory", so the #30 cache serves worktrees.',
    "PROJ-42 Add search is done, so PROJ-42 can close.",
  ]) {
    assert.deepEqual(bare(text), [], text);
  }
});

test("a mention before the title stays bare", () => {
  assert.deepEqual(bare("The #30 cache comes with #30 Cached inventory."), ["#30"]);
  assert.deepEqual(bare("#30 Cached inventory ships, #31 follows."), ["#31"]);
});

test("each key is listed once", () => {
  assert.deepEqual(bare("#12 and #12 again"), ["#12"]);
});

test("without projects only numbers are checked", () => {
  assert.deepEqual(bareKeys("See PROJ-42 and #3.", []), ["#3"]);
  assert.deepEqual(loadProjects("/nonexistent/ticket-projects"), []);
});

test("the cli reads the projects file and blocks on a finding", () => {
  const file = join(mkdtempSync(join(tmpdir(), "ticket-titles-")), "projects");
  writeFileSync(file, "PROJ\n\n  SHOP  \n");
  assert.deepEqual(loadProjects(file), ["PROJ", "SHOP"]);
  const cli = (input: string, args: string[] = []) =>
    spawnSync(
      process.execPath,
      [new URL("./ticket-titles.ts", import.meta.url).pathname, "--projects", file, ...args],
      {
        input,
        encoding: "utf8",
      },
    );
  const found = cli("See SHOP-7 now.");
  assert.deepEqual([found.status, found.stdout], [2, ""]);
  assert.equal(found.stderr, `${reason(["SHOP-7"])}\n`);
  assert.deepEqual([cli("SHOP-7 Cart works.").status, cli("SHOP-7 Cart works.").stdout], [0, ""]);
  const stop = (message: string, active = false) =>
    cli(JSON.stringify({ stop_hook_active: active, last_assistant_message: message }), [
      "--field",
      "last_assistant_message",
      "--skip-if",
      "stop_hook_active",
    ]);
  assert.equal(stop("See SHOP-7 now.").status, 2);
  assert.deepEqual(
    [stop("See SHOP-7 now.", true).status, stop("See SHOP-7 now.", true).stderr],
    [0, ""],
  );
});

test("the reason lists the keys in the words of the old Stop hook", () => {
  assert.equal(
    reason(["#3", "PROJ-42"]),
    'Bare ticket key or PR/issue number in the reply: #3, PROJ-42. Give each its title, e.g. "PROJ-42 Add search" or "shop-web #32 Components follow the global corner radius", and send the reply again.',
  );
});
