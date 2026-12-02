// Notes which repo this session's directory belongs to, so a worktree can still be traced back to
// its source repo after it is deleted.
//
//   record-repo-root.ts
//
// Runs `bic record` when bic is on PATH, without output, and always exits 0. Recording is
// idempotent, so it runs on SessionStart and on Stop.
import { spawnSync } from "node:child_process";
import { run } from "./lib/cli.ts";

if (import.meta.main) {
  run(() => {
    spawnSync("bic", ["record"], { stdio: "ignore" });
    return 0;
  });
}
