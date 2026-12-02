import { spawn } from "node:child_process";
import { constants } from "node:os";
import { splitLines } from "./text.ts";

// Runs a command in its own process group and resolves with its stdout. It rejects with "timed
// out" after killing the whole group, or with the last line of stderr (stdout when stderr is
// empty) on a non-zero exit. A command that exits without reading its input is no crash.
export function runCommand(
  argv: string[],
  timeoutMs: number,
  input?: string,
  cwd?: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      detached: true,
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout?.setEncoding("utf8").on("data", (data: string) => (out += data));
    child.stderr?.setEncoding("utf8").on("data", (data: string) => (err += data));
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid!, "SIGKILL");
      } catch {
        // the group is already gone
      }
      reject(new Error("timed out"));
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const status = code ?? -(signal ? constants.signals[signal] : 1);
      if (status === 0) return resolve(out);
      const lines = splitLines((err || out).trim());
      reject(new Error(lines.at(-1) ?? `exit ${status}`));
    });
    if (input !== undefined) {
      child.stdin!.on("error", () => {});
      child.stdin!.end(input);
    }
  });
}
