// Bob's check-in: gathers the signals itself and decides whether a check-in reaches Bob.
//
//   checkin.ts prompt <flags> < {"prompt": "...", "session": "..."}
//   checkin.ts stop <flags>   < {"session": "...", "commands": ["...", ...] | null}
//
// Flags: --state <file> outside any git repo, --calendar <name> (repeatable), --ledger-dir <dir> of
// the YYYY-MM-DD.json block ledgers, --extra NAME=COMMAND (repeatable, a shell command whose output
// lines are diffed), and --repos-root <dir> (repeatable, the circle's repos; only sessions under one
// count for block flags).
//
// Prompt mode takes only the prompts Nik wrote; the caller drops the ones its harness injects. The
// prompt `Bob check-in` is a check-in, and any other prompt records the time of Nik's last message
// and gives {}. A check-in gives {"drop": true} while Nik wrote within the quiet time and no
// meeting starts before the next run or ended since the last run, and again when nothing changed
// since the last run and no flag is raised. Otherwise it gives {"context": ...}: checkin.md and the
// digest, which the CLI prints as plain text.
//
// Stop mode takes the Bash commands of the turn that answered the last prompt, or null when that
// prompt was no check-in. When the check-in raised a block flag for this session and no `ical add`
// or `ical update` ran, it gives {"block": ...}, once, which the CLI turns into exit 2.
//
// The CLI waits for its signal commands to end or time out; glue that must return at once exits
// after its write.
//
// Signals: Rex panes and the state their agent reports, `lager status --json`, today's events in
// every calendar, the day's block ledger, and every extra command. Each signal is a set of lines;
// news is every line added or removed since the last run (a merged PR is a line gone from the open
// list). A signal seen for the first time is stored without news. A checkout has one line for its
// branch and one while it is dirty, so a moving count of changed files is no news.
//
// Flags:
// - meeting: a timed, accepted or open event that is not Bob's block starts before the next run.
// - meeting-ended: such an event ended since the last run, so the news Bob held during it reaches
//   him. While one runs, the digest says until when.
// - block-ended: a ledger block ended since the last run while a circle session works and no block
//   covers now. Its work probably still runs.
// - no-block: a circle session works while no ledger block covers now and none ended since the
//   last run. Raised only when a session joins that uncovered set, so a block Bob declined does not
//   come back every run.
// A circle session is a pane whose agent Rex reports `working` and whose cwd lies under a repos
// root; Bob's own pane ($REX_BLOCK) never counts. A block that ends within two minutes no longer
// covers now, so a block stretched to this run counts as ended. block-ended and no-block are the
// block flags stop mode checks.
//
// Fail open: a signal that errs or times out becomes one digest line and keeps its last state. A
// new error passes the check-in like news; the same error on the next run does not. A crash on a
// check-in still hands Bob checkin.md with a `hook failed` line.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join, parse, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  blockFlags,
  type Event,
  eventLine,
  type Flag,
  hhmm,
  INTERVAL_MS,
  isoLocal,
  meetingEnded,
  meetings,
  meetingSoon,
  type Pane,
  parseTime,
  type Span,
} from "./lib/checkin-flags.ts";
import {
  calendar,
  checkouts,
  errorText,
  extra,
  gather,
  ledger,
  rexPanes,
  SIGNAL_TIMEOUT_MS,
} from "./lib/checkin-signals.ts";
import { block, type Main, run } from "./lib/cli.ts";
import { expandUser } from "./lib/shell.ts";

export const CHECKIN = "Bob check-in";
const QUIET_MS = 30 * 60_000;
const MAX_CONTEXT = 6000;
const PROCEDURE = new URL("../home/.agents/skills/nbr-bob/checkin.md", import.meta.url);
const ICAL_WRITE = /\bical\s+(add|update)\b/u;
const DROP = { drop: true };

export type Options = {
  state: string;
  calendar: string[];
  ledgerDir: string;
  extra: string[];
  reposRoot: string[];
  timeoutMs?: number;
};
type State = Record<string, any>;
type Result = Record<string, unknown>;
type Commands = string[] | null | (() => string[] | null);

const isObject = (value: unknown): value is Record<string, any> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const cpLength = (text: string) => Array.from(text).length;

export function loadState(path: string): State {
  try {
    const state = JSON.parse(readFileSync(path, "utf8"));
    return isObject(state) ? state : {};
  } catch {
    return {};
  }
}

export function saveState(path: string, state: State): void {
  const { dir, name } = parse(path);
  mkdirSync(dir || ".", { recursive: true });
  const tmp = join(dir, `${name}.tmp`);
  writeFileSync(tmp, JSON.stringify(state, null, 1));
  renameSync(tmp, path);
}

const procedure = () => (existsSync(PROCEDURE) ? readFileSync(PROCEDURE, "utf8") : "");

function resolvePath(path: string): string {
  const full = resolve(expandUser(path));
  try {
    return realpathSync(full);
  } catch {
    return full;
  }
}

export async function checkin(
  options: Options,
  session: unknown,
  state: State,
  t: Date,
): Promise<Result> {
  const timeout = options.timeoutMs ?? SIGNAL_TIMEOUT_MS;
  const lastRun = state.last_run ? parseTime(state.last_run) : new Date(t.getTime() - INTERVAL_MS);
  let data = new Map<string, [unknown, string | null]>();
  let jobs = new Map<string, () => unknown>([
    ["calendar", () => calendar(options.calendar, t, timeout)],
  ]);
  if (state.last_nik && t.getTime() - parseTime(state.last_nik).getTime() < QUIET_MS) {
    data = await gather(jobs, timeout + 2000);
    const [found, error] = data.get("calendar")!;
    const events = found as Event[];
    if (
      error === null &&
      !meetingSoon(t, events).length &&
      !meetingEnded(t, lastRun, events).length
    ) {
      return DROP;
    }
    jobs = new Map();
  }
  jobs.set("sessions", () => rexPanes());
  jobs.set("checkouts", () => checkouts(timeout));
  jobs.set("ledger", () => ledger(options.ledgerDir, t));
  const extras = options.extra.map((item) => {
    const at = item.indexOf("=");
    return at < 0 ? [item, ""] : [item.slice(0, at), item.slice(at + 1)];
  });
  for (const [name, command] of extras) jobs.set(name, () => extra(command, timeout));
  for (const [name, result] of await gather(jobs, timeout + 2000)) data.set(name, result);

  const events = data.get("calendar")![0] as Event[] | null;
  const spans = data.get("ledger")![0] as Span[] | null;
  const panes = data.get("sessions")![0] as Map<string, Pane> | null;
  const views = new Map<string, string[] | null>([
    [
      "sessions",
      panes === null
        ? null
        : [...panes].map(([bid, p]) => `${p.name} (${bid.slice(-6)}): ${p.state}`),
    ],
    ["checkouts", data.get("checkouts")![0] as string[] | null],
    ["calendar", events === null ? null : meetings(events).map(eventLine)],
  ]);
  for (const [name] of extras) views.set(name, data.get(name)![0] as string[] | null);

  const oldViews: Record<string, string[]> = state.views ?? {};
  const news: [string, string][] = [];
  for (const [name, lines] of views) {
    if (lines !== null && Object.hasOwn(oldViews, name)) {
      const prev = new Set(oldViews[name]);
      const cur = new Set(lines);
      for (const line of lines) if (!prev.has(line)) news.push([name, `${name}: + ${line}`]);
      for (const line of oldViews[name])
        if (!cur.has(line)) news.push([name, `${name}: - ${line}`]);
    }
  }
  const errors = [...data]
    .filter(([, [, error]]) => error)
    .map(([name, [, error]]) => `${name}: ${error}`);
  const oldErrors: string[] = state.errors ?? [];
  const newErrors = errors.filter((e) => !oldErrors.includes(e));

  const raised: Flag[] = meetingSoon(t, events ?? []).map((e) => [
    "meeting",
    `${hhmm(parseTime(e.start_date))} ${e.title} starts before the next run`,
  ]);
  for (const e of meetingEnded(t, lastRun, events ?? [])) {
    raised.push([
      "meeting-ended",
      `${e.title} ended ${hhmm(parseTime(e.end_date))}; tell Nik what waited`,
    ]);
  }
  const running = meetings(events ?? []).filter(
    (e) =>
      parseTime(e.start_date).getTime() <= t.getTime() &&
      t.getTime() < parseTime(e.end_date).getTime(),
  );
  const roots = options.reposRoot.map(resolvePath);
  const [workFlags, uncovered] = blockFlags(t, lastRun, spans, panes, roots, state.uncovered ?? []);
  state.uncovered = uncovered;
  raised.push(...workFlags);

  const nextViews: Record<string, string[] | null> = {};
  for (const [name, lines] of views) {
    if (lines !== null || Object.hasOwn(oldViews, name))
      nextViews[name] = lines ?? oldViews[name] ?? null;
  }
  state.views = nextViews;
  state.errors = errors;
  state.last_run = isoLocal(t);
  state.pending = workFlags.length
    ? { session_id: session ?? null, flags: workFlags.map(([name]) => name) }
    : null;
  if (!news.length && !raised.length && !newErrors.length) return DROP;

  const head = [
    procedure(),
    `Check-in digest, ${hhmm(t)}, next run about ${hhmm(new Date(t.getTime() + INTERVAL_MS))}.`,
  ];
  head.push(...running.map((e) => `${e.title} runs until ${hhmm(parseTime(e.end_date))}.`));
  if (raised.length)
    head.push("Flags:", ...raised.map(([name, message]) => `- ${name}: ${message}`));
  if (errors.length) head.push("Signals that failed:", ...errors.map((e) => `- ${e}`));
  let text = head.join("\n");
  if (news.length) {
    let room = MAX_CONTEXT - cpLength(text) - 160;
    const shown: string[] = [];
    for (const [, line] of news) {
      if (cpLength(line) + 1 > room) break;
      shown.push(line);
      room -= cpLength(line) + 1;
    }
    const cut = new Map<string, number>();
    for (const [name] of news.slice(shown.length)) cut.set(name, (cut.get(name) ?? 0) + 1);
    if (cut.size) {
      const total = [...cut.values()].reduce((a, b) => a + b, 0);
      const counts = [...cut]
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => `${name} ${count}`);
      shown.push(`…and ${total} more: ${counts.join(", ")}`);
    }
    text += "\nNews since the last check-in:\n" + shown.join("\n");
  }
  return { context: Array.from(text).slice(0, MAX_CONTEXT).join("") };
}

export async function promptMode(
  options: Options,
  input: unknown,
  t = new Date(),
): Promise<Result> {
  if (!isObject(input)) throw new TypeError("the input is no JSON object");
  const prompt = String(input.prompt || "").trim();
  const state = loadState(options.state);
  let result: Result = {};
  if (prompt === CHECKIN) result = await checkin(options, input.session, state, t);
  else {
    state.last_nik = isoLocal(t);
    if ((state.pending?.session_id ?? null) === (input.session ?? null)) state.pending = null;
  }
  saveState(options.state, state);
  return result;
}

export function stopMode(
  options: Options,
  input: { session?: unknown; commands?: Commands },
): Result {
  if (!isObject(input)) throw new TypeError("the input is no JSON object");
  const state = loadState(options.state);
  const pending = state.pending;
  if (!pending || (pending.session_id ?? null) !== (input.session ?? null)) return {};
  state.pending = null;
  saveState(options.state, state);
  const commands =
    typeof input.commands === "function" ? input.commands() : (input.commands ?? null);
  if (commands === null || commands.some((command) => ICAL_WRITE.test(command))) return {};
  return {
    block:
      `The check-in digest raised ${pending.flags.join(" and ")}, and no \`ical add\` or \`ical update\` ran. ` +
      "Bring the time blocks in line with the digest's sessions and ledger, then finish the check-in.",
  };
}

function parseOptions(args: string[]): Options {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      state: { type: "string" },
      calendar: { type: "string", multiple: true },
      "ledger-dir": { type: "string" },
      extra: { type: "string", multiple: true },
      "repos-root": { type: "string", multiple: true },
    },
  });
  if (positionals.length !== 1 || !["prompt", "stop"].includes(positionals[0])) {
    throw new Error(
      "usage: checkin.ts prompt|stop --state <file> --calendar <name>... --ledger-dir <dir>",
    );
  }
  if (!values.state || !values.calendar?.length || !values["ledger-dir"]) {
    throw new Error("the following arguments are required: --state, --calendar, --ledger-dir");
  }
  return {
    state: values.state,
    calendar: values.calendar,
    ledgerDir: values["ledger-dir"],
    extra: values.extra ?? [],
    reposRoot: values["repos-root"] ?? [],
  };
}

// The result of one run: args are the mode and the flags, input() the parsed input of that mode.
// An error goes to stderr and gives {}, except on a check-in, which still hands Bob checkin.md.
export async function respond(args: string[], input: () => unknown): Promise<Result> {
  const mode = args[0] === "stop" ? "stop" : "prompt";
  let payload: unknown = null;
  try {
    const options = parseOptions(args);
    payload = input();
    return mode === "prompt"
      ? await promptMode(options, payload)
      : stopMode(options, payload as object);
  } catch (error) {
    console.error(errorText(error));
    if (payload === null) {
      try {
        payload = input();
      } catch {
        payload = {};
      }
    }
    const prompt =
      isObject(payload) && typeof payload.prompt === "string" ? payload.prompt.trim() : "";
    return mode === "prompt" && prompt === CHECKIN
      ? { context: `${procedure()}\nhook failed: ${errorText(error)}` }
      : {};
  }
}

// Context goes to stdout, a block to stderr with exit 2, and a drop prints nothing.
export const main: Main = async (args, input) => {
  const result = await respond(args, () => JSON.parse(input()));
  if (typeof result.block === "string") return block(result.block);
  if (typeof result.context === "string") console.log(result.context);
  return 0;
};

if (import.meta.main) run(main);
