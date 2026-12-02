import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "vite-plus/test";
import { judge, question, rule, verdict, writeLog } from "./big-rocks.ts";

test("the log gets one JSON line per judged reply, with time and repo", () => {
  const path = pathToFileURL(
    join(mkdtempSync(join(tmpdir(), "big-rocks-log-")), "logs", "b.jsonl"),
  );
  writeLog({ verdicts: ["pass", "pass"], sent_back: false, model: "m" }, path);
  writeLog({ verdicts: ["fail", "fail"], sent_back: true, reason: "r", model: null }, path);
  const lines = readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.match(lines[0].time, /^\d{4}-\d\d-\d\dT/);
  assert.equal(lines[0].repo, "agents");
  assert.deepEqual(lines[1].verdicts, ["fail", "fail"]);
});

const answer = (text: string) => async () => text;

test("the rule is the Big rocks first section of the conversation guide, examples included", () => {
  const text = rule();
  assert.match(text, /^## Big rocks first/);
  assert.match(text, /### A wall of text and its big-rocks version/);
  assert.doesNotMatch(text, /\n## (?!Big rocks first)/);
  assert.equal(
    rule("# x\n\n## Big rocks first\n\nOne.\n\n## Next\n\nTwo."),
    "## Big rocks first\n\nOne.",
  );
});

test("the question carries the rule, the prompt and the reply", () => {
  const q = question(
    "Explain the cache.",
    "The cache holds pages.",
    "## Big rocks first\n\nOpen with it.",
  );
  assert.match(q, /Open with it\./);
  assert.match(q, /<prompt>\nExplain the cache\.\n<\/prompt>/);
  assert.match(q, /<reply>\nThe cache holds pages\.\n<\/reply>/);
});

test("the question asks for the main point, where it sits and the verdict after the reply", () => {
  const q = question("p", "r", "rule");
  const after = q.slice(q.indexOf("</reply>"));
  assert.match(after, /main_point/);
  assert.match(after, /"where"/);
  assert.match(after, /"ok": true/);
  assert.match(after, /When unsure, pass\./);
  assert.ok(q.indexOf("rule") < q.indexOf("<prompt>"));
});

test("the verdict reads JSON, fenced or bare", () => {
  assert.deepEqual(verdict('{"ok": true}'), { ok: true });
  assert.deepEqual(verdict('```json\n{"ok": false, "reason": " Lead with the fix. "}\n```'), {
    ok: false,
    reason: "Lead with the fix.",
  });
});

test("an answer that corrects itself gives its last readable verdict", () => {
  const answer = [
    '{"main_point": "Why the deploy fails", "where": "first", "ok": false, "reason": ""}',
    "",
    "Wait, the prompt is not part of the reply. Correcting that:",
    "",
    '{"main_point": "The deploy fails on a missing key", "where": "first", "ok": true}',
  ].join("\n");
  assert.deepEqual(verdict(answer), { ok: true });
});

test("an unreadable answer gives no verdict", () => {
  for (const text of ["yes", '{"ok": "maybe"}', '{"ok": false}', "{not json}"]) {
    assert.equal(verdict(text), null, text);
  }
});

test("a failed verdict becomes an advisory finding on the opening", async () => {
  const finding = await judge(
    "Fix it.",
    "Some context first.\n\nThe fix is here.",
    answer('{"ok": false, "reason": "Lead with the fix."}'),
  );
  assert.deepEqual(finding, {
    severity: "advisory",
    rule: "big rocks first",
    line: 1,
    match: "Some context first.",
    use: "Lead with the fix.",
  });
});

test("a passing reply and an empty reply give nothing", async () => {
  assert.equal(await judge("Fix it.", "Fixed.", answer('{"ok": true}')), null);
  assert.equal(await judge("Fix it.", "  ", answer('{"ok": false, "reason": "x"}')), null);
});

test("the cli runs the judge command, reports on stderr and fails open", () => {
  const cli = (args: string[], reply = "Context first.") =>
    spawnSync(process.execPath, [new URL("./big-rocks.ts", import.meta.url).pathname, ...args], {
      input: JSON.stringify({ prompt: "Fix it.", reply }),
      encoding: "utf8",
    });
  const found = cli([
    "--judge",
    `cat > /dev/null; echo '{"ok": false, "reason": "Lead with the fix."}'`,
  ]);
  assert.deepEqual(
    [found.status, found.stdout, found.stderr],
    [0, "", '-:1: advisory: big rocks first: "Context first." → Lead with the fix.\n'],
  );
  for (const args of [["--judge", "exit 1"], ["--judge", "echo nonsense"], []]) {
    const result = cli(args);
    assert.deepEqual([result.status, result.stdout], [0, ""], args.join(" "));
  }
});

test("a judge that ignores a long question still fails open", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./big-rocks.ts", import.meta.url).pathname, "--judge", "exit 1"],
    { input: JSON.stringify({ prompt: "p", reply: "a".repeat(300_000) }), encoding: "utf8" },
  );
  assert.deepEqual([result.status, result.stdout], [0, ""]);
});
