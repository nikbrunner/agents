// Runs every voice check on prose at once: voice-patterns, sentence-length and same-opening.
//
//   voice.ts [files] [--scope <scope>]... [--path <file>] [--fragments] [--json] [--rules <rules.ts>]
//
// The flags are those of lib/voice.ts. clear-and-warm needs the prompt as well and runs on its own.
import { run } from "./lib/cli.ts";
import { voiceMain } from "./lib/voice.ts";
import { check as sameOpening } from "./same-opening.ts";
import { check as sentenceLength } from "./sentence-length.ts";
import { check as patterns } from "./voice-patterns.ts";

export const checks = [patterns, sentenceLength, sameOpening];

if (import.meta.main) run(voiceMain(checks));
