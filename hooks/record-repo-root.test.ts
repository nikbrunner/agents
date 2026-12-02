import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";

const cli = new URL("./record-repo-root.ts", import.meta.url).pathname;

function withBic(
  script: string | null,
  check: (bin: string, run: () => ReturnType<typeof spawnSync>) => void,
) {
  const bin = mkdtempSync(join(tmpdir(), "record-repo-root-"));
  try {
    if (script !== null) writeFileSync(join(bin, "bic"), script, { mode: 0o755 });
    check(bin, () =>
      spawnSync(process.execPath, [cli], { encoding: "utf8", env: { PATH: bin }, cwd: bin }),
    );
  } finally {
    rmSync(bin, { recursive: true });
  }
}

test("it runs `bic record` and prints nothing", () => {
  withBic('#!/bin/sh\necho "$@" > ran\n', (bin, run) => {
    const result = run();
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
    assert.ok(existsSync(join(bin, "ran")));
  });
});

test("it exits 0 without bic on PATH", () => {
  withBic(null, (_bin, run) => {
    const result = run();
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
  });
});

test("it exits 0 and stays silent when bic fails", () => {
  withBic("#!/bin/sh\necho boom >&2\nexit 1\n", (_bin, run) => {
    const result = run();
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
  });
});
