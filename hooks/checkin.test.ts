import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { CHECKIN, loadState, type Options, promptMode, saveState, stopMode } from "./checkin.ts";
import { isoLocal } from "./lib/checkin-flags.ts";

const T = new Date(2026, 10, 27, 10, 0, 0);
const at = (minutes: number) => new Date(T.getTime() + minutes * 60_000);
const root = realpathSync(mkdtempSync(join(tmpdir(), "checkin-")));
const bin = join(root, "bin");
const data = join(root, "data");
const repo = join(root, "repos", "shop-web");
mkdirSync(bin);
mkdirSync(data);
mkdirSync(repo, { recursive: true });
for (const name of ["rex", "lager", "ical"]) {
  writeFileSync(
    join(bin, name),
    `#!/bin/sh\ncase "$*" in *program_status*) name=status ;; *process*) name=process ;; "block ls"*) name=blocks ;; *) name=${name} ;; esac\ncat "${data}/$name.json"\n`,
  );
  chmodSync(join(bin, name), 0o755);
}
process.env.PATH = `${bin}:${process.env.PATH}`;
process.env.REX_BLOCK = "none";

const signals = (fixtures: { events?: object[]; dirty?: boolean; working?: boolean }) => {
  const write = (name: string, value: unknown) =>
    writeFileSync(join(data, `${name}.json`), JSON.stringify(value));
  write("rex", { sessions: [{ session_id: "s1", label: "web" }] });
  write("blocks", { blocks: [{ block_id: "block:aaaa111111", label: "Agents" }] });
  write("status", { records: [{ state: fixtures.working ? "working" : "idle" }] });
  write("process", { foreground: { cwd: repo } });
  write("lager", {
    rows: [
      {
        found_path: repo,
        branch: { value: "main" },
        changes: { state: fixtures.dirty ? "dirty" : "clean" },
      },
    ],
  });
  write("ical", fixtures.events ?? []);
};
const event = (title: string, start: number, end: number) => ({
  title,
  start_date: at(start).toISOString(),
  end_date: at(end).toISOString(),
  self_status: "accepted",
});

let count = 0;
const options = (): Options => ({
  state: join(root, `state-${++count}.json`),
  calendar: ["Work"],
  ledgerDir: join(root, "ledger"),
  extra: [],
  reposRoot: [join(root, "repos")],
  timeoutMs: 3000,
});

test("a prompt from Nik records his time and clears his session's pending flags", async () => {
  const opts = options();
  saveState(opts.state, { pending: { session_id: "S", flags: ["no-block"] } });
  assert.deepEqual(await promptMode(opts, { prompt: "fix it", session: "other" }, T), {});
  assert.deepEqual(loadState(opts.state).pending, { session_id: "S", flags: ["no-block"] });
  await promptMode(opts, { prompt: "fix it", session: "S" }, T);
  assert.deepEqual(loadState(opts.state), { pending: null, last_nik: isoLocal(T) });
});

test("a first check-in stores the signals and drops when nothing is raised", async () => {
  signals({});
  const opts = options();
  assert.deepEqual(await promptMode(opts, { prompt: ` ${CHECKIN}\n`, session: "S" }, T), {
    drop: true,
  });
  const state = loadState(opts.state);
  assert.deepEqual(Object.keys(state.views), ["sessions", "checkouts", "calendar"]);
  assert.deepEqual(state.views.sessions, ["web › Agents (111111): idle"]);
  assert.equal(state.last_run, isoLocal(T));
});

test("a meeting before the next run reaches Bob with checkin.md and the digest", async () => {
  signals({ events: [event("Standup", 10, 25), event("Review", -20, 40)] });
  const { context } = (await promptMode(options(), { prompt: CHECKIN, session: "S" }, T)) as {
    context: string;
  };
  assert.match(context, /^# Bob check-in/);
  assert.match(
    context,
    /Check-in digest, 10:00, next run about 11:00\.\nReview runs until 10:40\.\nFlags:\n- meeting: 10:10 Standup starts before the next run$/,
  );
});

test("a changed signal is news on the next run", async () => {
  signals({});
  const opts = options();
  await promptMode(opts, { prompt: CHECKIN, session: "S" }, T);
  signals({ dirty: true });
  const { context } = (await promptMode(opts, { prompt: CHECKIN, session: "S" }, at(30))) as {
    context: string;
  };
  assert.match(context, new RegExp(`News since the last check-in:\ncheckouts: \\+ ${repo} dirty$`));
});

test("a check-in while Nik writes drops unless a meeting is due", async () => {
  signals({ dirty: true });
  const opts = options();
  saveState(opts.state, { last_nik: isoLocal(at(-5)), views: { checkouts: [] } });
  assert.deepEqual(await promptMode(opts, { prompt: CHECKIN, session: "S" }, T), { drop: true });
  assert.deepEqual(loadState(opts.state).views, { checkouts: [] });
  signals({ dirty: true, events: [event("Standup", 10, 25)] });
  assert.ok("context" in (await promptMode(opts, { prompt: CHECKIN, session: "S" }, T)));
});

test("a failing signal is news once", async () => {
  signals({});
  const opts = { ...options(), extra: ["bad=echo broken >&2; exit 3"] };
  const first = (await promptMode(opts, { prompt: CHECKIN, session: "S" }, T)) as {
    context: string;
  };
  assert.match(first.context, /Signals that failed:\n- bad: broken/);
  assert.deepEqual(await promptMode(opts, { prompt: CHECKIN, session: "S" }, at(30)), {
    drop: true,
  });
});

test("a block flag holds the stop once when no ical add or update ran", async () => {
  signals({ working: true });
  const opts = options();
  const { context } = (await promptMode(opts, { prompt: CHECKIN, session: "S" }, T)) as {
    context: string;
  };
  assert.match(context, /- no-block: no block covers now while web › Agents works/);
  const save = readFileSync(opts.state, "utf8");
  assert.deepEqual(stopMode(opts, { session: "other", commands: [] }), {});
  assert.match(
    String(stopMode(opts, { session: "S", commands: ["echo hi"] }).block),
    /^The check-in digest raised no-block/,
  );
  assert.deepEqual(stopMode(opts, { session: "S", commands: ["echo hi"] }), {});
  writeFileSync(opts.state, save);
  assert.deepEqual(stopMode(opts, { session: "S", commands: ["ical add -c Work x"] }), {});
  writeFileSync(opts.state, save);
  assert.deepEqual(stopMode(opts, { session: "S", commands: () => null }), {});
});

test("the cli fails open, and a crashed check-in still hands Bob checkin.md", () => {
  const cli = (args: string[], input: object) =>
    spawnSync(process.execPath, [new URL("./checkin.ts", import.meta.url).pathname, ...args], {
      input: JSON.stringify(input),
      encoding: "utf8",
    });
  const crashed = cli(["prompt"], { prompt: CHECKIN });
  assert.equal(crashed.status, 0);
  assert.match(
    crashed.stdout,
    /^# Bob check-in[\s\S]*\nhook failed: the following arguments are required[^\n]*\n$/,
  );
  assert.match(crashed.stderr, /the following arguments are required/);
  assert.equal(cli(["prompt"], { prompt: "hello" }).stdout, "");
  assert.equal(cli(["stop"], { session: "S" }).stdout, "");
  const state = join(root, "cli-state.json");
  const ok = cli(["prompt", "--state", state, "--calendar", "Work", "--ledger-dir", root], {
    prompt: "hello",
    session: "S",
  });
  assert.deepEqual([ok.status, ok.stdout, ok.stderr], [0, "", ""]);
  assert.ok(loadState(state).last_nik);
});

test("a held stop exits 2 with the reason on stderr", () => {
  const state = join(root, "cli-stop.json");
  saveState(state, { pending: { session_id: "S", flags: ["no-block"] } });
  const result = spawnSync(
    process.execPath,
    [
      new URL("./checkin.ts", import.meta.url).pathname,
      "stop",
      "--state",
      state,
      "--calendar",
      "Work",
      "--ledger-dir",
      root,
    ],
    { input: JSON.stringify({ session: "S", commands: ["echo hi"] }), encoding: "utf8" },
  );
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^The check-in digest raised no-block/);
});
