// The check-in's signals: Rex panes, checkouts, calendar events, the block ledger and extra
// commands. Each one runs its own commands with a timeout; gather runs them side by side and turns
// a failure into an error line.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Event, type Pane, parseTime, type Span, today } from "./checkin-flags.ts";
import { runCommand } from "./process.ts";
import { expandUser } from "./shell.ts";
import { splitLines, splitWords } from "./text.ts";

export const SIGNAL_TIMEOUT_MS = 20_000;

type Json = any;

export const errorText = (error: unknown): string =>
  ((error instanceof Error ? error.message || error.name : String(error)) || "Error").slice(0, 200);

export async function rexPanes(): Promise<Map<string, Pane>> {
  const own = process.env.REX_BLOCK;
  const rex = async (args: string[]): Promise<Json> =>
    JSON.parse(await runCommand(["rex", ...args], 5000));
  const panes = new Map<string, Pane>();
  for (const session of (await rex(["ls", "--json"])).sessions) {
    const sid = session.session_id;
    for (const block of (await rex(["block", "ls", "-s", sid, "--json"])).blocks) {
      const bid = block.block_id;
      if (bid === own) continue;
      const status = await rex(["block", "call", "-s", sid, "-b", bid, "program_status"]);
      const records = status.records.filter((r: Json) => !("id" in r));
      if (!records.length) continue;
      const state = "state" in records[0] ? records[0].state : "?";
      let cwd = "";
      if (state === "working") {
        const process = await rex(["block", "call", "-s", sid, "-b", bid, "process"]);
        const foreground = process.foreground || {};
        cwd = "cwd" in foreground ? foreground.cwd : "";
      }
      panes.set(bid, { name: `${session.label} › ${block.label}`, state, cwd });
    }
  }
  return panes;
}

export async function checkouts(timeoutMs = SIGNAL_TIMEOUT_MS): Promise<string[]> {
  const lines: string[] = [];
  for (const row of JSON.parse(await runCommand(["lager", "status", "--json"], timeoutMs)).rows) {
    if (row.found_path) {
      lines.push(`${row.found_path} on ${(row.branch || {}).value}`);
      if ((row.changes || {}).state === "dirty") lines.push(`${row.found_path} dirty`);
    }
  }
  return lines;
}

export async function calendar(
  names: string[],
  t: Date,
  timeoutMs = SIGNAL_TIMEOUT_MS,
): Promise<Event[]> {
  const day = today(t);
  const args = [
    "ical",
    "list",
    "-f",
    day,
    "-t",
    day,
    "-o",
    "json",
    ...names.flatMap((n) => ["-c", n]),
  ];
  const events: Event[] = JSON.parse(await runCommand(args, timeoutMs));
  return events.filter((e) => !e.all_day && e.self_status !== "declined");
}

export function ledger(directory: string, t: Date): Span[] {
  const path = join(expandUser(directory), `${today(t)}.json`);
  if (!existsSync(path)) return [];
  const blocks = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(blocks)) throw new Error("ledger is not a list");
  const spans: Span[] = [];
  for (const block of blocks) {
    try {
      spans.push([parseTime(block.start), parseTime(block.end), block.title || "?"]);
    } catch {
      // a block without a readable start and end
    }
  }
  return spans;
}

export async function extra(command: string, timeoutMs = SIGNAL_TIMEOUT_MS): Promise<string[]> {
  const out = await runCommand(["bash", "-o", "pipefail", "-c", command], timeoutMs);
  return splitLines(out)
    .filter((line) => line.trim())
    .map((line) => splitWords(line).join(" "));
}

// Runs the jobs side by side. Each result is [value, null] or [null, error]; a job still running
// after waitMs counts as timed out.
export async function gather(
  jobs: Map<string, () => unknown>,
  waitMs = SIGNAL_TIMEOUT_MS + 2000,
): Promise<Map<string, [unknown, string | null]>> {
  const results = new Map<string, [unknown, string | null]>();
  const running = [...jobs].map(async ([name, job]) => {
    try {
      results.set(name, [await job(), null]);
    } catch (error) {
      results.set(name, [null, errorText(error)]);
    }
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(running),
    new Promise((resolve) => (timer = setTimeout(resolve, waitMs))),
  ]);
  clearTimeout(timer);
  return new Map([...jobs.keys()].map((name) => [name, results.get(name) ?? [null, "timed out"]]));
}
