import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { check as patterns } from "../voice-patterns.ts";
import { checks } from "../voice.ts";
import {
  documentReason,
  documentScopes,
  fragmentSpans,
  ignored,
  lint,
  lintFragments,
  loadRules,
  mask,
  reason,
  sentences,
  units,
} from "./voice.ts";

const RULES = await loadRules();
const F = "```";

test("masking keeps offsets and line numbers", () => {
  const text = "---\ntitle: x\n---\nSee `code`, [a](https://x.io/y) and ~/a/b.\n";
  const masked = mask(text);
  assert.equal(masked.length, text.length);
  assert.equal(masked.split("\n").length, text.split("\n").length);
  assert.equal(masked.trim(), "See       , [a                  and");
});

test("a markdown fence stays checked, other fences are masked", () => {
  assert.match(mask(`${F}md\nWe leverage it.\n${F}\n`), /We leverage it\./);
  assert.doesNotMatch(mask(`${F}bash\nleverage\n${F}\n`), /leverage/);
  assert.doesNotMatch(mask(`${F}markdown\n${F}bash\nleverage\n${F}\n${F}\n`), /leverage/);
});

test("paths are masked, and/or stays prose", () => {
  assert.equal(mask("and/or ./a/b x.md/y docs/a.md").trim(), "and/or       x.md/y");
});

test("units split at blank lines, list items and quotes, and skip table rows", () => {
  assert.deepEqual(units("# Head\nOne\ntwo.\n\n- item\n| a | b |\n> quote"), [
    [0, "Head One two."],
    [17, "item"],
    [34, "quote"],
  ]);
});

test("sentences break before a capital or digit", () => {
  assert.deepEqual(sentences("One. Two! (Three) 4 items. e.g. no"), [
    "One.",
    "Two!",
    "(Three) 4 items. e.g. no",
  ]);
});

test("a fragment inside a code fence keeps its fence context", () => {
  const text = `Intro.\n\n${F}bash\nrun -- x\nleverage it\n${F}\n\nWe leverage it.\n`;
  const [spans] = fragmentSpans(text, ["run -- x\nleverage it\n"]);
  assert.deepEqual(lint(text, checks, RULES, ["document"], spans), []);
});

test("a fragment reports only its own findings", () => {
  const text = `Intro.\n\n${F}bash\nrun -- x\nleverage it\n${F}\n\nWe leverage it.\n`;
  const [spans] = fragmentSpans(text, ["We leverage it."]);
  assert.deepEqual(
    lint(text, checks, RULES, ["document"], spans).map((f) => f.rule),
    ["leverage"],
  );
});

test("a short fragment found twice is linted on its own", () => {
  assert.deepEqual(fragmentSpans("A — b. C — d.", ["—"]), [[], ["—"]]);
});

test("the ignore list skips node_modules and CHANGELOG.md", () => {
  assert.ok(ignored("/x/node_modules/a/README.md", RULES.ignore.paths));
  assert.ok(ignored("/x/CHANGELOG.md", RULES.ignore.paths));
  assert.ok(!ignored("/x/README.md", RULES.ignore.paths));
});

test("the scopes of a written file come from its path", () => {
  assert.deepEqual(documentScopes("/x/notes.md"), ["document"]);
  assert.deepEqual(documentScopes("/x/page.mdx"), ["document"]);
  for (const path of [
    "/x/SKILL.md",
    "/x/AGENTS.md",
    "CLAUDE.md",
    "/x/HOW_TO_TEST.md",
    "/x/skills/a/guide.md",
    "skills/notes.md",
  ]) {
    assert.deepEqual(documentScopes(path), ["document", "procedure"], path);
  }
  for (const path of [
    "/x/a.ts",
    "/x/notes.txt",
    "/x/CHANGELOG.md",
    "/x/node_modules/a/README.md",
  ]) {
    assert.equal(documentScopes(path), null, path);
  }
  assert.deepEqual(documentScopes("/x/skills.md"), ["document"]);
});

test("lintFragments lints the file on disk for the written strings only", () => {
  const file = join(mkdtempSync(join(tmpdir(), "voice-")), "notes.md");
  writeFileSync(file, "We leverage it.\n\nWe utilize it.\n");
  assert.deepEqual(
    lintFragments(file, ["We utilize it."], checks, RULES, ["document"]).map((f) => f.line),
    [3],
  );
  assert.deepEqual(
    lintFragments(join(file, "..", "gone.md"), ["We utilize it."], checks, RULES, ["document"]).map(
      (f) => f.rule,
    ),
    ["utilize"],
  );
});

test("a long token without a slash lints in under a second", () => {
  const start = performance.now();
  lint("x".repeat(120_000) + " and a/b", checks, RULES, ["reply", "document", "procedure"]);
  assert.ok(performance.now() - start < 1000);
});

test("with --fragments the cli reports findings inside the written text only", () => {
  const file = join(mkdtempSync(join(tmpdir(), "voice-")), "notes.md");
  writeFileSync(file, "We leverage it.\n\nWe utilize it.\n");
  const result = spawnSync(
    process.execPath,
    [
      new URL("../voice-patterns.ts", import.meta.url).pathname,
      "--json",
      "--fragments",
      "--path",
      file,
    ],
    { input: JSON.stringify(["We utilize it."]), encoding: "utf8" },
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /notes\.md line 3: "utilize"/);
  assert.deepEqual(
    JSON.parse(result.stdout).map((f: { rule: string; line: number }) => [f.rule, f.line]),
    [["utilize", 3]],
  );
});

test("the cli skips an ignored path and fails open on bad flags", () => {
  const cli = (args: string[]) =>
    spawnSync(
      process.execPath,
      [new URL("../voice-patterns.ts", import.meta.url).pathname, ...args],
      {
        input: "We leverage it.",
        encoding: "utf8",
      },
    );
  assert.deepEqual(
    [cli(["--path", "/x/CHANGELOG.md"]).status, cli(["--path", "/x/CHANGELOG.md"]).stdout],
    [0, ""],
  );
  const bad = cli(["--scope", "bogus"]);
  assert.deepEqual([bad.status, bad.stdout], [0, ""]);
  assert.match(bad.stderr, /invalid choice/);
  assert.equal(lint("x", [patterns], RULES, ["reply"]).length, 0);
});

const finding = (severity: string, n: number) => ({
  severity,
  rule: `rule ${n}`,
  line: n,
  match: `m${n}`,
  use: `u${n}`,
});

test("the document reason names the hard findings in the written strings only", async () => {
  const dir = mkdtempSync(join(tmpdir(), "document-reason-"));
  const path = join(dir, "notes.md");
  writeFileSync(path, "We leverage it.\n\nWe utilize it.\n");
  assert.match(
    (await documentReason(path, ["We utilize it.", " "], checks)) ?? "",
    /^Voice findings in the text \(nbr-voice\): notes\.md line 3: "utilize" → /,
  );
  assert.equal(await documentReason(path, ["  "], checks), null);
  assert.equal(await documentReason(join(dir, "a.ts"), ["We utilize it."], checks), null);
});

test("the reply reason keeps the words of the old Stop hook, ten findings at most", () => {
  const hard = Array.from({ length: 12 }, (_, i) => finding("hard", i + 1));
  assert.equal(
    reason(hard, ["reply"]),
    "Voice findings in the reply (nbr-voice): " +
      hard
        .slice(0, 10)
        .map((f) => `${f.match} → ${f.use}`)
        .join("; ") +
      "; and 2 more. Rewrite those sentences in plain words and send the reply again. A phrase" +
      " you discuss rather than use goes in backticks.",
  );
  assert.equal(reason([finding("advisory", 1)], ["reply"]), null);
});
