// Bob's check-in as a Claude Code hook: UserPromptSubmit runs `checkin.ts prompt <flags>`, Stop runs
// `checkin.ts stop <flags>`, with the flags of hooks/checkin.ts. Prompts Claude Code injects never
// reach the check-in, and the transcript is read only when a held check-in needs the turn's Bash
// commands.
import { CHECKIN, respond } from "../../../hooks/checkin.ts";
import { stdin } from "../../../hooks/lib/cli.ts";
import { fromNik, lastTurn } from "./transcript.ts";

type Payload = {
  prompt?: string;
  session_id?: string;
  transcript_path?: string;
  stop_hook_active?: boolean;
};

const DROP = {
  decision: "block",
  reason: "",
  hookSpecificOutput: { hookEventName: "UserPromptSubmit", suppressOriginalPrompt: true },
};

const turnCommands = (path?: string): string[] | null => {
  if (!path) return null;
  const turn = lastTurn(path);
  return turn?.prompt === CHECKIN ? turn.commands : null;
};

// The Claude JSON for one hook call, or null for no output.
export async function answer(args: string[], read: () => string): Promise<object | null> {
  let parsed: Payload | undefined;
  const payload = () => (parsed ??= JSON.parse(read()) as Payload);
  if (args[0] === "stop") {
    try {
      if (payload().stop_hook_active) return null;
    } catch {
      return null;
    }
    const result = await respond(args, () => ({
      session: payload().session_id,
      commands: () => turnCommands(payload().transcript_path),
    }));
    return typeof result.block === "string" ? { decision: "block", reason: result.block } : null;
  }
  try {
    if (!fromNik(payload().prompt ?? "")) return null;
  } catch {
    // respond() reports the bad payload
  }
  const result = await respond(args, () => ({
    prompt: payload().prompt,
    session: payload().session_id,
  }));
  if (result.drop) return DROP;
  if (typeof result.context === "string")
    return {
      hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: result.context },
    };
  return null;
}

// Exits once the line is out, so a signal command still running cannot hold the hook open.
if (import.meta.main) {
  answer(process.argv.slice(2), stdin)
    .catch(() => null)
    .then((json) => {
      if (json === null) process.exit(0);
      process.stdout.write(JSON.stringify(json) + "\n", () => process.exit(0));
    });
}
