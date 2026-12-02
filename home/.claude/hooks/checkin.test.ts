import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { CHECKIN } from "../../../hooks/checkin.ts";
import { isoLocal } from "../../../hooks/lib/checkin-flags.ts";

const root = mkdtempSync(join(tmpdir(), "checkin-glue-"));
const bin = join(root, "bin");
mkdirSync(bin);
writeFileSync(join(bin, "ical"), "#!/bin/sh\necho '[]'\n");
chmodSync(join(bin, "ical"), 0o755);

let count = 0;
const stateFile = (state?: object) => {
  const path = join(root, `state-${++count}.json`);
  if (state) writeFileSync(path, JSON.stringify(state));
  return path;
};
const readState = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const flags = (state: string) => ["--state", state, "--calendar", "Work", "--ledger-dir", root];
const hook = (args: string[], payload: object) =>
  spawnSync(process.execPath, [new URL("./checkin.ts", import.meta.url).pathname, ...args], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
const transcript = (prompt: string, ...commands: string[]) => {
  const path = join(root, `t${++count}.jsonl`);
  const entries = [
    { type: "user", message: { content: prompt } },
    ...commands.map((command) => ({
      type: "assistant",
      message: { content: [{ type: "tool_use", name: "Bash", input: { command } }] },
    })),
    { type: "user", message: { content: "<task-notification>x</task-notification>" } },
  ];
  writeFileSync(path, entries.map((e) => JSON.stringify(e)).join("\n"));
  return path;
};
const PENDING = { session_id: "S", flags: ["no-block"] };

test("a prompt from Nik records his time and clears the pending flags of his session", () => {
  const state = stateFile({ pending: PENDING });
  const result = hook(["prompt", ...flags(state)], { prompt: "fix it", session_id: "S" });
  assert.deepEqual([result.status, result.stdout], [0, ""]);
  assert.equal(readState(state).pending, null);
  assert.ok(readState(state).last_nik);
});

test("a prompt Claude Code injected never reaches the check-in", () => {
  const state = stateFile();
  const result = hook(["prompt", ...flags(state)], {
    prompt: "<task-notification>done</task-notification>",
    session_id: "S",
  });
  assert.deepEqual([result.status, result.stdout], [0, ""]);
  assert.equal(existsSync(state), false);
});

test("a dropped check-in blocks the prompt without echoing it", () => {
  const state = stateFile({ last_nik: isoLocal(new Date(Date.now() - 5 * 60_000)) });
  const result = hook(["prompt", ...flags(state)], { prompt: CHECKIN, session_id: "S" });
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), {
    decision: "block",
    reason: "",
    hookSpecificOutput: { hookEventName: "UserPromptSubmit", suppressOriginalPrompt: true },
  });
});

test("a crashed check-in still hands Bob checkin.md as additional context", () => {
  const result = hook(["prompt"], { prompt: CHECKIN, session_id: "S" });
  assert.equal(result.status, 0);
  const { hookSpecificOutput } = JSON.parse(result.stdout);
  assert.equal(hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.match(hookSpecificOutput.additionalContext, /^# Bob check-in[\s\S]*\nhook failed: /);
});

test("a held check-in blocks the stop once when no ical add or update ran", () => {
  const state = stateFile({ pending: PENDING });
  const stop = (payload: object) => hook(["stop", ...flags(state)], payload);
  const path = transcript(CHECKIN, "echo hi");
  assert.equal(stop({ session_id: "S", transcript_path: path, stop_hook_active: true }).stdout, "");
  assert.equal(stop({ session_id: "other", transcript_path: path }).stdout, "");
  const held = stop({ session_id: "S", transcript_path: path });
  assert.equal(held.status, 0);
  assert.deepEqual(JSON.parse(held.stdout), {
    decision: "block",
    reason:
      "The check-in digest raised no-block, and no `ical add` or `ical update` ran. Bring the time" +
      " blocks in line with the digest's sessions and ledger, then finish the check-in.",
  });
  assert.equal(stop({ session_id: "S", transcript_path: path }).stdout, "");
});

test("a stop passes when ical ran or the turn was no check-in", () => {
  for (const path of [transcript(CHECKIN, "ical add -c Work x"), transcript("fix it", "echo hi")]) {
    const state = stateFile({ pending: PENDING });
    const result = hook(["stop", ...flags(state)], { session_id: "S", transcript_path: path });
    assert.deepEqual([result.status, result.stdout], [0, ""]);
  }
});

test("the transcript is read only for a held check-in", () => {
  const result = hook(["stop", ...flags(stateFile())], {
    session_id: "S",
    transcript_path: join(root, "missing.jsonl"),
  });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
});
