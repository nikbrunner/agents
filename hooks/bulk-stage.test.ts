import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { check } from "./bulk-stage.ts";

const decision = (command: string) => check(command)?.decision ?? null;

const HEREDOC_COMMIT = `git commit -F - <<'EOF'
Stop using sed -i and git add . in skills

Also git add -A, git worktree add and git push --force.
EOF`;

test("bulk add is denied", () => {
  for (const command of [
    "git add -A",
    "git add .",
    "git add -u",
    "git add --all",
    "git add ./",
    "git add *",
    "git add :/",
    "git add :",
    "git add ..",
    "git add ../",
    "git add ./*",
    "git add ':(top)'",
    "git add -- .",
    "git -C ~/repos/x add -A",
    "cd repo && git add .",
    "git status; git add -A",
    "git status\ngit add .",
  ]) {
    assert.equal(decision(command), "deny", command);
  }
});

test("commit all is denied", () => {
  for (const command of [
    "git commit -a -m 'x'",
    "git commit -am 'x'",
    "git commit --all -m x",
    "git commit -m x .",
    "git commit -m x -- .",
    "git commit -m x :/",
  ]) {
    assert.equal(decision(command), "deny", command);
  }
});

test("add by name passes", () => {
  assert.equal(decision("git add path/a path/b"), null);
  assert.equal(decision("git add ../other/file.md"), null);
  assert.equal(decision("git add 'notes/Daily Note.md' && git commit -m 'chore: backup'"), null);
  assert.equal(decision("git commit -m . path/a"), null);
});

test("a message that mentions a bulk add never matches", () => {
  assert.equal(decision(HEREDOC_COMMIT), null);
  assert.equal(decision('git commit -m "Stop using git add . and sed -i"'), null);
});

test("a real add after a heredoc or a broken quote still counts", () => {
  assert.equal(decision("cat > /tmp/m <<'EOF'\nit's done, git add -A\nEOF\ngit add ."), "deny");
  assert.equal(decision("git add -A # it's fine"), "deny");
  assert.equal(decision("echo it's\ngit add ."), "deny");
});

test("the reason points to hunks.py", () => {
  assert.ok(check("git add -A")?.reason.includes("hunks.py"));
});

test("the cli blocks with the reason on stderr", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./bulk-stage.ts", import.meta.url).pathname],
    {
      input: "git add -A",
      encoding: "utf8",
    },
  );
  assert.deepEqual([result.status, result.stdout], [2, ""]);
  assert.match(result.stderr, /^Stage by name/);
});
