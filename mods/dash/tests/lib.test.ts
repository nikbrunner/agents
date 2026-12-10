import { expect, test } from "claude-code/testing";

import {
  byNumericName,
  cleanName,
  clock,
  describeCall,
  editDelta,
  fileTree,
  keepwarmDeadline,
  oneLine,
  parseGit,
  planName,
  prettyModel,
  stage,
  typedPrompt,
} from "../hooks/lib";

test("prettyModel names the model like the status line", async () => {
  expect(prettyModel("claude-opus-5-5[1m]")).toBe("Opus 5.5 (1M context)");
  expect(prettyModel("claude-sonnet-5-5")).toBe("Sonnet 5.5");
  expect(prettyModel("custom")).toBe("custom");
});

test("keepwarmDeadline reads this session's window from the cache-tax store", async () => {
  const store = JSON.stringify({ "deadline:a": 5, "deadline:b": 7, always: true });
  expect(keepwarmDeadline(store, "a")).toBe(5);
  expect(keepwarmDeadline(store, "c")).toBeUndefined();
  expect(keepwarmDeadline("{half", "a")).toBeUndefined();
});

test("clock prints the local wall time", async () => {
  expect(clock(new Date(2026, 11, 3, 8, 5).getTime())).toBe("08:05");
});

test("parseGit spots a worktree", async () => {
  expect(parseGit("dots", "# branch.head main\n# gitdir /r/.git/worktrees/x").isWorktree).toBe(
    true,
  );
  expect(parseGit("dots", "# branch.head main\n# gitdir /r/.git").isWorktree).toBe(false);
});

test("editDelta counts lines of Edit, MultiEdit and Write", async () => {
  expect(editDelta({ tool: "Edit", old_string: "a\nb", new_string: "a\nb\nc" })).toEqual({
    added: 3,
    removed: 2,
  });
  expect(
    editDelta({
      tool: "MultiEdit",
      edits: [
        { old_string: "a", new_string: "b" },
        { old_string: "c", new_string: "" },
      ],
    }),
  ).toEqual({ added: 1, removed: 2 });
  expect(editDelta({ tool: "Write", content: "x\ny" })).toEqual({ added: 2, removed: 0 });
});

test("describeCall names the tool and its main argument", async () => {
  expect(describeCall({ tool: "Edit", file_path: "/a/b/register.tsx" })).toBe("Edit register.tsx");
  expect(describeCall({ tool: "Bash", command: "git status\ngit diff" })).toBe("Bash git status");
  expect(describeCall({ tool: "TaskList" })).toBe("TaskList");
});

test("oneLine keeps the first non-empty line without a trailing period", async () => {
  expect(oneLine("\n  Splitting the dash pane.\nmore")).toBe("Splitting the dash pane");
});

test("planName names the plan from the rate limit tier", async () => {
  expect(planName("default_claude_max_5x")).toBe("Max 5x");
  expect(planName("claude_pro")).toBe("Pro");
  expect(planName(null)).toBeUndefined();
});

test("byNumericName orders task files by id, not by name", async () => {
  const listed = ["1.json", "10.json", "11.json", "2.json", "9.json"].map((name) => ({ name }));
  expect(listed.sort(byNumericName).map((f) => f.name)).toEqual([
    "1.json",
    "2.json",
    "9.json",
    "10.json",
    "11.json",
  ]);
});

test("fileTree nests files under folders, merging folders with one child", async () => {
  const paths = [
    "skills/personal/nbr-bob/SKILL.md",
    "README.md",
    "home/.claude/settings.json",
    "skills/engineering/nbr-create-pr/SKILL.md",
  ];
  const rows = fileTree(paths.map((path) => ({ path, status: "M", isStaged: false })));
  expect(rows.map((r) => `${"  ".repeat(r.depth)}${r.name}`)).toEqual([
    "home/.claude/",
    "  settings.json",
    "skills/",
    "  engineering/nbr-create-pr/",
    "    SKILL.md",
    "  personal/nbr-bob/",
    "    SKILL.md",
    "README.md",
  ]);
});

test("stage names the pass a prompt count and an owned name call for", async () => {
  const table = [
    [0, false, null],
    [1, false, "provisional"],
    [2, false, null],
    [3, false, "settle"],
    [4, false, null],
    [12, false, null],
    [1, true, null],
    [3, true, null],
  ] as const;
  for (const [count, hasOwnName, expected] of table) {
    expect(stage(count, hasOwnName)).toBe(expected);
  }
});

test("cleanName cuts a model answer down to one plain line", async () => {
  const table = [
    ["Session naming", "Session naming"],
    ['  "Session naming"  ', "Session naming"],
    ["“Session naming”", "Session naming"],
    ["'Session naming'", "Session naming"],
    ["Session naming...", "Session naming"],
    ["Session naming。", "Session naming"],
    ["\n\nSession naming\nsecond line", "Session naming"],
    [`${"a".repeat(59)} b`, "a".repeat(59)],
    ["", ""],
  ] as const;
  for (const [input, expected] of table) {
    expect(cleanName(input)).toBe(expected);
  }
});

test("typedPrompt keeps what the developer typed", async () => {
  const composer = { kind: "composer" };
  expect(typedPrompt({ text: " Fix it\r\nnow ", origin: composer })).toBe("Fix it\nnow");
  expect(typedPrompt({ text: "Fix it", origin: { kind: "bridge" } })).toBe("Fix it");
  expect(typedPrompt({ text: "Fix it", origin: { kind: "sdk" } })).toBe("Fix it");
  expect(typedPrompt({ text: "/review", origin: composer })).toBeUndefined();
  expect(typedPrompt({ text: "  ", origin: composer })).toBeUndefined();
  expect(typedPrompt({ text: "Fix it", isMeta: true, origin: composer })).toBeUndefined();
  expect(typedPrompt({ text: "Fix it", command: {}, origin: composer })).toBeUndefined();
  expect(typedPrompt({ text: "Fix it", origin: { kind: "peer" } })).toBeUndefined();
  expect(typedPrompt({ text: "Fix it", origin: { kind: "plugin" } })).toBeUndefined();
  expect(typedPrompt({ text: "Fix it" })).toBeUndefined();
});
