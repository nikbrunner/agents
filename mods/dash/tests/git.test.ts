import { expect, test } from "claude-code/testing";

import { lastIssue, parseGit, parsePr } from "../hooks/lib";

test("parses the open PR of a branch, or none", () => {
  expect(parsePr("feat/x", "28\tSign in page\thttps://example.com/pr/28\n")).toEqual({
    branch: "feat/x",
    number: 28,
    title: "Sign in page",
    url: "https://example.com/pr/28",
    issue: undefined,
  });
  expect(parsePr("feat/x", "")).toBeNull();
  expect(parsePr("feat/x", "no pull requests found\n")).toBeNull();
});

test("parses the issue a PR closes", () => {
  const out = "28\tSign in page\thttps://example.com/pr/28\t7\thttps://github.com/o/r/issues/7";
  expect(parsePr("feat/x", out)?.issue).toEqual({
    label: "#7",
    url: "https://github.com/o/r/issues/7",
  });
});

test("finds the last issue a text names", () => {
  const base = "https://jira.example.com/";
  expect(lastIssue("PROJ-42-sign-in-page", ["PROJ"], base)).toEqual({
    label: "PROJ-42",
    url: "https://jira.example.com/browse/PROJ-42",
  });
  expect(
    lastIssue("see PROJ-41, then https://github.com/o/r/issues/9 and PROJ-43", ["PROJ"], base),
  ).toMatchObject({ label: "PROJ-43" });
  expect(lastIssue("fixes https://github.com/o/r/issues/9", [], "")).toMatchObject({
    label: "#9",
  });
  expect(lastIssue("PROJ-42 and XPROJ-1", ["PROJ"], "")).toBeNull();
  expect(lastIssue("proj-42-sign-in-page", ["PROJ"], base)).toEqual({
    label: "PROJ-42",
    url: "https://jira.example.com/browse/PROJ-42",
  });
  expect(lastIssue("OTHER-42", ["PROJ"], base)).toBeNull();
  expect(lastIssue("feat/sign-in-page", ["PROJ"], base)).toBeNull();
});

test("parses branch, divergence and dirty counts", async () => {
  const out = [
    "# branch.oid abc",
    "# branch.head main",
    "# branch.upstream origin/main",
    "# branch.ab +2 -1",
    "1 .M N... 100644 100644 100644 a b common/x",
    "1 A. N... 000000 100644 100644 a b common/y",
    "1 D. N... 100644 000000 000000 a b common/z",
    "? new.txt",
  ].join("\n");

  expect(parseGit("dots", out)).toMatchObject({
    repo: "dots",
    isWorktree: false,
    branch: "main",
    upstream: "origin/main",
    ahead: 2,
    behind: 1,
    added: 1,
    modified: 1,
    deleted: 1,
    untracked: 1,
  });
});

test("detached head has no branch", async () => {
  expect(parseGit("dots", "# branch.head (detached)").branch).toBeUndefined();
});

test("lists files with status, staging and numstat", async () => {
  const out = [
    "1 .M N... 100644 100644 100644 a b src/my file.ts",
    "1 A. N... 000000 100644 100644 a b new.ts",
    "2 R. N... 100644 100644 100644 a b R100 to.ts\tfrom.ts",
    "? scratch.txt",
    "# last abc123\t2 hours ago\tFix things",
    "# num 3\t1\tsrc/my file.ts",
  ].join("\n");
  const g = parseGit("dots", out);
  expect(g.files).toEqual([
    { path: "src/my file.ts", status: "M", isStaged: false, added: 3, removed: 1 },
    { path: "new.ts", status: "A", isStaged: true },
    { path: "to.ts", status: "R", isStaged: true },
    { path: "scratch.txt", status: "?", isStaged: false },
  ]);
  expect(g.last).toEqual({ hash: "abc123", age: "2 hours ago", subject: "Fix things" });
});
