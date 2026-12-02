import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { ignored, lint, loadRules } from "./lib/voice.ts";
import { check } from "./voice-patterns.ts";

const RULES = await loadRules();
const rules = (text: string, scopes: string[]) =>
  lint(text, [check], RULES, scopes).map((f) => f.rule);

test("a form matches as a whole word, in any case", () => {
  assert.deepEqual(rules("We Leverage it.", ["reply"]), ["leverage"]);
  assert.deepEqual(rules("We leveraged it.", ["reply"]), ["leverage"]);
  assert.deepEqual(rules("Unleverageable.", ["reply"]), []);
});

test("the checks find words, fences and ignored paths without RegExp.escape", () => {
  const native = RegExp.escape;
  // @ts-expect-error Node 22 has no RegExp.escape
  delete RegExp.escape;
  try {
    const fresh = { ...RULES };
    const found = lint("```bash\nleverage\n```\nWe leverage it.", [check], fresh, ["reply"]);
    assert.deepEqual(
      found.map((f) => [f.rule, f.line]),
      [["leverage", 4]],
    );
    assert.ok(ignored("/a/node_modules/b.md", ["*/node_modules/*"]));
  } finally {
    RegExp.escape = native;
  }
});

test("a multi-word form spans any whitespace", () => {
  assert.deepEqual(rules("We act in\norder to win.", ["reply"]), ["in order to"]);
});

test("a pattern keeps its case-sensitive part", () => {
  assert.deepEqual(rules("Look, it works.", ["reply"]), ["Honestly? / Look, at a sentence start"]);
  assert.deepEqual(rules("look, it works.", ["reply"]), []);
});

test("no pattern uses a modifier group, which Node 22 cannot compile", () => {
  for (const entry of RULES.rule)
    if (entry.pattern) assert.doesNotMatch(entry.pattern, /\(\?-?[ims]+(?:-[ims]+)?:/, entry.name);
});

test("an entry runs only in its scopes", () => {
  assert.deepEqual(rules("It works — mostly.", ["procedure"]), []);
  assert.deepEqual(rules("Spin up the server.", ["procedure"]), ["spin up"]);
});

test("a group hits when two of its words appear", () => {
  const found = lint("Check the file. Verify the hash.", [check], RULES, ["procedure"]);
  assert.deepEqual(
    found.map((f) => [f.rule, f.match]),
    [["check/verify/confirm/validate", "check, verify"]],
  );
});

test("a weak rule reports only next to a second weak rule", () => {
  assert.deepEqual(rules("This could potentially work.", ["reply"]), []);
  assert.deepEqual(rules("This could potentially work, to be fair.", ["reply"]), [
    "could potentially",
    "hedge phrase",
  ]);
});

test("\\b and \\w treat umlauts as letters", () => {
  assert.deepEqual(rules("The key point is here.", ["reply"]), ["key (adjective)"]);
  assert.deepEqual(rules("The äkey point is here.", ["reply"]), []);
});

test("the cli lints only its own rules", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./voice-patterns.ts", import.meta.url).pathname, "--json", "--scope", "reply"],
    { input: Array(30).fill("word").join(" ") + ".", encoding: "utf8" },
  );
  assert.deepEqual([result.status, JSON.parse(result.stdout)], [0, []]);
});
