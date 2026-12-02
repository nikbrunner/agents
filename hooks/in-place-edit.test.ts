import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { check } from "./in-place-edit.ts";

const decision = (command: string) => check(command)?.decision ?? null;

test("sed in place is denied", () => {
  for (const command of [
    "sed -i 's/a/b/' file.txt",
    "sed -i '' 's/a/b/' src/x.ts",
    "sed -i.bak -e 's/a/b/' x",
    "gsed --in-place 's/a/b/' x",
    "sed -Ei 's/a/b/' x",
    "sed -Ei.bak 's/a/b/' x",
    "/usr/bin/sed -i 's/a/b/' x",
    "LC_ALL=C sed -i 's/a/b/' x",
  ]) {
    assert.equal(decision(command), "deny", command);
  }
});

test("perl in place is denied", () => {
  for (const command of [
    "perl -pi -e 's/a/b/' lib/x.pm",
    "perl -i -pe 's/a/b/' x",
    "perl -pi.bak -e 's/a/b/' x",
    "perl -0pi -e 's/a/b/' x",
    "perl -Mstrict -pi -e 's/a/b/' x",
  ]) {
    assert.equal(decision(command), "deny", command);
  }
});

test("sed in pipelines is denied", () => {
  for (const command of [
    "rg -l foo | xargs sed -i '' 's/foo/bar/'",
    "rg -l0 foo | xargs -0 -n 1 sed -i '' 's/foo/bar/'",
    "find . -name '*.md' -exec sed -i '' 's/a/b/' {} \\;",
    "find . -name '*.md' -execdir perl -pi -e 's/a/b/' {} +",
    "cd repo && sed -i 's/a/b/' x",
  ]) {
    assert.equal(decision(command), "deny", command);
  }
});

test("in place on temp files passes", () => {
  assert.equal(decision("sed -i '' 's/a/b/' /tmp/x.txt"), null);
  assert.equal(decision("sed -i 's/a/b/' /private/tmp/a /var/folders/xy/T/b"), null);
  assert.equal(decision("perl -pi -e 's/a/b/' /tmp/x"), null);
  if (process.env.TMPDIR?.startsWith("/var/folders/")) {
    assert.equal(decision(`sed -i '' 's/a/b/' "$TMPDIR/x"`), null);
  }
});

test("in place on mixed targets is denied", () => {
  assert.equal(decision("sed -i 's/a/b/' /tmp/x src/y"), "deny");
});

test("sed that only reads passes", () => {
  assert.equal(decision("sed -n '1,20p' file.txt"), null);
  assert.equal(decision("sed 's/a/b/' file.txt > out.txt"), null);
  assert.equal(decision("grep -n 'sed -i' notes.md"), null);
});

test("sed or perl as an argument passes", () => {
  for (const command of [
    "rg sed -i",
    "git log --grep sed -i",
    "echo sed -i",
    "perl -Mstrict -e 'print 1'",
    "perl -Ilib -e 'print 1'",
    "perl -le 'print 1'",
    'git commit -m "Stop using sed -i"',
  ]) {
    assert.equal(decision(command), null, command);
  }
});

test("the cli blocks with the reason on stderr, and exits 0 without a decision", () => {
  const cli = (input: string, args: string[] = []) =>
    spawnSync(
      process.execPath,
      [new URL("./in-place-edit.ts", import.meta.url).pathname, ...args],
      { input, encoding: "utf8" },
    );
  const found = cli("sed -i 's/a/b/' x");
  assert.deepEqual([found.status, found.stdout], [2, ""]);
  assert.equal(found.stderr, `${check("sed -i x y")?.reason}\n`);
  const open = cli("echo 'open");
  assert.deepEqual([open.status, open.stdout, open.stderr], [0, "", ""]);
  const payload = (command: string) => JSON.stringify({ tool_input: { command } });
  const field = ["--field", "tool_input.command"];
  assert.equal(cli(payload("sed -i 's/a/b/' x"), field).status, 2);
  assert.equal(cli(payload("sed -n 1p x"), field).status, 0);
});
