import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { answer } from "./big-rocks.ts";

const root = mkdtempSync(join(tmpdir(), "big-rocks-glue-"));
const transcript = join(root, "t.jsonl");
writeFileSync(
  transcript,
  [
    { type: "user", message: { content: "Why does the build fail?" } },
    { type: "user", message: { content: [{ type: "tool_result", content: "log" }] } },
    { type: "user", message: { content: "<system-reminder>x</system-reminder>" } },
  ]
    .map((e) => JSON.stringify(e))
    .join("\n"),
);
const FAIL = '{"ok": false, "reason": "Lead with the cause."}';
const payload = {
  transcript_path: transcript,
  last_assistant_message: "Some context.\n\nThe cause.",
};

const REASON =
  "Big rocks first (nbr-voice): Lead with the cause. Rewrite the reply top-down from its big rocks," +
  " leave out what the prompt did not ask for, and send it again.";

test("a verdict against the reply sends it back with the judge's reason", async () => {
  let asked = "";
  const reason = await answer(payload, async (question) => ((asked = question), FAIL));
  assert.equal(reason, REASON);
  assert.match(asked, /<prompt>\nWhy does the build fail\?\n<\/prompt>/);
  assert.match(asked, /<reply>\nSome context\.\n\nThe cause\.\n<\/reply>/);
});

test("a pass, an empty reply, a missing transcript, a continued turn and a failing judge give nothing", async () => {
  assert.equal(await answer(payload, async () => '{"ok": true}'), null);
  assert.equal(await answer({ ...payload, transcript_path: undefined }, async () => FAIL), null);
  assert.equal(await answer({ ...payload, last_assistant_message: " " }, async () => FAIL), null);
  assert.equal(await answer({ ...payload, stop_hook_active: true }, async () => FAIL), null);
  assert.equal(
    await answer(payload, async () => {
      throw new Error("timed out");
    }),
    null,
  );
});

test("the judge reads every text of the turn, the text before a tool call included", async () => {
  const turn = join(root, "turn.jsonl");
  writeFileSync(
    turn,
    [
      { type: "user", message: { content: "Were these reviewed?" } },
      {
        type: "assistant",
        message: {
          content: [
            { type: "text", text: "No, they were not." },
            { type: "tool_use", name: "Agent", input: {} },
          ],
        },
      },
      { type: "user", message: { content: [{ type: "tool_result", content: "launched" }] } },
      { type: "assistant", message: { content: [{ type: "text", text: "The review runs." }] } },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n"),
  );
  let asked = "";
  const run = (last: string) =>
    answer({ transcript_path: turn, last_assistant_message: last }, async (question) => {
      asked = question;
      return '{"ok": true}';
    });
  await run("The review runs.");
  assert.match(asked, /<reply>\nNo, they were not\.\n\nThe review runs\.\n<\/reply>/);
  await run("A text the transcript lacks.");
  assert.match(asked, /The review runs\.\n\nA text the transcript lacks\.\n<\/reply>/);
});

test("two judges run, the reply goes back only when both fail it, and each run is logged with the model", async () => {
  const withModel = join(root, "model.jsonl");
  writeFileSync(
    withModel,
    [
      { type: "user", message: { content: "Why does the build fail?" } },
      {
        type: "assistant",
        message: { model: "claude-test-1", content: [{ type: "text", text: "x" }] },
      },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n"),
  );
  const logged: unknown[] = [];
  const split = () => {
    let n = 0;
    return async () => (n++ === 0 ? FAIL : '{"ok": true}');
  };
  const run = (ask: () => Promise<string>) =>
    answer({ ...payload, transcript_path: withModel }, ask, (entry) => logged.push(entry));
  assert.equal(await run(split()), null);
  assert.equal(await run(async () => FAIL), REASON);
  assert.equal(
    await run(async () => {
      throw new Error("timed out");
    }),
    null,
  );
  assert.deepEqual(logged, [
    {
      verdicts: ["fail", "pass"],
      sent_back: false,
      reason: "Lead with the cause.",
      model: "claude-test-1",
    },
    {
      verdicts: ["fail", "fail"],
      sent_back: true,
      reason: "Lead with the cause.",
      model: "claude-test-1",
    },
    { verdicts: ["error", "error"], sent_back: false, model: "claude-test-1" },
  ]);
});

test("a turn an agent's hand-back started is not judged", async () => {
  const handBack = join(root, "hand-back.jsonl");
  writeFileSync(
    handBack,
    [
      { type: "user", message: { content: "Why does the build fail?" } },
      {
        type: "user",
        isMeta: true,
        message: { content: "Another Claude session sent a message:\n<agent-message>done" },
      },
      {
        type: "user",
        isMeta: true,
        message: { content: [{ type: "text", text: "Base directory for this skill: /x" }] },
      },
    ]
      .map((e) => JSON.stringify(e))
      .join("\n"),
  );
  assert.equal(await answer({ ...payload, transcript_path: handBack }, async () => FAIL), null);
});

test("the cli runs claude in the temp dir and exits 2 with the reason on stderr", () => {
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "claude"),
    `#!/bin/sh\ncat > /dev/null\npwd > "${root}/cwd"\necho "$*" > "${root}/args"\necho '${FAIL}'\n`,
  );
  chmodSync(join(bin, "claude"), 0o755);
  const run = (input: string) =>
    spawnSync(process.execPath, [new URL("./big-rocks.ts", import.meta.url).pathname], {
      input,
      encoding: "utf8",
      cwd: root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    });
  const result = run(JSON.stringify(payload));
  assert.deepEqual([result.status, result.stdout, result.stderr], [2, "", REASON + "\n"]);
  assert.equal(readFileSync(join(root, "cwd"), "utf8").trim(), realpathSync(tmpdir()));
  assert.equal(
    readFileSync(join(root, "args"), "utf8").trim(),
    '-p --model sonnet --settings {"disableAllHooks": true} --no-session-persistence',
  );
  assert.deepEqual([run("not json").status, run("not json").stdout], [0, ""]);
});
