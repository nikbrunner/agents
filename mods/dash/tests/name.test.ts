import { expect, mock, test } from "claude-code/testing";
import type { TestBody } from "claude-code/testing";

type On = Parameters<TestBody>[1];
type Engine = Parameters<TestBody>[0];

type Disk = {
  titles: string;
  env: Record<string, string>;
  topic?: string;
  past?: { role: "user" | "assistant"; text: string }[];
  isMessagesDenied?: boolean;
  duringModel?: () => Promise<unknown>;
  gate?: Promise<void>;
  sessionId?: string;
};

const PROVISIONAL_SYSTEM =
  "You name a coding session from its first developer prompt. The developer finds the session again weeks later in a fuzzy picker, so name the area of work, not the current step: broad, plain and durable. If the prompt gives no clear task, name its most likely subject. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

const SETTLE_SYSTEM =
  "You give a coding session its lasting name from its first developer prompts. The developer finds the session again weeks later in a fuzzy picker, so name the area of work the prompts share, not the latest step: broad, plain and durable. Keep the current name word for word if it already fits. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

function seed(on: On, disk: Disk) {
  const labels: string[] = [];
  const asked: string[] = [];
  const requests: { system: string; prompt: string }[] = [];
  const renamed: string[] = [];
  on("process.run", (_, e) => {
    if (e.argv[0] === "rex") labels.push(e.argv[e.argv.length - 1]!);
    const isTitle = e.argv.join(" ").includes("customTitle");
    return {
      value: {
        exitCode: 0,
        stdout: isTitle ? disk.titles : "",
        stderr: "",
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    };
  });
  on("model.complete", async (_, e) => {
    const p = String((e as { prompt?: unknown }).prompt ?? "");
    const isNaming = p.startsWith("Current name");
    if (isNaming) {
      asked.push(p.split("\n")[0]!);
      requests.push({ system: String((e as { system?: unknown }).system ?? ""), prompt: p });
      if (requests.length === 1) await disk.gate;
      await disk.duringModel?.();
    }
    const isTopic = isNaming && disk.topic !== undefined;
    return {
      value: isTopic ? { isAnswered: true, text: disk.topic } : { isAnswered: false },
    } as never;
  });
  on("env.get", (_, e) => ({ value: disk.env[e.name] }));
  on("prompt.submit", (_, e) => ({ text: e.text }));
  on("fs.stat", () => ({ value: { kind: "file", size: 0, mtimeMs: 1, isLink: false } }));
  on("fs.exists", () => ({ value: false }));
  on("command.register", () => ({ value: { command: "dash" } }));
  on("command.run", { command: "rename" }, (_, e) => {
    renamed.push(e.args);
    disk.titles = `custom\t${e.args}`;
    return { text: "" };
  });
  on("ui.open", () => ({ value: { isPlaced: true } }));
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("session.cwd", () => ({ value: "/repo" }));
  on("session.repo", () => ({ value: null }));
  on("session.model", () => ({ value: "claude-fable-5-2" }));
  on("session.id", () => ({ value: disk.sessionId ?? "s1" }));
  on("session.turns", () => ({ value: 0 }));
  on("session.messages", () =>
    disk.isMessagesDenied ? { value: { deny: "no" } } : ({ value: disk.past ?? [] } as never),
  );
  on("session.usage", () => ({
    value: { context: { percent: 0, tokens: 0, window: 0 }, rateLimits: [], startedAt: 0 },
  }));
  on("settings.read", () => ({ value: {} }));
  return { labels, asked, requests, renamed };
}

const REX = { REX_BLOCK: "block:b" };
const start = { cwd: "/repo", surface: "terminal", isInteractive: true } as const;
const SUMMARY = {
  role: "user",
  text: "This session is being continued from a previous conversation.",
} as const;

function submit($: Engine, text: string, extra: Record<string, unknown> = {}) {
  return $.prompt.submit({ text, origin: { kind: "composer" }, ...extra } as never);
}

test("a generated name labels the pane and stays while the topic holds", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk = { titles: "ai\tFix the wheel keys", env: REX, topic: "Fix the wheel keys" };
  const { labels, asked, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "Fix it");
  await clock.advance(2000);
  expect(asked).toEqual(["Current name: Fix the wheel keys"]);
  expect(renamed).toEqual([]);
  expect(labels).toEqual(["Fix the wheel keys"]);
});

test("the first prompt names the session and the pane follows", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk = { titles: "ai\tFix the wheel keys", env: REX, topic: "Fixing the wheel keys" };
  const { labels, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "Fix it");
  await clock.advance(2000);
  expect(renamed).toEqual(["Fixing the wheel keys"]);
  expect(labels).toEqual(["Fix the wheel keys", "Fixing the wheel keys"]);
});

test("the persona stays when the third prompt settles the topic", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = {
    titles: "custom\tBrush wheel keys · Clara",
    env: REX,
    topic: "Brush wheel keys",
  };
  const { labels, asked, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "Go");
  await clock.advance(2000);
  expect(renamed).toEqual([]);
  disk.topic = "Brush panel";
  await submit($, "More keys");
  await submit($, "Now the release notes");
  await clock.advance(2000);
  expect(asked).toEqual(["Current name: Brush wheel keys", "Current name: Brush wheel keys"]);
  expect(renamed).toEqual(["Brush panel · Clara"]);
  expect(labels).toEqual(["Brush wheel keys · Clara", "Brush panel · Clara"]);
});

test("only the first and the third prompt ask, and a settle that keeps the name renames nothing", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = { titles: "ai\tFix the wheel keys", env: REX, topic: "Release notes" };
  const { asked, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  for (const text of ["One", "Two", "Three", "Four", "Five"]) {
    await submit($, text);
    await clock.advance(2000);
  }
  expect(asked).toEqual(["Current name: Fix the wheel keys", "Current name: Release notes"]);
  expect(renamed).toEqual(["Release notes"]);
});

test("the passes ask with the spec prompts, trimmed and cut", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = { titles: "", env: REX, topic: "Fix wheel keys" };
  const { requests } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "  Fix it\r\nnow  ");
  await clock.advance(2000);
  await submit($, "x".repeat(400));
  await submit($, "Third");
  await clock.advance(2000);
  expect(requests).toEqual([
    {
      system: PROVISIONAL_SYSTEM,
      prompt: "Current name: (none)\n\nDeveloper prompts, oldest first:\n- Fix it\nnow",
    },
    {
      system: SETTLE_SYSTEM,
      prompt: `Current name: Fix wheel keys\n\nDeveloper prompts, oldest first:\n- Fix it\nnow\n- ${"x".repeat(300)}\n- Third`,
    },
  ]);
});

test("prompts the developer did not type do not count", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = { titles: "ai\tFix the wheel keys", env: REX, topic: "Wheel keys" };
  const { requests } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "/review");
  await submit($, "Review the diff", { command: { name: "review", args: "" } });
  await submit($, "Skill body", { isMeta: true });
  await submit($, "From a button", { origin: { kind: "plugin", plugin: "dash" } });
  await submit($, "From a peer", { origin: { kind: "peer" } });
  await submit($, "   ");
  await submit($, "First");
  await clock.advance(2000);
  await submit($, "Second");
  await submit($, "/clear-ish");
  await submit($, "Third");
  await clock.advance(2000);
  expect(requests.map((r) => r.system)).toEqual([PROVISIONAL_SYSTEM, SETTLE_SYSTEM]);
  expect(requests[0]!.prompt).toBe(
    "Current name: Fix the wheel keys\n\nDeveloper prompts, oldest first:\n- First",
  );
  expect(requests[1]!.prompt).toBe(
    "Current name: Wheel keys\n\nDeveloper prompts, oldest first:\n- First\n- Second\n- Third",
  );
});

test("the count and the first prompts outlast a compaction and a resume", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = { titles: "ai\tFix the wheel keys", env: REX, topic: "Wheel keys" };
  const { requests } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "First");
  await clock.advance(2000);
  await submit($, "Second");
  disk.past = [SUMMARY];
  await $.session.start(start);
  await submit($, "Third");
  await clock.advance(2000);
  await submit($, "Fourth");
  await submit($, "Fifth");
  await clock.advance(2000);
  expect(requests).toHaveLength(2);
  expect(requests[1]!.prompt).toBe(
    "Current name: Wheel keys\n\nDeveloper prompts, oldest first:\n- First\n- Second\n- Third",
  );
});

test("a session that started before the count was stored keeps its name", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = {
    titles: "ai\tFix the wheel keys",
    env: REX,
    topic: "Release notes",
    past: [
      { role: "user", text: "Fix it" },
      { role: "assistant", text: "ok" },
    ],
  };
  const { asked, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  for (const text of ["Two", "Three", "Four"]) {
    await submit($, text);
    await clock.advance(2000);
  }
  expect(asked).toEqual([]);
  expect(renamed).toEqual([]);
});

test("a /rename during the model call drops the result", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = {
    titles: "ai\tFix the wheel keys",
    env: REX,
    topic: "Fixing the wheel keys",
    duringModel: () => $.command.run({ command: "rename", args: "Bob" } as never),
  };
  const { labels, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "Fix it");
  await clock.advance(2000);
  expect(renamed).toEqual(["Bob"]);
  expect(labels.at(-1)).toBe("Bob");
});

test("a pass that finishes after the session switched drops its result", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = {
    titles: "ai\tFix the wheel keys",
    env: REX,
    topic: "Release notes",
    duringModel: async () => {
      disk.sessionId = "s2";
    },
  };
  const { labels, renamed } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "Fix it");
  await clock.advance(2000);
  expect(renamed).toEqual([]);
  expect(labels).toEqual(["Fix the wheel keys"]);
});

test("the settle pass runs although the first pass was still going", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  let release = () => {};
  const gate = new Promise<void>((done) => (release = done));
  const disk: Disk = { titles: "ai\tFix the wheel keys", env: REX, topic: "Wheel keys", gate };
  const { asked } = seed(on, disk);
  await $.session.start(start);
  await clock.advance(2000);
  await submit($, "One");
  await clock.advance(2000);
  await submit($, "Two");
  await submit($, "Three");
  await clock.advance(2000);
  expect(asked).toEqual(["Current name: Fix the wheel keys"]);
  release();
  await clock.advance(2000);
  expect(asked).toEqual(["Current name: Fix the wheel keys", "Current name: Wheel keys"]);
});

test("a name the person gave is kept and no topic is asked for", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk = { titles: "custom\tBob", env: REX, topic: "Filing the reports" };
  const { labels, asked, renamed } = seed(on, disk);
  await $.session.start(start);
  await submit($, "Good morning");
  await clock.advance(2000);
  expect(asked).toEqual([]);
  expect(renamed).toEqual([]);
  expect(labels).toEqual(["Bob"]);
});

test("a transcript that cannot be read skips the naming and still labels the pane", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const disk: Disk = {
    titles: "ai\tFix the wheel keys",
    env: REX,
    topic: "Wheel keys",
    isMessagesDenied: true,
  };
  const { labels, asked } = seed(on, disk);
  await $.session.start(start);
  await submit($, "Fix it");
  await clock.advance(2000);
  expect(asked).toEqual([]);
  expect(labels).toEqual(["Fix the wheel keys"]);
});

test("outside Rex nothing is labelled", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const { labels } = seed(on, {
    titles: "custom\tBrush wheel keys · Clara",
    env: {},
    topic: "Brush wheel keys",
  });
  await $.session.start(start);
  await submit($, "Go");
  await clock.advance(2000);
  expect(labels).toEqual([]);
});

test("/rename with a name relabels the pane", async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 });
  const { labels } = seed(on, { titles: "ai\tFix the wheel keys", env: REX });
  await $.session.start(start);
  await clock.advance(2000);
  await $.command.run({ command: "rename", args: "Wheel keys · Clara" } as never);
  await clock.advance(2000);
  expect(labels).toEqual(["Fix the wheel keys", "Wheel keys · Clara"]);
});
