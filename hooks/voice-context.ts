// Puts the nbr-voice skill and its conversation guide in context, so they are in force from the
// first reply.
//
//   voice-context.ts
//
// Prints the skill body and references/conversation.md, and exits 0. Without a SKILL.md it prints
// nothing. Both files together stay under the 10,000-character cap on hook context.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { run } from "./lib/cli.ts";

const read = (path: string): string | null => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
};

const trimNewlines = (text: string): string => text.replace(/\n+$/, "");

// Drops a frontmatter block that opens on the first line; one that never closes drops the rest.
function withoutFrontmatter(markdown: string): string {
  const lines = markdown.split("\n");
  let inside = false;
  return lines
    .filter((line, index) => {
      if (line === "---" && (index === 0 || inside)) {
        inside = index === 0;
        return false;
      }
      return !inside;
    })
    .join("\n");
}

export function voiceContext(home = process.env.HOME ?? homedir()): string | null {
  const skill = join(home, ".agents/skills/nbr-voice");
  const source = read(join(skill, "SKILL.md"));
  if (source === null) return null;
  const body = trimNewlines(withoutFrontmatter(source));
  const conversation = trimNewlines(read(join(skill, "references/conversation.md")) ?? "");
  return `The nbr-voice skill is in force for this session, so it needs no Skill call; its folder is ${skill}.\n\n${body}\n\n${conversation}`;
}

if (import.meta.main) {
  run(() => {
    const context = voiceContext();
    if (context !== null) console.log(context);
    return 0;
  });
}
