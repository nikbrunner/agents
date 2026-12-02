// Stop, sync: a judge model checks that the reply keeps to its big rocks, and a verdict against it
// sends the reply back once (exit 2, the reason on stderr). Only a turn Nik started is judged, with
// his prompt from the transcript and the reply from the last assistant message. A pass, an empty
// reply, a continued turn and a failing or slow judge exit 0 silently.
import { askClaude, judge, sendBack } from "../../../hooks/big-rocks.ts";
import { stdin } from "../../../hooks/lib/cli.ts";
import { fromNik, turnStart } from "./transcript.ts";

type Payload = {
  transcript_path?: string;
  last_assistant_message?: string;
  stop_hook_active?: boolean;
};
type Ask = (question: string) => Promise<string>;

export async function answer(payload: Payload, ask: Ask = askClaude): Promise<string | null> {
  const reply = payload.last_assistant_message ?? "";
  if (payload.stop_hook_active || !reply.trim() || !payload.transcript_path) return null;
  const prompt = turnStart(payload.transcript_path);
  if (prompt === null || !fromNik(prompt)) return null;
  const finding = await judge(prompt, reply, ask).catch(() => null);
  return finding ? sendBack(finding.use) : null;
}

if (import.meta.main) {
  Promise.resolve()
    .then(() => answer(JSON.parse(stdin())))
    .catch(() => null)
    .then((reason) => {
      if (reason === null) process.exit(0);
      process.stderr.write(reason + "\n", () => process.exit(2));
    });
}
