// Advises merging or changing the subject when several sentences in a row open with the same word.
//
//   same-opening.ts [files] [--scope <scope>]... [--path <file>] [--fragments] [--json] [--rules <rules.ts>]
//
// The flags are those of lib/voice.ts; the run length is checks.same_opening in rules.ts. Each
// paragraph reports its first run only.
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
  const opening = rules.checks?.same_opening;
  if (!opening || !applies(opening, scopes)) return [];
  const length = opening.run ?? 3;
  const raw: Raw[] = [];
  for (const [start, unit] of units(masked)) {
    if (!keep(start)) continue;
    const parts = sentences(unit);
    const firsts = parts.map((s) => (wordsIn(s)[0] ?? "").toLowerCase());
    for (let i = 0; i <= firsts.length - length; i++) {
      if (firsts[i] && new Set(firsts.slice(i, i + length)).size === 1) {
        raw.push({
          entry: opening,
          name: "same opening",
          pos: start,
          match: snippet(parts[i]),
          use: `${length} sentences open with '${firsts[i]}': merge or change the subject`,
        });
        break;
      }
    }
  }
  return raw;
};

if (import.meta.main) run(voiceMain([check]));
