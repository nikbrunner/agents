// Denies sed -i and perl -i, unless every file they edit sits in a temp folder.
//
//   in-place-edit.ts [--field tool_input.command] < command
import { type Decision, report, run } from "./lib/cli.ts";
import { basename, commands, expandUser } from "./lib/shell.ts";

const TMP = ["/tmp/", "/private/tmp/", "/var/folders/"];
const INPLACE = /^(?:-[a-zA-Z0-9]*i|--in-place)/;
const SCRIPT = new Map([
  ["sed", ["-e", "-f", "--expression", "--file"]],
  ["perl", ["-e", "-E"]],
]);
const VALUED = new Map([
  ["sed", ["-l"]],
  ["perl", ["-M", "-m", "-I"]],
]);
const REASON =
  "Change files with Edit or Write, never sed -i or perl -i (temp files under /tmp excepted).";

function expandVars(path: string): string {
  return path.replace(/\$([A-Za-z0-9_]+|\{[^}]*\})/g, (match, name: string) => {
    const key = name.startsWith("{") && name.endsWith("}") ? name.slice(1, -1) : name;
    return process.env[key] ?? match;
  });
}

function editsOutsideTmp(name: string, args: string[]): boolean {
  const script = SCRIPT.get(name) ?? [];
  const valued = VALUED.get(name) ?? [];
  let targets: string[] = [];
  let scriptGiven = false;
  let skip = false;
  for (const arg of args) {
    if (skip) skip = false;
    else if (script.includes(arg) || valued.includes(arg)) {
      scriptGiven ||= script.includes(arg);
      skip = true;
    } else if (arg.startsWith("-") || arg === "") {
      scriptGiven ||= arg.startsWith("--expression=") || arg.startsWith("--file=");
    } else targets.push(arg);
  }
  if (!scriptGiven) targets = targets.slice(1);
  const paths = targets.map((target) => expandUser(expandVars(target)));
  return !paths.length || !paths.every((path) => TMP.some((tmp) => path.startsWith(tmp)));
}

function editsInPlace(words: string[]): boolean {
  let name = words.length ? basename(words[0]) : "";
  if (name === "gsed") name = "sed";
  if (!SCRIPT.has(name)) return false;
  const args = words.slice(1);
  const options = args.filter(
    (a) => !(name === "perl" && ["-M", "-m", "-I"].some((p) => a.startsWith(p))),
  );
  return options.some((a) => INPLACE.test(a)) && editsOutsideTmp(name, args);
}

export function check(command: string): Decision | null {
  return commands(command).some(editsInPlace) ? { decision: "deny", reason: REASON } : null;
}

if (import.meta.main) run((_, input) => report(check(input())));
