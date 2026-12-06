import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { fromNik, lastTurn, recentExchanges } from "./transcript.ts";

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

const says = (text: string) => ({
  type: "assistant",
  message: { content: [{ type: "text", text }] },
});

test("recent exchanges are the last prompts and their final replies, oldest first, without the current turn", () => {
  const path = transcript([
    user("One."),
    says("Reply one."),
    user("Two."),
    says("Working on it."),
    bash("ls"),
    user([{ type: "tool_result", content: "ok" }]),
    says("Reply two, before feedback."),
    user("Stop hook feedback: rewrite"),
    says("Reply two, rewritten."),
    user("<system-reminder>x</system-reminder>"),
    user("Skill body", { isMeta: true }),
    user([{ type: "text", text: " Three. " }, { type: "image" }]),
    says("Reply three."),
    user("<bash-input>ls</bash-input>"),
    user("Four."),
    says("Reply four."),
    "not json",
    user("Current."),
    says("Current reply."),
  ]);
  assert.deepEqual(recentExchanges(path), [
    { prompt: "Two.", reply: "Reply two, rewritten." },
    { prompt: "Three.", reply: "Reply three." },
    { prompt: "Four.", reply: "Reply four." },
  ]);
  assert.deepEqual(recentExchanges(path, 1), [{ prompt: "Four.", reply: "Reply four." }]);
  assert.deepEqual(recentExchanges(path, 0), []);
  assert.equal(recentExchanges(path, 10).length, 4);
});

test("an agent's hand-back as the current turn is excluded, and an exchange without a reply is left out", () => {
  const path = transcript([
    user("Silent."),
    user("Spoken."),
    says("Reply."),
    user("Current."),
    says("Working."),
    user("Another Claude session sent a message:\n<agent-message>done", { isMeta: true }),
    says("Hand-back reply."),
  ]);
  assert.deepEqual(recentExchanges(path), [
    { prompt: "Spoken.", reply: "Reply." },
    { prompt: "Current.", reply: "Working." },
  ]);
});

test("long prompts and replies are cut with an ellipsis", () => {
  const path = transcript([
    user("p".repeat(600)),
    says("r".repeat(1200)),
    user("Short."),
    says("Short reply."),
    user("Current."),
  ]);
  const [long, short] = recentExchanges(path);
  assert.equal(long.prompt, "p".repeat(500) + "…");
  assert.equal(long.reply, "r".repeat(1000) + "…");
  assert.deepEqual(short, { prompt: "Short.", reply: "Short reply." });
});

test("a transcript with one turn has no recent exchanges", () => {
  assert.deepEqual(recentExchanges(transcript([user("Only."), says("Reply.")])), []);
  assert.deepEqual(recentExchanges(transcript([])), []);
});

test("a transcript without a prompt from Nik has no last turn", () => {
  assert.equal(lastTurn(transcript([bash("ls"), user("[Request interrupted by user]")])), null);
});
