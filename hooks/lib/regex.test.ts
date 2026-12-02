import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { escape } from "./regex.ts";

test("escape makes the syntax characters literal in a u-flag regex", () => {
  const text = "a.b*c+(d)[e]{f}|g/h\\i^j$k?-~`";
  assert.ok(new RegExp(`^${escape(text)}$`, "u").test(text));
});
