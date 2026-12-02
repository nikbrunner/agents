// The shared ground of the voice checks: masking, paragraphs and sentences, fragments, the ignore
// list, and the CLI every voice check runs.
//
//   <check>.ts [files] [--scope reply|document|procedure]... [--path <file>] [--fragments] [--json] [--rules <rules.ts>]
//
// Text comes from stdin, from one field of a JSON payload on stdin (--field and --skip-if, as in
// lib/cli.ts), or from file paths. Each check runs for the active scopes (--scope,
// repeatable, default document). Code, URLs, paths, front matter and table rules are masked before
// any match. With --fragments, stdin is a JSON list of strings just written into --path: the whole
// file is linted, so code fences keep their context, and only findings inside those strings are
// reported. A hard finding blocks: reason() goes to stderr and the exit code is 2. Advisory
// findings alone go to stderr one per line with exit 0, which a hook never shows. --json prints
// every finding on stdout instead of those lines.
import { existsSync, readFileSync } from "node:fs";
import { basename, normalize, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import defaultRules from "../../home/.agents/skills/nbr-voice/references/rules.ts";
import { block, type Main } from "./cli.ts";
import { escape } from "./regex.ts";
import { splitLines, splitWords } from "./text.ts";

export const SCOPES = ["reply", "document", "procedure"];
const KEPT_FENCES = ["markdown", "md"];

export type Rules = typeof defaultRules;
export type Scoped = { severity?: string; scope?: string[]; weak?: boolean };
export type Raw = { entry: Scoped; name: string; pos: number; match: string; use: string };
export type Check = (
  masked: string,
  rules: Rules,
  scopes: Set<string>,
  keep: (pos: number) => boolean,
) => Raw[];
export type Finding = { severity: string; rule: string; line: number; match: string; use: string };

const blank = (text: string) => text.replace(/[^\n]/g, " ");

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})\s*([\p{L}\p{N}_+-]*)/u;

function maskFences(text: string): string {
  const out: string[] = [];
  const stack: [string, boolean][] = [];
  const kept = () => stack.every(([, keep]) => keep);
  for (const line of splitLines(text, true)) {
    if (stack.length) {
      const fence = stack.at(-1)![0];
      const close = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`, "u");
      if (close.test(line)) {
        stack.pop();
        out.push(blank(line));
        continue;
      }
    }
    const opening = FENCE_OPEN.exec(line);
    if (opening && kept()) {
      stack.push([opening[1], KEPT_FENCES.includes(opening[2].toLowerCase())]);
      out.push(blank(line));
      continue;
    }
    out.push(kept() ? line : blank(line));
  }
  return out.join("");
}

const FRONT_MATTER = /^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/u;
const MASKS = [
  // inline code, which may wrap a single line but never cross a blank line
  /``(?:[^\n]|\n(?![ \t]*\n))*?``|`(?:[^`\n]|\n(?![ \t]*\n))+?`/gu,
  /\]\([^)\n]*\)/gu, // link targets
  /^\s*\[[^\]\n]+\]:\s*\S+[^\n]*$/gmu, // reference link definitions
  /https?:\/\/\S+|<[a-z]+:[^>\s]+>/gu, // URLs
  /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/gmu, // table separators
  /^\s*([-*_])(?:\s*\1){2,}\s*$/gmu, // horizontal rules
  /(?<=\|)\s*[—–-]\s*(?=\|)/gu, // dash-only table cells
  /\p{Nd}\s?[—–-]\s?\p{Nd}/gu, // numeric ranges
];
const SLASH_TOKEN = /(?<!\S)\S*\/\S*/gu;
// A path starts with /, ~, ./ or ../, or holds a file extension; and/or stays prose.
const PATH_LIKE = /^(?:[(["'<]*(?:~|\.{0,2}\/)|.*\/[^/]*\.[\p{L}\p{N}_])/u;

// Blanks everything that is not prose, keeping offsets and line numbers.
export function mask(text: string): string {
  text = text.replaceAll("’", "'").replaceAll("‘", "'");
  const front = FRONT_MATTER.exec(text);
  if (front) text = blank(front[0]) + text.slice(front[0].length);
  text = maskFences(text);
  for (const pattern of MASKS) text = text.replace(pattern, (match) => blank(match));
  return text.replace(SLASH_TOKEN, (match) => (PATH_LIKE.test(match) ? blank(match) : match));
}

export const applies = (entry: Scoped, scopes: Set<string>): boolean =>
  (entry.scope ?? SCOPES).some((scope) => scopes.has(scope));

const MARKER = /^(?:#{1,6}\s|[-*+]\s|\p{Nd}+[.)]\s|>|\|)/u;
const MARKER_PREFIX = /^(?:#{1,6}|[-*+]|\p{Nd}+[.)]|>)\s*/u;

// Paragraphs, list items and headings, as [offset, text]; table rows are skipped.
export function units(text: string): [number, string][] {
  const found: [number, string][] = [];
  let buf: string[] = [];
  let start = 0;
  let pos = 0;
  for (const line of splitLines(text, true)) {
    const stripped = line.trim();
    if ((!stripped || MARKER.test(stripped)) && buf.length) {
      found.push([start, buf.join(" ")]);
      buf = [];
    }
    if (stripped && !stripped.startsWith("|")) {
      if (!buf.length) start = pos + line.length - line.trimStart().length;
      buf.push(stripped.replace(MARKER_PREFIX, ""));
    }
    pos += line.length;
  }
  if (buf.length) found.push([start, buf.join(" ")]);
  return found;
}

const SENTENCE_BREAK = /(?<=[.!?])\s+(?=["'(\[*_]*[A-Z0-9])/u;
const WORD = /[A-Za-z0-9][\p{L}\p{N}_'-]*/gu;

export const sentences = (unit: string): string[] =>
  unit.split(SENTENCE_BREAK).filter((s) => s.trim());
export const wordsIn = (sentence: string): string[] => sentence.match(WORD) ?? [];

export function snippet(sentence: string, count = 6): string {
  const words = splitWords(sentence);
  return words.slice(0, count).join(" ") + (words.length > count ? " …" : "");
}

export function lint(
  text: string,
  checks: Check[],
  rules: Rules,
  scopes: string[],
  spans?: [number, number][],
): Finding[] {
  const masked = mask(text);
  const keep = (pos: number) => !spans || spans.some(([a, b]) => a <= pos && pos < b);
  const raw = checks.flatMap((check) => check(masked, rules, new Set(scopes), keep));
  const findings = raw.map(({ entry, name, pos, match, use }) => {
    match = splitWords(match).join(" ") || match;
    const chars = Array.from(match);
    return {
      severity: entry.severity ?? "hard",
      rule: name,
      line: masked.slice(0, pos).split("\n").length,
      match: chars.length <= 60 ? match : chars.slice(0, 60).join("").trimEnd() + " …",
      use,
    };
  });
  const rank = (f: Finding) => (f.severity === "hard" ? 0 : 1);
  return findings.sort((a, b) => a.line - b.line || rank(a) - rank(b));
}

// Spans of the fragments in text, and the fragments to lint on their own: those not found, and
// short ones found more than once, which would report text the writer did not touch.
export function fragmentSpans(text: string, fragments: string[]): [[number, number][], string[]] {
  const spans: [number, number][] = [];
  const alone: string[] = [];
  for (const fragment of fragments) {
    const found: [number, number][] = [];
    let start = fragment ? text.indexOf(fragment) : -1;
    while (start >= 0) {
      found.push([start, start + fragment.length]);
      start = text.indexOf(fragment, start + fragment.length);
    }
    if (!found.length || (found.length > 1 && Array.from(fragment).length < 20))
      alone.push(fragment);
    else spans.push(...found);
  }
  return [spans, alone];
}

// Lints the file at path for the strings just written into it, as --fragments does.
export function lintFragments(
  path: string,
  fragments: string[],
  checks: Check[],
  rules: Rules,
  scopes: string[],
): Finding[] {
  const text = existsSync(path) ? readFileSync(path, "utf8") : "";
  const [spans, alone] = fragmentSpans(text, fragments);
  const found = spans.length ? lint(text, checks, rules, scopes, spans) : [];
  for (const fragment of alone) found.push(...lint(fragment, checks, rules, scopes));
  return found;
}

const PROCEDURE_FILES = ["SKILL.md", "AGENTS.md", "CLAUDE.md", "HOW_TO_TEST.md"];

// The scopes for a written file, or null when it goes unchecked: anything but Markdown, and the
// ignore list. Agent instructions add procedure: the files above and anything under a skills/
// folder.
export function documentScopes(path: string, rules: Rules = defaultRules): string[] | null {
  if (!/\.mdx?$/.test(path) || ignored(path, rules.ignore?.paths ?? [])) return null;
  const parts = normalize(path).split(sep);
  const procedure =
    PROCEDURE_FILES.includes(parts.at(-1)!) || parts.slice(0, -1).includes("skills");
  return procedure ? ["document", "procedure"] : ["document"];
}

// The reason to block on for the strings just written into the file at path, or null. Only hard
// findings count, since a moved or copied file counts as written in full.
export async function documentReason(
  path: string,
  fragments: string[],
  checks: Check[],
): Promise<string | null> {
  const rules = await loadRules();
  const scopes = documentScopes(path, rules);
  fragments = fragments.filter((text) => text.trim());
  if (!scopes || !fragments.length) return null;
  const found = lintFragments(path, fragments, checks, rules, scopes);
  return reason(
    found.map((f) => ({ file: basename(path), ...f })),
    scopes,
  );
}

function fnmatch(name: string, pattern: string): boolean {
  let source = "";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    const end = char === "[" ? pattern.indexOf("]", i + (pattern[i + 1] === "!" ? 3 : 2)) : -1;
    if (char === "*") source += "[\\s\\S]*";
    else if (char === "?") source += "[\\s\\S]";
    else if (end > 0) {
      const body = pattern.slice(i + 1, end).replaceAll("\\", "\\\\");
      source += `[${body.startsWith("!") ? "^" + body.slice(1) : body}]`;
      i = end;
    } else source += escape(char);
  }
  return new RegExp(`^(?:${source})$`, "u").test(name);
}

export function ignored(path: string, globs: string[]): boolean {
  const full = resolve(path);
  return globs.some((glob) => fnmatch(full, glob) || fnmatch(basename(full), glob));
}

export async function loadRules(path?: string): Promise<Rules> {
  return path ? (await import(pathToFileURL(resolve(path)).href)).default : defaultRules;
}

function listed(findings: string[], limit = 10): string {
  const text = findings.slice(0, limit).join("; ");
  return findings.length > limit ? `${text}; and ${findings.length - limit} more` : text;
}

// The reason to block on, or null without a hard finding. A reply lists each finding as the
// reply's Stop hook always has, with the advisory ones riding along. Any other text names the file
// and line of each hard finding only, since a moved or copied file counts as written in full.
export function reason(findings: (Finding & { file?: string })[], scopes: string[]): string | null {
  const reply = scopes.includes("reply");
  const item = (f: Finding & { file?: string }) =>
    reply
      ? `${f.match} → ${f.use}`
      : `${f.file && f.file !== "-" ? `${f.file} ` : ""}line ${f.line}: "${f.match}" → ${f.use}`;
  const hard = findings.filter((f) => f.severity === "hard").map(item);
  const advisory = reply ? findings.filter((f) => f.severity !== "hard").map(item) : [];
  if (!hard.length) return null;
  const text =
    `Voice findings in the ${reply ? "reply" : "text"} (nbr-voice): ${listed(hard)}.` +
    (reply
      ? " Rewrite those sentences in plain words and send the reply again."
      : " Fix them with a follow-up edit.") +
    " A phrase you discuss rather than use goes in backticks.";
  return advisory.length
    ? `${text} Also worth a look while you rewrite: ${listed(advisory)}.`
    : text;
}

export function voiceMain(checks: Check[]): Main {
  return async (args, input) => {
    const { values, positionals: files } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        rules: { type: "string" },
        scope: { type: "string", multiple: true },
        path: { type: "string" },
        fragments: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
      },
    });
    const bad = values.scope?.find((scope) => !SCOPES.includes(scope));
    if (bad) throw new Error(`--scope: invalid choice '${bad}' (choose from ${SCOPES.join(", ")})`);
    if (values.fragments && !values.path) throw new Error("--fragments needs --path");
    const rules = await loadRules(values.rules);
    const scopes = values.scope ?? ["document"];
    const skip = (path: string) => ignored(path, rules.ignore?.paths ?? []);
    const results: (Finding & { file: string })[] = [];
    const add = (file: string, found: Finding[]) =>
      results.push(...found.map((f) => ({ file, ...f })));
    if (values.fragments && values.path) {
      if (!skip(values.path))
        add(values.path, lintFragments(values.path, JSON.parse(input()), checks, rules, scopes));
    } else if (files.length) {
      for (const path of files)
        if (!skip(path)) add(path, lint(readFileSync(path, "utf8"), checks, rules, scopes));
    } else if (!(values.path && skip(values.path))) {
      add(values.path ?? "-", lint(input(), checks, rules, scopes));
    }
    const why = reason(results, scopes);
    if (values.json) console.log(JSON.stringify(results, null, 1));
    else if (!why)
      for (const f of results)
        console.error(`${f.file}:${f.line}: ${f.severity}: ${f.rule}: "${f.match}" → ${f.use}`);
    return why ? block(why) : 0;
  };
}
