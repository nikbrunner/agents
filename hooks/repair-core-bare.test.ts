import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { repairCoreBare } from "./repair-core-bare.ts";

const cli = new URL("./repair-core-bare.ts", import.meta.url).pathname;
const env = {
  PATH: process.env.PATH,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();

function withTempDir(check: (dir: string) => void) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "repair-core-bare-")));
  try {
    check(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("a normal repo with core.bare=true is repaired and named on stderr", () => {
  withTempDir((dir) => {
    git(dir, "init", "-q");
    git(dir, "config", "core.bare", "true");
    const result = spawnSync(process.execPath, [cli], { cwd: dir, env, encoding: "utf8" });
    assert.deepEqual(
      [result.status, result.stdout, result.stderr],
      [0, "", `Reset core.bare=false in ${dir}/.git/config\n`],
    );
    assert.equal(git(dir, "config", "--file", ".git/config", "--get", "core.bare"), "false");
  });
});

test("a repair from a subfolder finds the common dir", () => {
  withTempDir((dir) => {
    git(dir, "init", "-q");
    git(dir, "config", "core.bare", "true");
    mkdirSync(join(dir, "sub"));
    assert.equal(repairCoreBare(join(dir, "sub")), join(dir, ".git/config"));
  });
});

test("a repo with core.bare=false is left alone", () => {
  withTempDir((dir) => {
    git(dir, "init", "-q");
    const result = spawnSync(process.execPath, [cli], { cwd: dir, env, encoding: "utf8" });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
  });
});

test("a bare repo, whose common dir is not named .git, is left alone", () => {
  withTempDir((dir) => {
    git(dir, "init", "-q", "--bare", "repo.git");
    assert.equal(repairCoreBare(join(dir, "repo.git")), null);
    assert.equal(git(dir, "config", "--file", "repo.git/config", "--get", "core.bare"), "true");
  });
});

test("outside a repo it exits 0 without output", () => {
  withTempDir((dir) => {
    const result = spawnSync(process.execPath, [cli], {
      cwd: dir,
      env: { ...env, GIT_CEILING_DIRECTORIES: dir },
      encoding: "utf8",
    });
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
  });
});
