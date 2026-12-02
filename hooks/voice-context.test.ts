import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { voiceContext } from "./voice-context.ts";

function fakeHome(files: Record<string, string>): string {
  const home = mkdtempSync(join(tmpdir(), "voice-context-"));
  for (const [path, content] of Object.entries(files)) {
    const file = join(home, ".agents/skills/nbr-voice", path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, content);
  }
  return home;
}

test("the context holds the intro, the body without frontmatter and the conversation guide", () => {
  const home = fakeHome({
    "SKILL.md": "---\nname: nbr-voice\n---\n\n# Voice\n\nbody\n---\nrule\n\n",
    "references/conversation.md": "# Conversation\n\nguide\n",
  });
  try {
    assert.equal(
      voiceContext(home),
      `The nbr-voice skill is in force for this session, so it needs no Skill call; its folder is ${home}/.agents/skills/nbr-voice.\n\n\n# Voice\n\nbody\n---\nrule\n\n# Conversation\n\nguide`,
    );
  } finally {
    rmSync(home, { recursive: true });
  }
});

test("a SKILL.md without frontmatter stays whole", () => {
  const home = fakeHome({ "SKILL.md": "# Voice\n" });
  try {
    assert.match(voiceContext(home)!, /\.\n\n# Voice\n\n$/);
  } finally {
    rmSync(home, { recursive: true });
  }
});

test("a missing SKILL.md gives nothing, and the cli exits 0 without output", () => {
  const home = fakeHome({});
  try {
    assert.equal(voiceContext(home), null);
    const result = spawnSync(
      process.execPath,
      [new URL("./voice-context.ts", import.meta.url).pathname],
      { encoding: "utf8", env: { ...process.env, HOME: home } },
    );
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
  } finally {
    rmSync(home, { recursive: true });
  }
});

test("the shipped skill and guide stay under the 10,000-character cap on hook context", () => {
  const home = mkdtempSync(join(tmpdir(), "voice-context-"));
  try {
    mkdirSync(join(home, ".agents"));
    symlinkSync(
      new URL("../home/.agents/skills", import.meta.url).pathname,
      join(home, ".agents/skills"),
    );
    const result = spawnSync(
      process.execPath,
      [new URL("./voice-context.ts", import.meta.url).pathname],
      { encoding: "utf8", env: { ...process.env, HOME: home } },
    );
    assert.equal(result.status, 0);
    assert.match(result.stdout, /^The nbr-voice skill is in force/);
    assert.ok(result.stdout.length < 10_000, `${result.stdout.length} characters`);
  } finally {
    rmSync(home, { recursive: true });
  }
});
