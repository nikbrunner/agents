import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";

const CLI = new URL("./cli.ts", import.meta.url).href;

const runMain = (body: string, args: string[] = [], input = "") =>
  spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { block, run } from ${JSON.stringify(CLI)}; run(${body}, ${JSON.stringify(args)});`,
    ],
    { input, encoding: "utf8" },
  );

const echo = "(args, input) => { console.log(JSON.stringify([args, input()])); return 0; }";
const PAYLOAD = JSON.stringify({
  stop_hook_active: false,
  tool_input: { command: "git add -A", questions: [{ q: 1 }, { q: 2 }] },
});

test("the exit code comes from main", () => {
  assert.equal(runMain("() => 0").status, 0);
  assert.equal(runMain("async () => 2").status, 2);
});

test("block prints the reason to stderr and exits 2", () => {
  const result = runMain("() => block('Not like this.')");
  assert.deepEqual([result.status, result.stdout, result.stderr], [2, "", "Not like this.\n"]);
});

test("without --field the input is stdin as it is", () => {
  const result = runMain(echo, ["--scope", "reply"], "plain text");
  assert.deepEqual(JSON.parse(result.stdout), [["--scope", "reply"], "plain text"]);
});

test("--field reads one field of the payload and leaves the other arguments", () => {
  const result = runMain(echo, ["--field", "tool_input.command", "-x"], PAYLOAD);
  assert.deepEqual(JSON.parse(result.stdout), [["-x"], "git add -A"]);
});

test("--field gives any other value as JSON, and a missing field as an empty string", () => {
  const questions = runMain(echo, ["--field", "tool_input.questions"], PAYLOAD);
  assert.deepEqual(JSON.parse(JSON.parse(questions.stdout)[1]), [{ q: 1 }, { q: 2 }]);
  const missing = runMain(echo, ["--field", "tool_input.command.deeper"], PAYLOAD);
  assert.deepEqual(JSON.parse(missing.stdout), [[], ""]);
});

test("--skip-if exits 0 without output when the field is truthy, and main never runs", () => {
  const skipped = runMain(
    "() => { throw new Error('ran'); }",
    ["--skip-if", "stop_hook_active"],
    JSON.stringify({ stop_hook_active: true }),
  );
  assert.deepEqual([skipped.status, skipped.stdout, skipped.stderr], [0, "", ""]);
});

test("--skip-if runs main when the field is falsy or missing, and the input stays readable", () => {
  const falsy = runMain(
    echo,
    ["--skip-if", "stop_hook_active", "--field", "tool_input.command"],
    PAYLOAD,
  );
  assert.deepEqual(JSON.parse(falsy.stdout), [[], "git add -A"]);
  const missing = runMain(echo, ["--skip-if", "nothing"], "{}");
  assert.deepEqual(JSON.parse(missing.stdout), [[], "{}"]);
});

test("--field= and --skip-if= take the path after the equals sign", () => {
  const result = runMain(
    echo,
    ["--field=tool_input.command", "--skip-if=stop_hook_active"],
    PAYLOAD,
  );
  assert.deepEqual(JSON.parse(result.stdout), [[], "git add -A"]);
  const skipped = runMain(
    "() => { throw new Error('ran'); }",
    ["--skip-if=stop_hook_active"],
    JSON.stringify({ stop_hook_active: true }),
  );
  assert.deepEqual([skipped.status, skipped.stdout, skipped.stderr], [0, "", ""]);
});

test("an error fails open with the message on stderr", () => {
  const result = runMain("() => { throw new Error('broken'); }");
  assert.deepEqual([result.status, result.stdout], [0, ""]);
  assert.match(result.stderr, /broken/);
});

test("a payload that is no JSON and a --field without a path fail open", () => {
  for (const args of [
    ["--field", "tool_input.command"],
    ["--field"],
    ["--field", "--skip-if", "x"],
  ]) {
    const result = runMain("(args, input) => block(input())", args, "not json");
    assert.deepEqual([result.status, result.stdout], [0, ""], args.join(" "));
    assert.match(result.stderr, /JSON|dot path/);
  }
});
