// Finds ticket keys and PR or issue numbers that a reply names bare, without their title.
//
//   ticket-titles.ts [--projects <file>] [--field last_assistant_message] < reply
//
// A finding blocks: the reason goes to stderr and the exit code is 2. A key or `#123` counts as titled
// when a space and a title follow it ("PROJ-42 Add search", "shop-web #32 (corner radius)") or
// when it sits in a link whose text carries the title. A number also counts as titled when a
// conventional-commit title follows it ("lazyjira #43 chore(main): release 0.15.1"). Once the reply
// has titled a key or number, its later mentions count as titled too. Code spans, code blocks and
// URLs are not checked. Project keys come from the projects file, one per line;
// without it only `#123` numbers are checked.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { block, run } from "./lib/cli.ts";
import { escape } from "./lib/regex.ts";

const PROJECTS = join(homedir(), ".config/agents/ticket-projects");
const NUMBER = /(?<![\p{L}\p{N}_/.\[&#-])#\p{Nd}+(?![\p{L}\p{N}_-])/gu;
const TITLED = /\s+[A-Z`\[("“]|,\s*["“]|:\s+[A-Z]/uy;
const COMMIT_TITLED = /\s+[a-z]+(?:\([^)\n]*\))?!?:\s/uy;

export function loadProjects(file = PROJECTS): string[] {
  try {
    return readFileSync(file, "utf8")
      .split(/\r\n|\r|\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

const matchesAt = (pattern: RegExp, text: string, pos: number) => {
  pattern.lastIndex = pos;
  return pattern.test(text);
};

export function bareKeys(text: string, projects: string[]): string[] {
  text = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/https?:\/\/\S+/gu, " ");
  const found: string[] = [];
  const titled = new Set<string>();
  const check = (key: string, hasTitle: boolean) => {
    if (hasTitle) titled.add(key);
    else if (!titled.has(key)) found.push(key);
  };
  if (projects.length) {
    const alternatives = projects.map(escape).join("|");
    const key = new RegExp(
      `(?<![\\p{L}\\p{N}_/.\\[-])(?:${alternatives})-\\p{Nd}+(?![\\p{L}\\p{N}_-])`,
      "gu",
    );
    for (const match of text.matchAll(key)) {
      check(match[0], matchesAt(TITLED, text, match.index + match[0].length));
    }
  }
  for (const match of text.matchAll(NUMBER)) {
    const end = match.index + match[0].length;
    check(match[0], matchesAt(TITLED, text, end) || matchesAt(COMMIT_TITLED, text, end));
  }
  return [...new Set(found)].sort();
}

export function reason(keys: string[]): string {
  return (
    "Bare ticket key or PR/issue number in the reply: " +
    keys.join(", ") +
    '. Give each its title, e.g. "PROJ-42 Add search" or "shop-web #32 Components follow' +
    ' the global corner radius", and send the reply again.'
  );
}

function main(args: string[], input: () => string): number {
  const { values } = parseArgs({ args, options: { projects: { type: "string" } } });
  const keys = bareKeys(input(), loadProjects(values.projects));
  return keys.length ? block(reason(keys)) : 0;
}

if (import.meta.main) run(main);
