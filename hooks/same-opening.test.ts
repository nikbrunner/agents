import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { lint, loadRules } from "./lib/voice.ts";
import { check } from "./same-opening.ts";

const RULES = await loadRules();

test("three sentences in a row with the same first word are advised", () => {
  const [finding] = lint("The cat sat. The dog ran. The bird flew.", [check], RULES, ["reply"]);
  assert.equal(finding.match, "The cat sat.");
  assert.equal(finding.use, "3 sentences open with 'the': merge or change the subject");
});

test("two in a row pass", () => {
  assert.deepEqual(lint("The cat sat. The dog ran. A bird flew.", [check], RULES, ["reply"]), []);
});

test("a paragraph reports its first run only", () => {
  const text = "The a. The b. The c. We d. We e. We f.";
  assert.equal(lint(text, [check], RULES, ["reply"]).length, 1);
});

test("each paragraph counts on its own", () => {
  assert.deepEqual(lint("The a. The b.\n\nThe c. We d.", [check], RULES, ["reply"]), []);
});
