// Finds the word, pattern and synonym-group rules of nbr-voice's rules.ts in prose.
//
//   voice-patterns.ts [files] [--scope <scope>]... [--path <file>] [--fragments] [--json] [--rules <rules.ts>]
//
// The flags are those of lib/voice.ts. A weak advisory rule reports only when two or more distinct
// weak rules hit the same text.
import { run } from "./lib/cli.ts";
import { escape } from "./lib/regex.ts";
import { splitWords } from "./lib/text.ts";
import { applies, type Check, type Raw, type Rules, type Scoped, voiceMain } from "./lib/voice.ts";

type Entry = Scoped & { name: string; use: string; regex?: RegExp; regexes?: [string, RegExp][] };
type RuleSource = Scoped & {
  name?: string;
  use: string;
  forms?: string[];
  pattern?: string;
  caseSensitive?: boolean;
};
type GroupSource = Scoped & { name?: string; note: string; words: (string | string[])[] };

const phrase = (form: string) =>
  splitWords(form)
    .map(escape)
    .join(String.raw`\s+`);

function wordsRegex(forms: string[]): RegExp {
  const alternatives = [...forms]
    .sort((a, b) => b.length - a.length)
    .map(phrase)
    .join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "giu");
}

const compiled = new WeakMap<Rules, Entry[]>();

function entries(rules: Rules): Entry[] {
  let found = compiled.get(rules);
  if (found) return found;
  found = [];
  const ruleSources: RuleSource[] = rules.rule ?? [];
  const groupSources: GroupSource[] = rules.group ?? [];
  for (const entry of ruleSources) {
    if ("forms" in entry && entry.forms) {
      found.push({ ...entry, name: entry.name ?? entry.forms[0], regex: wordsRegex(entry.forms) });
    } else if ("pattern" in entry && entry.pattern) {
      found.push({
        ...entry,
        name: entry.name ?? entry.pattern,
        regex: new RegExp(
          entry.pattern,
          "caseSensitive" in entry && entry.caseSensitive ? "gmu" : "gimu",
        ),
      });
    }
  }
  for (const entry of groupSources) {
    const words = entry.words.map((w: string | string[]) => (typeof w === "string" ? [w] : w));
    const name = ("name" in entry && entry.name) || words.map((w: string[]) => w[0]).join("/");
    const regexes = words.map((w: string[]): [string, RegExp] => [w[0], wordsRegex(w)]);
    found.push({ ...entry, name, use: entry.note, regexes });
  }
  compiled.set(rules, found);
  return found;
}

export const check: Check = (masked, rules, scopes, keep) => {
  const raw: Raw[] = [];
  for (const entry of entries(rules)) {
    if (!applies(entry, scopes)) continue;
    if (entry.regex) {
      for (const m of masked.matchAll(entry.regex)) {
        if (keep(m.index))
          raw.push({ entry, name: entry.name, pos: m.index, match: m[0], use: entry.use });
      }
    } else {
      const hits = new Map<string, number>();
      for (const [word, regex] of entry.regexes ?? []) {
        const m = [...masked.matchAll(regex)].find((m) => keep(m.index));
        if (m) hits.set(word, m.index);
      }
      if (hits.size >= 2) {
        const pos = Math.min(...hits.values());
        raw.push({
          entry,
          name: entry.name,
          pos,
          match: [...hits.keys()].join(", "),
          use: entry.use,
        });
      }
    }
  }
  const weak = new Set(
    raw.filter((r) => r.entry.weak && r.entry.severity === "advisory").map((r) => r.name),
  );
  return raw.filter((r) => !(weak.has(r.name) && weak.size < 2));
};

if (import.meta.main) run(voiceMain([check]));
