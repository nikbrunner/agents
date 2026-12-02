// Resets core.bare when Claude Code's worktree handling sets it to true in a normal repo's shared
// config.
//
//   repair-core-bare.ts
//
// Acts when the git common dir of the current directory is named .git and its config holds
// core.bare=true: it sets core.bare to false and prints one line on stderr. It always exits 0.
// https://github.com/anthropics/claude-code/issues/58345
// https://github.com/anthropics/claude-code/issues/69802
import { execFileSync } from "node:child_process";
import { basename, join } from "node:path";
import { run } from "./lib/cli.ts";

const git = (cwd: string, args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

// Returns the repaired config path, or null when nothing needed repair.
export function repairCoreBare(cwd = process.cwd()): string | null {
  try {
    const common = git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
    if (basename(common) !== ".git") return null;
    const config = join(common, "config");
    if (git(cwd, ["config", "--file", config, "--get", "core.bare"]) !== "true") return null;
    git(cwd, ["config", "--file", config, "core.bare", "false"]);
    return config;
  } catch {
    return null;
  }
}

if (import.meta.main) {
  run(() => {
    const config = repairCoreBare();
    if (config) console.error(`Reset core.bare=false in ${config}`);
    return 0;
  });
}
