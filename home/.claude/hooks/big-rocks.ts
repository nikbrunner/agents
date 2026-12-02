// Stop, sync: a judge model checks that the reply keeps to its big rocks, and a verdict against it
// sends the reply back once (exit 2, the reason on stderr). Only a turn Nik started is judged, with
// his prompt and every text of the turn from the transcript. The last assistant message joins when
// the transcript lags behind it. A pass, an empty reply, a continued turn and a failing or slow
// judge exit 0 silently.
import { askClaude, judge, type Judged, sendBack, writeLog } from "../../../hooks/big-rocks.ts";
import { stdin } from "../../../hooks/lib/cli.ts";
import { fromNik, lastModel, turnReply, turnStart } from "./transcript.ts";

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
  const last = (payload.last_assistant_message ?? "").trim();
  if (payload.stop_hook_active || !last || !payload.transcript_path) return null;
  const prompt = turnStart(payload.transcript_path);
  if (prompt === null || !fromNik(prompt)) return null;
  const turn = turnReply(payload.transcript_path);
  const reply = turn.endsWith(last) ? turn : [turn, last].filter(Boolean).join("\n\n");
  const path = payload.transcript_path;
  const record = (judged: Judged) => log({ ...judged, model: lastModel(path) });
  const finding = await judge(prompt, reply, ask, record).catch(() => null);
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
