import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { check } from "./one-question.ts";

const cli = (args: string[], input = "") =>
  spawnSync(process.execPath, [new URL("./one-question.ts", import.meta.url).pathname, ...args], {
    input,
    encoding: "utf8",
  });

test("several questions are denied", () => {
  assert.equal(check(2)?.decision, "deny");
});

test("one question passes", () => {
  assert.equal(check(1), null);
});

test("the cli takes the count as an argument", () => {
  const found = cli(["2"]);
  assert.deepEqual([found.status, found.stdout], [2, ""]);
  assert.match(found.stderr, /^Ask one question/);
  assert.deepEqual([cli(["1"]).status, cli(["1"]).stdout], [0, ""]);
});

test("with --field the cli counts the questions of the payload", () => {
  const payload = (questions?: unknown[]) => JSON.stringify({ tool_input: { questions } });
  const field = ["--field", "tool_input.questions"];
  assert.equal(cli(field, payload([{ question: "a" }, { question: "b" }])).status, 2);
  assert.equal(cli(field, payload([{ question: "a" }])).status, 0);
  assert.equal(cli(field, payload()).status, 0);
});
