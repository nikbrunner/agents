import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { written } from "./voice-docs.ts";

const dir = mkdtempSync(join(tmpdir(), "voice-docs-"));
const hook = (tool_input: object) =>
  spawnSync(process.execPath, [new URL("./voice-docs.ts", import.meta.url).pathname], {
    input: JSON.stringify({ tool_name: "Edit", tool_input }),
    encoding: "utf8",
  });
const file = (name: string, text: string) => {
  const path = join(dir, name);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
  return path;
};

test("the written text is the content, the new string, or each edit's new string", () => {
  assert.deepEqual(written({ content: "a", new_string: "b" }), ["a"]);
  assert.deepEqual(written({ content: "" }), [""]);
  assert.deepEqual(written({ new_string: "b" }), ["b"]);
  assert.deepEqual(written({ edits: [{ new_string: "c" }, {}] }), ["c", ""]);
  assert.deepEqual(written({}), []);
});

test("a hard finding in the written text exits 2 and names the file", () => {
  const path = file("notes.md", "We leverage it.\n\nWe utilize it.\n");
  const result = hook({ file_path: path, old_string: "x", new_string: "We utilize it." });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(
    result.stderr,
    /^Voice findings in the text \(nbr-voice\): notes\.md line 3: "utilize" → [^\n]+\. Fix them with a follow-up edit\./,
  );
  assert.doesNotMatch(result.stderr, /line 1/);
});

test("procedure files lint with the procedure scope as well", () => {
  const text = "Kick off the tests.\n";
  const doc = hook({ file_path: file("guide.md", text), content: text });
  const skill = hook({ file_path: file("skills/a/SKILL.md", text), content: text });
  assert.equal(doc.status, 0);
  assert.equal(skill.status, 2, skill.stderr);
});

test("other files, ignored files, blank text and advisory findings pass silently", () => {
  const long = Array.from({ length: 60 }, () => "word").join(" ") + ".";
  for (const tool_input of [
    { file_path: file("a.ts", "We utilize it."), content: "We utilize it." },
    { file_path: file("CHANGELOG.md", "We utilize it."), content: "We utilize it." },
    { file_path: file("blank.md", "We utilize it."), content: "  \n" },
    { file_path: file("long.md", long), content: long },
  ]) {
    const result = hook(tool_input);
    assert.deepEqual(
      [result.status, result.stdout, result.stderr],
      [0, "", ""],
      tool_input.file_path,
    );
  }
});

test("a bad payload fails open", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./voice-docs.ts", import.meta.url).pathname],
    {
      input: "not json",
      encoding: "utf8",
    },
  );
  assert.deepEqual([result.status, result.stdout], [0, ""]);
});
