// PreToolUse on Bash: asks Nik before a commit or push that skips the git hooks.
import { check } from "../../../hooks/no-verify.ts";
import { run } from "../../../hooks/lib/cli.ts";
import { ask } from "./ask.ts";

if (import.meta.main) run((_, input) => ask(check(JSON.parse(input()).tool_input?.command ?? "")));
