// Denies an ask that holds more than one question.
//
//   one-question.ts --field tool_input.questions < payload
//   one-question.ts <count>
import { type Decision, report, run } from "./lib/cli.ts";

const REASON =
  "Ask one question, then wait for the answer. Facets of one decision go into one" +
  " question's options; the next question comes after the answer.";

export function check(count: number): Decision | null {
  return count > 1 ? { decision: "deny", reason: REASON } : null;
}

function main([count]: string[], input: () => string): number {
  if (count !== undefined) return report(check(Number(count)));
  const questions: unknown = JSON.parse(input() || "[]");
  return report(check(Array.isArray(questions) ? questions.length : 0));
}

if (import.meta.main) run(main);
