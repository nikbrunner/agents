import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { gitCall, short } from "./git.ts";

test("global options before the subcommand are skipped", () => {
  assert.deepEqual(gitCall(["git", "-C", "~/repos/x", "add", "-A"]), { sub: "add", args: ["-A"] });
  assert.deepEqual(gitCall(["/usr/bin/git", "--no-pager", "log"]), { sub: "log", args: [] });
  assert.deepEqual(gitCall(["git", "-c", "core.bare=false", "status"]), {
    sub: "status",
    args: [],
  });
});

test("anything but a git call with a subcommand is null", () => {
  assert.equal(gitCall(["lager", "worktree", "add"]), null);
  assert.equal(gitCall(["git", "-C", "x"]), null);
  assert.equal(gitCall([]), null);
});

test("short matches a letter inside a cluster of short flags", () => {
  assert.ok(short("-am", "a"));
  assert.ok(!short("--all", "a"));
  assert.ok(!short("-a1", "a"));
});
