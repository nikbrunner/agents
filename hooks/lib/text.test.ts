import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { splitLines } from "./text.ts";

test("\\n and \\r\\n split lines", () => {
  assert.deepEqual(splitLines("a\r\nb\n\nc\n"), ["a", "b", "", "c"]);
});

test("ends are kept on request", () => {
  assert.deepEqual(splitLines("a\nb", true), ["a\n", "b"]);
});

test("empty text has no lines", () => {
  assert.deepEqual(splitLines(""), []);
  assert.deepEqual(splitLines("\n"), [""]);
});
