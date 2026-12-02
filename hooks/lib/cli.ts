// The contract every hook CLI runs under, through run():
//
//   <cli>.ts [--field[=]<dot.path>] [--skip-if[=]<dot.path>] [flags]
//
// --field makes input() return one field of the JSON payload on stdin: a string as it is, any
// other value as JSON, a missing one as "". --skip-if exits 0 without output when that field of
// the payload is truthy. Without --field, input() is stdin as it is.
//
// Exit 0 without output: go on. Exit 0 with stdout: context to inject. Exit 2 with the reason on
// stderr: block. An error goes to stderr and exits 0 with nothing on stdout, so a broken check lets
// the work through. Stderr on exit 0 is for a person running the CLI by hand; hooks never show it.
import { readFileSync } from "node:fs";

export type Decision = { decision: "deny" | "ask"; reason: string };
export type Main = (args: string[], input: () => string) => number | Promise<number>;

export const stdin = (): string => readFileSync(0, "utf8");

// Prints the reason to stderr and returns 2, the exit code that blocks.
export function block(reason: string): number {
  console.error(reason);
  return 2;
}

// A deny or an ask blocks when the CLI runs alone; glue that can ask imports check() instead.
export const report = (decision: Decision | null): number =>
  decision ? block(decision.reason) : 0;

function hookArgs(argv: string[]): { args: string[]; field?: string; skipIf?: string } {
  const args: string[] = [];
  const paths: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split(/=(.*)/s);
    if (flag !== "--field" && flag !== "--skip-if") {
      args.push(argv[i]);
      continue;
    }
    const path = inline ?? argv[++i];
    if (!path || path.startsWith("--")) throw new Error(`${flag} needs a dot path`);
    paths[flag] = path;
  }
  return { args, field: paths["--field"], skipIf: paths["--skip-if"] };
}

const valueAt = (payload: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value !== null && typeof value === "object"
          ? (value as Record<string, unknown>)[key]
          : undefined,
      payload,
    );

const asText = (value: unknown): string =>
  typeof value === "string" ? value : value === undefined ? "" : JSON.stringify(value);

// Runs a CLI's main under the contract. It sets the exit code and never calls process.exit, so
// output written to a pipe is never cut off.
export function run(main: Main, argv = process.argv.slice(2)): void {
  Promise.resolve()
    .then(() => {
      const { args, field, skipIf } = hookArgs(argv);
      let raw: string | undefined;
      let payload: unknown;
      const text = () => (raw ??= stdin());
      const json = () => (payload ??= JSON.parse(text()));
      if (skipIf && valueAt(json(), skipIf)) return 0;
      return main(args, field ? () => asText(valueAt(json(), field)) : text);
    })
    .then(
      (code) => {
        process.exitCode = code;
      },
      (error: unknown) => {
        console.error(String(error));
        process.exitCode = 0;
      },
    );
}
