// Advises splitting a sentence longer than the active scopes allow (the lowest limit wins).
//
//   sentence-length.ts [files] [--scope <scope>]... [--path <file>] [--fragments] [--json] [--rules <rules.ts>]
//
// The flags are those of lib/voice.ts; the limits are checks.sentence_length in rules.ts.
import { run } from "./lib/cli.ts";
import {
  applies,
  type Check,
  type Raw,
  sentences,
  snippet,
  units,
  voiceMain,
  wordsIn,
} from "./lib/voice.ts";

export const check: Check = (masked, rules, scopes, keep) => {
  const length = rules.checks?.sentence_length;
  if (!length || !applies(length, scopes)) return [];
  const limits = Object.entries(length.max_words ?? {})
    .filter(([scope]) => scopes.has(scope))
    .map(([, words]) => words);
  const limit = limits.length ? Math.min(...limits) : 0;
  if (!limit) return [];
  const raw: Raw[] = [];
  for (const [start, unit] of units(masked)) {
    if (!keep(start)) continue;
    for (const sentence of sentences(unit)) {
      const count = wordsIn(sentence).length;
      if (count > limit) {
        raw.push({
          entry: length,
          name: "sentence length",
          pos: start,
          match: snippet(sentence),
          use: `split it: ${count} words, limit ${limit}`,
        });
      }
    }
  }
  return raw;
};

if (import.meta.main) run(voiceMain([check]));
