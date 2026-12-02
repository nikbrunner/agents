// PreToolUse on Bash: asks Nik before a force push.
import { check } from "../../../hooks/force-push.ts";
import { run } from "../../../hooks/lib/cli.ts";
import { ask } from "./ask.ts";

if (import.meta.main) run((_, input) => ask(check(JSON.parse(input()).tool_input?.command ?? "")));
