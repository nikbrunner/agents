import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { lint, loadRules } from "./lib/voice.ts";
import { check } from "./sentence-length.ts";

const RULES = await loadRules();
const words = (count: number) => Array(count).fill("word").join(" ") + ".";

test("a sentence over the scope's limit is advised to split", () => {
  const [finding] = lint(words(26), [check], RULES, ["reply"]);
  assert.equal(finding.severity, "advisory");
  assert.equal(finding.match, "word word word word word word …");
  assert.equal(finding.use, "split it: 26 words, limit 25");
});

test("a sentence at the limit passes", () => {
  assert.deepEqual(lint(words(25), [check], RULES, ["reply"]), []);
});

test("the lowest limit of the active scopes wins", () => {
  assert.deepEqual(lint(words(21), [check], RULES, ["document"]), []);
  assert.equal(
    lint(words(21), [check], RULES, ["document", "procedure"])[0].use,
    "split it: 21 words, limit 20",
  );
});

test("each sentence counts on its own", () => {
  assert.deepEqual(lint(`${words(20)} W${words(20)}`, [check], RULES, ["reply"]), []);
});

test("a sentence breaks only before a capital or digit", () => {
  assert.equal(
    lint(`${words(20)} ${words(20)}`, [check], RULES, ["reply"])[0].use,
    "split it: 40 words, limit 25",
  );
});
