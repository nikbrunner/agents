// Asks a model whether a reply, read as a whole, keeps to its big rocks, by the "Big rocks first"
// section of nbr-voice's conversation guide, its examples included. The caller decides which model
// answers.
//
//   big-rocks.ts --judge "<command>" < {"prompt": "...", "reply": "..."}
//
// The judge command reads the question on stdin and prints the model's answer. A verdict against
// the reply prints an advisory finding on stderr, one line in the shape of the other voice checks.
// A reply that passes, a missing or failing judge, a judge slower than TIMEOUT_MS and an unreadable
// answer print nothing. The exit code is 0 either way, since the finding is advisory.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { run } from "./lib/cli.ts";
import { runCommand } from "./lib/process.ts";
import { type Finding, mask, snippet, units } from "./lib/voice.ts";

const GUIDE = new URL(
  "../home/.agents/skills/nbr-voice/references/conversation.md",
  import.meta.url,
);
export const TIMEOUT_MS = 20_000;

// The judge the harness glue uses. Hooks off, so the judge's own Stop never runs a big-rocks hook
// again. It runs in the temp dir, so no project's CLAUDE.md or settings load into it.
export const JUDGE = [
  "claude",
  "-p",
  "--model",
  "sonnet",
  "--settings",
  '{"disableAllHooks": true}',
  "--no-session-persistence",
];
export const askClaude = (question: string): Promise<string> =>
  runCommand(JUDGE, TIMEOUT_MS, question, tmpdir());

// The reason that sends a reply back to the agent for one rewrite.
export const sendBack = (use: string): string =>
  `Big rocks first (nbr-voice): ${use.replace(/\.?$/, ".")} Rewrite the reply top-down from its` +
  " big rocks, leave out what the prompt did not ask for, and send it again.";

export function rule(guide = readFileSync(GUIDE, "utf8")): string {
  const start = guide.indexOf("## Big rocks first");
  if (start < 0) throw new Error("conversation.md has no Big rocks first section");
  const end = guide.indexOf("\n## ", start + 1);
  return guide.slice(start, end < 0 ? undefined : end).trim();
}

export function question(prompt: string, reply: string, text = rule()): string {
  return [
    "Below are a writing rule, a prompt and the reply to it. Read the whole reply, top to bottom,",
    "and judge one thing: whether it keeps to its big rocks the way the rule describes.",
    "",
    text,
    "",
    "<prompt>",
    prompt,
    "</prompt>",
    "",
    "<reply>",
    reply,
    "</reply>",
    "",
    "A reply keeps to its big rocks when, read as a whole, it runs top-down: the most important",
    "point comes first, what follows matters less the further down it sits, and it stops once the",
    "reader has the point. It gets there in plain, short sentences, and the details the prompt did",
    "not ask for stay out, for the reader to ask about. Check it with the rule's cut test, paragraph",
    "by paragraph. It fails when, read as a whole, it clearly breaks that:",
    "- the main point sits in the middle or at the end, behind context, the steps of the work or",
    "  detail",
    "- it piles up pebbles and sand the prompt did not ask for: every option, caveat, edge case or",
    "  finding, where one answer would do",
    "- it is padded: it says a thing twice, or takes a paragraph for what a sentence carries",
    "- it assumes context the reader does not have: a topic with no line on what it is about, or a",
    "  name (a file, a rule, a term, an earlier decision) the reply leans on without a few words that",
    "  say what it is. Names the prompt itself uses are known to the reader.",
    'A short reaction ("You\'re right."), the wording of the first sentence on its own, length when',
    'the prompt says "explain", "why" or "teach me", a shape a skill prescribes such as a review',
    "report or a gate, a draft the reply carries, tone and style never decide the verdict. A reply",
    "that shows a commit message and asks whether to commit is such a gate and passes. Fail only",
    "a reply you would clearly reorder or cut by half. When unsure, pass.",
    "",
    "Answer with JSON only, in this order:",
    '{"main_point": "<the reply\'s main point in a few words; the prompt is not part of the reply>",',
    '"where": "<first, middle or end of the reply>", "ok": true},',
    'or {"main_point": "...", "where": "...", "ok": false, "reason": "<one sentence: what the',
    'reply should lead with and what it should leave out>"}. Write any double quote inside a value',
    "as a single quote.",
  ].join("\n");
}

type Verdict = { ok: true } | { ok: false; reason: string };

function read(json: string): Verdict | null {
  try {
    const parsed = JSON.parse(json);
    if (parsed.ok === true) return { ok: true };
    if (parsed.ok === false && typeof parsed.reason === "string" && parsed.reason.trim()) {
      return { ok: false, reason: parsed.reason.trim() };
    }
  } catch {
    // not JSON
  }
  return null;
}

// The judge model sometimes answers, corrects itself in prose and answers again. The last
// readable object is its final word then.
export function verdict(answer: string): Verdict | null {
  const json = answer.match(/\{[\s\S]*\}/);
  if (!json) return null;
  const whole = read(json[0]);
  if (whole) return whole;
  for (const object of (answer.match(/\{[^{}]*\}/g) ?? []).reverse()) {
    const found = read(object);
    if (found) return found;
  }
  return null;
}

// What one judged reply came to: each judge's verdict, error for one that failed or answered
// unreadably, and whether the reply goes back.
export type Judged = {
  verdicts: ("pass" | "fail" | "error")[];
  sent_back: boolean;
  reason?: string;
};

// Every judged reply, one JSON line each, so the rate of sends-back can be read over time. The
// file is git-ignored: reasons quote replies, and the repo is public.
export const LOG = new URL("../logs/big-rocks.jsonl", import.meta.url);

export function writeLog(entry: Judged & { model: string | null }, path = LOG): void {
  mkdirSync(new URL(".", path), { recursive: true });
  const line = { time: new Date().toISOString(), repo: basename(process.cwd()), ...entry };
  appendFileSync(path, JSON.stringify(line) + "\n");
}

// Two judges run side by side, and the reply goes back only when both fail it: a wall fails every
// run, while a borderline reply fails one run in a few by chance.
export async function judge(
  prompt: string,
  reply: string,
  ask: (question: string) => Promise<string>,
  record: (judged: Judged) => void = () => {},
): Promise<Finding | null> {
  if (!reply.trim()) return null;
  const q = question(prompt, reply);
  const results = await Promise.all(
    [0, 1].map(() =>
      ask(q).then(
        (answer) => verdict(answer),
        () => null,
      ),
    ),
  );
  const fails = results.filter((r): r is { ok: false; reason: string } => r?.ok === false);
  const sentBack = fails.length === results.length;
  record({
    verdicts: results.map((r) => (r === null ? "error" : r.ok ? "pass" : "fail")),
    sent_back: sentBack,
    ...(fails[0] ? { reason: fails[0].reason } : {}),
  });
  if (!sentBack) return null;
  const opening = units(mask(reply))[0]?.[1] ?? reply;
  return {
    severity: "advisory",
    rule: "big rocks first",
    line: 1,
    match: snippet(opening),
    use: fails[0].reason,
  };
}

async function main(args: string[], input: () => string): Promise<number> {
  const { values } = parseArgs({ args, options: { judge: { type: "string" } } });
  const command = values.judge;
  if (!command) {
    throw new Error('usage: big-rocks.ts --judge "<command>" < {"prompt": ..., "reply": ...}');
  }
  const { prompt = "", reply = "" } = JSON.parse(input());
  const finding = await judge(prompt, reply, (q) =>
    runCommand(["sh", "-c", command], TIMEOUT_MS, q),
  );
  if (finding)
    console.error(
      `-:${finding.line}: ${finding.severity}: ${finding.rule}: "${finding.match}" → ${finding.use}`,
    );
  return 0;
}

if (import.meta.main) run(main);
