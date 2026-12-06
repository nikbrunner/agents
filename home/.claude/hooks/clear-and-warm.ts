// Stop, sync: a judge model checks that the reply is clear and warm, by the Clear and warm section
// of nbr-voice's conversation guide, and a verdict against it sends the reply back once (exit 2,
// the reason on stderr). Only a turn Nik started is judged, with his prompt, the final reply (the
// last assistant message) and, as context, the last three exchanges before it. A pass, an empty
// reply, a continued turn and a failing or slow judge exit 0 silently.
import {
  askClaude,
  judge,
  type Judged,
  sendBack,
  writeLog,
} from "../../../hooks/clear-and-warm.ts";
import { stdin } from "../../../hooks/lib/cli.ts";
import { fromNik, lastModel, recentExchanges, turnStart } from "./transcript.ts";

type Payload = {
  transcript_path?: string;
  last_assistant_message?: string;
  stop_hook_active?: boolean;
};
type Ask = (question: string) => Promise<string>;
type Log = typeof writeLog;

export async function answer(
  payload: Payload,
  ask: Ask = askClaude,
  log: Log = () => {},
): Promise<string | null> {
  const reply = (payload.last_assistant_message ?? "").trim();
  if (payload.stop_hook_active || !reply || !payload.transcript_path) return null;
  const prompt = turnStart(payload.transcript_path);
  if (prompt === null || !fromNik(prompt)) return null;
  const path = payload.transcript_path;
  const record = (judged: Judged) => log({ ...judged, model: lastModel(path) });
  const earlier = recentExchanges(path);
  const finding = await judge(prompt, reply, ask, record, earlier).catch(() => null);
  return finding ? sendBack(finding.use) : null;
}

if (import.meta.main) {
  Promise.resolve()
    .then(() => answer(JSON.parse(stdin()), askClaude, writeLog))
    .catch(() => null)
    .then((reason) => {
      if (reason === null) process.exit(0);
      process.stderr.write(reason + "\n", () => process.exit(2));
    });
}
