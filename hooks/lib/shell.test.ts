import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { basename, commands } from "./shell.ts";

const HEREDOC_COMMIT = `git commit -F - <<'EOF'
Stop using sed -i and git add . in skills

Also git add -A, git worktree add and git push --force.
EOF`;

const SUBST_COMMIT = `git commit -m "$(cat <<'EOF'
Explain why sed -i 's/a/b/' file and git add -u are denied
EOF
)"`;

test("a heredoc body is dropped", () => {
  assert.deepEqual(commands(HEREDOC_COMMIT), [["git", "commit", "-F", "-"]]);
  assert.deepEqual(commands(SUBST_COMMIT), [["git", "commit", "-m", "$(cat \n)"]]);
  assert.deepEqual(
    commands(HEREDOC_COMMIT.replace("'EOF'", "'END-MSG'").replace("\nEOF", "\nEND-MSG")),
    [["git", "commit", "-F", "-"]],
  );
});

test("the command after a heredoc with an apostrophe still counts", () => {
  assert.deepEqual(commands("cat > /tmp/m <<'EOF'\nit's done, git add -A\nEOF\ngit add ."), [
    ["cat", ">", "/tmp/m"],
    ["git", "add", "."],
  ]);
});

test("a quoted string stays one word", () => {
  assert.deepEqual(commands('git commit -m "Stop using git add . and sed -i"'), [
    ["git", "commit", "-m", "Stop using git add . and sed -i"],
  ]);
  assert.deepEqual(commands('echo "" x'), [["echo", "", "x"]]);
});

test("escapes follow POSIX quoting", () => {
  assert.deepEqual(commands('echo "a\\"b" c\\ d \\; e'), [["echo", 'a"b', "c d"], ["e"]]);
  assert.deepEqual(commands("git add \\\n-A"), [["git", "add", "-A"]]);
});

test("operators and newlines split commands, redirections stay words", () => {
  assert.deepEqual(commands("a && b || c; d | e & f\ng (h)"), [
    ["a"],
    ["b"],
    ["c"],
    ["d"],
    ["e"],
    ["f"],
    ["g"],
    ["h"],
  ]);
  assert.deepEqual(commands("cmd 2>&1 > out.txt"), [["cmd", "2", ">&", "1", ">", "out.txt"]]);
});

test("prefixes are stripped", () => {
  assert.deepEqual(commands("LC_ALL=C sudo -u root env X=1 nohup sed -i x y"), [
    ["sed", "-i", "x", "y"],
  ]);
  assert.deepEqual(commands("rg -l0 foo | xargs -0 -n 1 sed -i x"), [
    ["rg", "-l0", "foo"],
    ["sed", "-i", "x"],
  ]);
});

test("the command after find -exec counts too", () => {
  assert.deepEqual(commands("find . -name x -exec sed -i s {} \\; -execdir perl -pi {} +"), [
    ["find", ".", "-name", "x", "-exec", "sed", "-i", "s", "{}"],
    ["sed", "-i", "s", "{}"],
    ["-execdir", "perl", "-pi", "{}", "+"],
    ["perl", "-pi", "{}", "+"],
  ]);
});

test("a line that does not tokenize whole is read line by line, comments dropped", () => {
  assert.deepEqual(commands("git add -A # it's fine"), [["git", "add", "-A"]]);
  assert.deepEqual(commands("echo it's\ngit add ."), [["git", "add", "."]]);
  assert.deepEqual(commands("echo 'open"), []);
  assert.deepEqual(commands("foo#bar baz"), [["foo#bar", "baz"]]);
});

test("basename keeps what follows the last slash", () => {
  assert.equal(basename("/usr/bin/sed"), "sed");
  assert.equal(basename("git"), "git");
});
