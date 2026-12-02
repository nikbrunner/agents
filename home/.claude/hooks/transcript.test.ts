import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { fromNik, lastTurn } from "./transcript.ts";

const dir = mkdtempSync(join(tmpdir(), "transcript-"));
let count = 0;
function transcript(entries: unknown[]): string {
  const path = join(dir, `t${++count}.jsonl`);
  writeFileSync(
    path,
    entries.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n") + "\n",
  );
  return path;
}
const user = (content: unknown, extra = {}) => ({
  type: "user",
  message: { content },
  ...extra,
});
const bash = (command: string) => ({
  type: "assistant",
  message: { content: [{ type: "tool_use", name: "Bash", input: { command } }] },
});

test("injected prompts are not Nik's", () => {
  assert.equal(fromNik("Fix the build."), true);
  assert.equal(fromNik("  <system-reminder>x</system-reminder>"), false);
  assert.equal(fromNik("Stop hook feedback: ..."), false);
});

test("the last turn is Nik's last prompt with the Bash commands that answered it", () => {
  const path = transcript([
    user("Older prompt."),
    bash("echo old"),
    user([{ type: "text", text: " Fix the build. " }, { type: "image" }]),
    bash("npm test"),
    user([{ type: "tool_result", content: "ok" }]),
    { type: "assistant", message: { content: [{ type: "text", text: "Done." }] } },
    { type: "system" },
    bash("git status"),
    user("<task-notification>done</task-notification>"),
    user("Caveat: injected", { isMeta: true }),
    "not json",
  ]);
  assert.deepEqual(lastTurn(path), {
    prompt: "Fix the build.",
    commands: ["git status", "npm test"],
  });
});

test("shell-mode entries are skipped for the prompt before them", () => {
  const path = transcript([
    user("Fix the build."),
    user("<bash-input>git status</bash-input>"),
    user("<bash-stdout>On branch main</bash-stdout><bash-stderr></bash-stderr>"),
    user("<bash-stderr>fatal</bash-stderr>"),
  ]);
  assert.deepEqual(lastTurn(path), { prompt: "Fix the build.", commands: [] });
});

test("a transcript without a prompt from Nik has no last turn", () => {
  assert.equal(lastTurn(transcript([bash("ls"), user("[Request interrupted by user]")])), null);
});
