// PostToolUse on Write, Edit and MultiEdit: lints the Markdown just written with nbr-voice. Only the
// strings the tool wrote count, linted inside the file on disk. A hard finding exits 2, and Claude
// reads the reason; advisory findings stay out, since a moved or copied file counts as written in
// full.
import { block, run } from "../../../hooks/lib/cli.ts";
import { documentReason } from "../../../hooks/lib/voice.ts";
import { checks } from "../../../hooks/voice.ts";

type ToolInput = {
  file_path?: string;
  content?: string;
  new_string?: string;
  edits?: { new_string?: string }[];
};

export function written(input: ToolInput): string[] {
  if ("content" in input) return [input.content ?? ""];
  if ("new_string" in input) return [input.new_string ?? ""];
  return (input.edits ?? []).map((edit) => edit.new_string ?? "");
}

export const check = (input: ToolInput): Promise<string | null> =>
  documentReason(input.file_path ?? "", written(input), checks);

if (import.meta.main)
  run(async (_, input) => {
    const why = await check(JSON.parse(input()).tool_input ?? {});
    return why ? block(why) : 0;
  });
