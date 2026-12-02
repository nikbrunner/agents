import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import {
  blockFlags,
  type Event,
  eventLine,
  hhmm,
  isoLocal,
  meetingEnded,
  meetings,
  meetingSoon,
  type Pane,
  parseTime,
  type Span,
  today,
} from "./checkin-flags.ts";

const T = new Date(2026, 10, 27, 10, 0, 0);
const at = (minutes: number) => new Date(T.getTime() + minutes * 60_000);
const event = (
  title: string,
  start: number,
  end: number,
  extra: Record<string, unknown> = {},
): Event => ({
  title,
  start_date: at(start).toISOString(),
  end_date: at(end).toISOString(),
  self_status: "accepted",
  ...extra,
});

test("times parse with Z, +hhmm, +hh:mm, or as local time", () => {
  assert.equal(parseTime("2026-11-27T09:00:00Z").toISOString(), "2026-11-27T09:00:00.000Z");
  assert.equal(parseTime("2026-11-27T10:00:00+0100").toISOString(), "2026-11-27T09:00:00.000Z");
  assert.equal(
    parseTime("2026-11-27T10:31:05.123456+01:00").toISOString(),
    "2026-11-27T09:31:05.123Z",
  );
  assert.equal(parseTime("2026-11-27T10:00:00").getTime(), T.getTime());
});

test("an unreadable time is an error", () => {
  for (const value of ["soon", "2026-13-01", "2026-11-27T25:00", null]) {
    assert.throws(() => parseTime(value as string), /Invalid time/, String(value));
  }
});

test("local formats", () => {
  assert.equal(hhmm(T), "10:00");
  assert.equal(today(T), "2026-11-27");
  assert.match(isoLocal(T), /^2026-11-27T10:00:00[+-]\d\d:\d\d$/);
  assert.match(isoLocal(new Date(T.getTime() + 5)), /^2026-11-27T10:00:00\.005000[+-]/);
  assert.equal(parseTime(isoLocal(T)).getTime(), T.getTime());
});

test("meetings leave out Bob's blocks and AFK time", () => {
  const events = [
    event("Standup", 0, 15),
    event("Focus", 0, 60, { notes: "bob block" }),
    event("AFK lunch", 0, 60),
  ];
  assert.deepEqual(
    meetings(events).map((e) => e.title),
    ["Standup"],
  );
});

test("a meeting is soon when it starts after now and by the next run", () => {
  const events = [event("now", 0, 10), event("edge", 30, 40), event("later", 31, 40)];
  assert.deepEqual(
    meetingSoon(T, events).map((e) => e.title),
    ["edge"],
  );
});

test("a meeting ended when it ended after the last run and by now", () => {
  const events = [
    event("before", -60, -30),
    event("between", -60, -10),
    event("now", -60, 0),
    event("running", -10, 10),
  ];
  assert.deepEqual(
    meetingEnded(T, at(-30), events).map((e) => e.title),
    ["between", "now"],
  );
});

test("an event line carries a status other than accepted", () => {
  assert.equal(eventLine(event("Standup", 0, 15)), "10:00-10:15 Standup");
  assert.equal(
    eventLine(event("Review", 0, 15, { self_status: "tentative" })),
    "10:00-10:15 Review [tentative]",
  );
  assert.equal(
    eventLine(event("Review", 0, 15, { self_status: null })),
    "10:00-10:15 Review [null]",
  );
});

const panes = (entries: [string, string, string][]) =>
  new Map<string, Pane>(entries.map(([name, state, cwd]) => [name, { name, state, cwd }]));
const work = panes([
  ["web › Agents", "working", "/repos/shop-web"],
  ["web › Shell", "idle", "/repos/shop-web"],
  ["other › Agents", "working", "/elsewhere"],
  ["webx › Agents", "working", "/repos-x"],
]);
const span = (start: number, end: number, title = "Block"): Span => [at(start), at(end), title];

test("without panes or a ledger, no block flag is raised", () => {
  assert.deepEqual(blockFlags(T, at(-30), null, work, ["/repos"], ["x"]), [[], ["x"]]);
  assert.deepEqual(blockFlags(T, at(-30), [], null, ["/repos"], ["x"]), [[], ["x"]]);
});

test("a block that covers now raises nothing", () => {
  assert.deepEqual(blockFlags(T, at(-30), [span(-10, 60)], work, ["/repos"], []), [[], []]);
});

test("a block ending within the slack no longer covers now and counts as ended", () => {
  const [flags, uncovered] = blockFlags(
    T,
    at(-30),
    [span(-60, 1, "PROJ-42 Add search")],
    work,
    ["/repos"],
    [],
  );
  assert.deepEqual(flags, [
    ["block-ended", "PROJ-42 Add search ended 10:01 while web › Agents still works"],
  ]);
  assert.deepEqual(uncovered, ["web › Agents"]);
});

test("the latest ended block names the flag", () => {
  const [flags] = blockFlags(
    T,
    at(-30),
    [span(-60, -20, "A"), span(-60, -10, "B")],
    work,
    ["/repos"],
    [],
  );
  assert.match(flags[0][1], /^B ended 09:50/);
});

test("no-block rises only when a session joins the uncovered set", () => {
  assert.deepEqual(blockFlags(T, at(-30), [], work, ["/repos"], [])[0], [
    ["no-block", "no block covers now while web › Agents works"],
  ]);
  assert.deepEqual(blockFlags(T, at(-30), [], work, ["/repos"], ["web › Agents"]), [
    [],
    ["web › Agents"],
  ]);
});
