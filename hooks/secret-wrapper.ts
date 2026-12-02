// Denies a command that names a guarded secret, unless the command runs that secret's wrapper.
//
//   secret-wrapper.ts [--config <file>] [--field tool_input.command] < command
//
// Each line of the config file (default ~/.config/agents/secret-wrappers) names a secret and its
// wrapper script: `<secret reference or variable> <wrapper path>`; `#` starts a comment. The secret
// counts anywhere in the command, quotes and heredocs included. The wrapper counts when one of the
// commands runs it, directly or through sh or bash. The work repo installs the file, so the public
// repo holds no secret name. Without the file, nothing is guarded.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Decision, report, run } from "./lib/cli.ts";
import { basename, commands } from "./lib/shell.ts";

const CONFIG = join(homedir(), ".config/agents/secret-wrappers");

export type Guard = { secret: string; wrapper: string };

export function loadGuards(file = CONFIG): Guard[] {
  try {
    return readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.replace(/#.*/, "").trim().split(/\s+/))
      .filter((parts) => parts.length === 2)
      .map(([secret, wrapper]) => ({ secret, wrapper }));
  } catch {
    return [];
  }
}

const runs = (words: string[], wrapper: string) => {
  const name = basename(wrapper);
  const [first, second] = words;
  return (
    basename(first ?? "") === name ||
    (["sh", "bash"].includes(basename(first ?? "")) && basename(second ?? "") === name)
  );
};

export function check(command: string, guards: Guard[]): Decision | null {
  const guard = guards.find((g) => command.includes(g.secret));
  if (!guard || commands(command).some((words) => runs(words, guard.wrapper))) return null;
  return {
    decision: "deny",
    reason: `This command names ${guard.secret}. Run ${guard.wrapper} instead; it keeps the secret out of commands and output.`,
  };
}

function main(args: string[], input: () => string): number {
  const { values } = parseArgs({ args, options: { config: { type: "string" } } });
  return report(check(input(), loadGuards(values.config)));
}

if (import.meta.main) run(main);
