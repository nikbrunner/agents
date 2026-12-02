import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "vite-plus/test";
import { lint, loadRules } from "./lib/voice.ts";
import { checks } from "./voice.ts";

const RULES = await loadRules();
const ALL = ["reply", "document", "procedure"];
const F = "```";

const CASES: [string, string[], [string, string][]][] = [
  ["We leverage the cache.", ["reply"], [["hard", "leverage"]]],
  ["It works — mostly.", ["reply"], [["hard", "dash"]]],
  ["It works – mostly.", ["document"], [["hard", "dash"]]],
  ["Run it -- then stop.", ["document"], [["hard", "dash"]]],
  ["It works — mostly.", ["procedure"], []],
  ["From 2020–2024, pages 10 – 20.", ALL, []],
  ["---\nname: x\ndescription: a — b -- c\n---\nBody text.", ALL, []],
  ["| a | b |\n| --- | :---: |\n| x | — |\n", ALL, []],
  ["Text one.\n\n---\n\nMore text.", ALL, []],
  [`${F}bash\nleverage — x -- y\n${F}\nPlain.`, ALL, []],
  [
    `${F}markdown\nWe leverage it.\n${F}bash\nleverage -- y\n${F}\n${F}\n`,
    ["reply"],
    [["hard", "leverage"]],
  ],
  ["Use `leverage` and `—` here.", ALL, []],
  ['A "leverage" in double quotes counts.', ["reply"], [["hard", "leverage"]]],
  ["See https://x.com/leverage—y, [a](https://a.b/leverage) and ~/a/b—c.", ALL, []],
  ["It may have failed.", ALL, []],
  ["Let’s dive in.", ["reply"], [["hard", "run-up"]]],
  ["You're absolutely right.", ["reply"], [["hard", "absolutely right"]]],
  ["It is not just a bug but a design flaw.", ["reply"], [["hard", "not just X but Y"]]],
  [
    "Want me to commit? Let me know if that works.",
    ["reply"],
    [["advisory", "chat residue (question)"]],
  ],
  ["This could potentially work.", ["reply"], []],
  [
    "This could potentially work, to be fair.",
    ["reply"],
    [
      ["advisory", "could potentially"],
      ["advisory", "hedge phrase"],
    ],
  ],
  [
    "Check the file. Verify the hash.",
    ["procedure"],
    [["advisory", "check/verify/confirm/validate"]],
  ],
  ["Check the file. Check the hash.", ["procedure"], []],
  ["Check the file. Verify the hash.", ["reply"], []],
  ["Spin up the server.", ["procedure"], [["hard", "spin up"]]],
  ["Spin up the server.", ["reply"], []],
  [
    "We perform an analysis of the logs.",
    ["document"],
    [["advisory", "action frozen into a noun"]],
  ],
  [Array(26).fill("word").join(" ") + ".", ["reply"], [["advisory", "sentence length"]]],
  [Array(21).fill("word").join(" ") + ".", ["document"], []],
  [
    Array(21).fill("word").join(" ") + ".",
    ["document", "procedure"],
    [["advisory", "sentence length"]],
  ],
  ["The cat sat. The dog ran. The bird flew.", ["reply"], [["advisory", "same opening"]]],
  [
    "Honestly? It works. We look, honestly, fine.",
    ["reply"],
    [["hard", "Honestly? / Look, at a sentence start"]],
  ],
  ["It's not ready, but close. It is not in the diff, but in the stash.", ["reply"], []],
  ["This is not a bug, it's a feature.", ["reply"], [["hard", "it's not X, it's Y"]]],
  ["Should I continue with step 2?", ["reply"], [["advisory", "chat residue (question)"]]],
  ["Of course, that breaks the build. Absolutely, go ahead.", ["reply"], []],
  ["Certainly! Here it is.", ["reply"], [["hard", "Certainly! opener"]]],
  ["Run it --\nthen stop.", ["reply"], [["hard", "dash"]]],
  ["A short –\nwrap.", ["reply"], [["hard", "dash"]]],
  ["We are _leveraging_ it.", ["reply"], [["hard", "leverage"]]],
  [
    "We leverage/utilize it, and/or more.",
    ["reply"],
    [
      ["hard", "leverage"],
      ["hard", "utilize"],
    ],
  ],
  ["See ~/a/leverage, ./b/utilize, /x/leverage and docs/leverage.md.", ["reply"], []],
  ["Use `leverage\nit` here.", ["reply"], []],
  ["From 2020—2024.", ["reply"], []],
];

const key = ([severity, rule]: [string, string]) => `${severity}: ${rule}`;

test("every case reports exactly its expected findings", () => {
  for (const [text, scopes, expected] of CASES) {
    const got = new Set(lint(text, checks, RULES, scopes).map((f) => key([f.severity, f.rule])));
    assert.deepEqual(
      [...got].sort(),
      expected.map(key).sort(),
      `${JSON.stringify(text)} ${scopes}`,
    );
  }
});

test("findings sort by line, hard before advisory", () => {
  const found = lint("Want me to commit? We leverage it.\n\nIt works — mostly.", checks, RULES, [
    "reply",
  ]);
  assert.deepEqual(
    found.map((f) => [f.line, f.severity]),
    [
      [1, "hard"],
      [1, "advisory"],
      [3, "hard"],
    ],
  );
});

const cli = (input: string, args: string[]) =>
  spawnSync(process.execPath, [new URL("./voice.ts", import.meta.url).pathname, ...args], {
    input,
    encoding: "utf8",
  });

test("the cli blocks on a hard finding with the reason on stderr", () => {
  const found = cli("We leverage it. Want me to commit?", ["--scope", "reply"]);
  assert.deepEqual(
    [found.status, found.stdout, found.stderr],
    [
      2,
      "",
      "Voice findings in the reply (nbr-voice): leverage → use. Rewrite those sentences in plain" +
        " words and send the reply again. A phrase you discuss rather than use goes in backticks." +
        " Also worth a look while you rewrite: Want me to → ask the one question that blocks, or" +
        " cut it.\n",
    ],
  );
});

test("advisory findings alone exit 0 and go to stderr one per line", () => {
  const plain = cli("Want me to commit?", ["--scope", "reply"]);
  assert.deepEqual(
    [plain.status, plain.stdout, plain.stderr],
    [
      0,
      "",
      '-:1: advisory: chat residue (question): "Want me to" → ask the one question that blocks, or cut it\n',
    ],
  );
  const clean = cli("It works.", ["--scope", "reply"]);
  assert.deepEqual([clean.status, clean.stdout, clean.stderr], [0, "", ""]);
});

test("with --json the cli prints every finding on stdout and still blocks", () => {
  const found = cli("We leverage it.", ["--json", "--scope", "reply"]);
  assert.equal(found.status, 2);
  assert.match(found.stderr, /^Voice findings in the reply/);
  assert.deepEqual(JSON.parse(found.stdout)[0], {
    file: "-",
    severity: "hard",
    rule: "leverage",
    line: 1,
    match: "leverage",
    use: "use",
  });
  const plain = cli("Want me to commit?", ["--json", "--scope", "reply"]);
  assert.deepEqual([plain.status, plain.stderr], [0, ""]);
  assert.equal(JSON.parse(plain.stdout)[0].rule, "chat residue (question)");
});

test("as a Stop hook the cli reads the reply and skips a reply already sent back", () => {
  const stop = (active: boolean) =>
    cli(JSON.stringify({ stop_hook_active: active, last_assistant_message: "We leverage it." }), [
      "--scope",
      "reply",
      "--field",
      "last_assistant_message",
      "--skip-if",
      "stop_hook_active",
    ]);
  assert.equal(stop(false).status, 2);
  assert.deepEqual([stop(true).status, stop(true).stdout, stop(true).stderr], [0, "", ""]);
});

test("a document names the line of each hard finding and leaves the advisory ones out", () => {
  const found = cli("One.\n\nWe leverage it. We perform an analysis of the logs.", [
    "--scope",
    "document",
  ]);
  assert.equal(found.status, 2);
  assert.equal(
    found.stderr,
    'Voice findings in the text (nbr-voice): line 3: "leverage" → use. Fix them with a follow-up' +
      " edit. A phrase you discuss rather than use goes in backticks.\n",
  );
});
