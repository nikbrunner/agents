import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { check, loadGuards } from "./secret-wrapper.ts";

const config = join(mkdtempSync(join(tmpdir(), "secret-wrapper-")), "secret-wrappers");
writeFileSync(
  config,
  "# shop API\npass://Nik/.env/SHOP_ ~/repos/shop/scripts/shop-api.sh\nSHOP_API_TOKEN ~/repos/shop/scripts/shop-api.sh\n\nbroken-line\n",
);
const guards = loadGuards(config);
const decision = (command: string) => check(command, guards)?.decision ?? null;

test("the config gives one guard per line, comments and broken lines skipped", () => {
  assert.deepEqual(guards, [
    { secret: "pass://Nik/.env/SHOP_", wrapper: "~/repos/shop/scripts/shop-api.sh" },
    { secret: "SHOP_API_TOKEN", wrapper: "~/repos/shop/scripts/shop-api.sh" },
  ]);
  assert.deepEqual(loadGuards("/nonexistent/secret-wrappers"), []);
});

test("a command that names a guarded secret is denied", () => {
  for (const command of [
    `curl -u "me:$(pass read pass://Nik/.env/SHOP_API_TOKEN)" https://shop.example/api`,
    "echo $SHOP_API_TOKEN",
    "cat <<'EOF'\nSHOP_API_TOKEN\nEOF",
  ]) {
    assert.equal(decision(command), "deny", command);
  }
});

test("the reason points to the wrapper", () => {
  assert.equal(
    check("echo $SHOP_API_TOKEN", guards)?.reason,
    "This command names SHOP_API_TOKEN. Run ~/repos/shop/scripts/shop-api.sh instead; it keeps the secret out of commands and output.",
  );
});

test("a command that runs the wrapper passes", () => {
  for (const command of [
    "SHOP_API_TOKEN=x ~/repos/shop/scripts/shop-api.sh issues",
    "bash shop-api.sh issues # uses SHOP_API_TOKEN",
    "cd /tmp && shop-api.sh issues --token-from pass://Nik/.env/SHOP_API_TOKEN",
  ]) {
    assert.equal(decision(command), null, command);
  }
});

test("a command without a guarded secret passes, and so does everything without a config", () => {
  assert.equal(decision("curl https://shop.example/api"), null);
  assert.equal(check("echo $SHOP_API_TOKEN", []), null);
});

test("the cli takes the config and blocks with the reason on stderr", () => {
  const result = spawnSync(
    process.execPath,
    [new URL("./secret-wrapper.ts", import.meta.url).pathname, "--config", config],
    { input: "echo $SHOP_API_TOKEN", encoding: "utf8" },
  );
  assert.deepEqual([result.status, result.stdout], [2, ""]);
  assert.match(result.stderr, /^This command names SHOP_API_TOKEN\./);
});
