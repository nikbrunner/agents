// Nik's last prompt in a Claude Code transcript, and the Bash commands of the turn that answered it.
import { readFileSync } from "node:fs";

// Openings of user entries that are no prompt from Nik: what Claude Code injects, and the input and
// output of its shell mode.
export const NOT_NIK = [
  "<agent-message",
  "<cross-session",
  "<task-notification",
  "<system-reminder",
  "<local-command",
  "Another Claude session",
  "[SYSTEM",
  "[Cross-session",
  "[Request interrupted",
  "[Your previous response",
  "Stop hook feedback",
  "This session is being continued",
  "<bash-input",
  "<bash-stdout",
  "<bash-stderr",
];

export const fromNik = (prompt: string): boolean =>
  !NOT_NIK.some((opening) => prompt.trim().startsWith(opening));

// Openings of entries that sit inside a turn without starting one. Any other entry that is not
// Nik's, such as an agent's hand-back or a task notification, starts a turn of its own.
const WITHIN_TURN = [
  "<system-reminder",
  "<local-command",
  "<bash-input",
  "<bash-stdout",
  "<bash-stderr",
  "[Request interrupted",
];

const userText = (entry: Entry): string | null => {
  if (entry.type !== "user") return null;
  const content = entry.message?.content;
  if (!Array.isArray(content)) return (content ?? "").trim();
  const text = content.find((b) => b?.type === "text")?.text;
  return text === undefined ? null : text.trim();
};

// The user entry that started the latest turn, Nik's or not. Null when the transcript holds none.
// Claude Code stores both an agent's hand-back and a loaded skill's body as meta entries; only the
// hand-back opens like an injected message.
export function turnStart(path: string): string | null {
  for (const line of readFileSync(path, "utf8").split("\n").reverse()) {
    let entry: Entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const text = userText(entry);
    if (text === null || WITHIN_TURN.some((opening) => text.startsWith(opening))) continue;
    if (entry.isMeta && fromNik(text)) continue;
    return text;
  }
  return null;
}

// Every text the assistant wrote in the latest turn, oldest first, joined: the reply as Nik reads
// it, with the text before each tool call included.
export function turnReply(path: string): string {
  const texts: string[] = [];
  for (const line of readFileSync(path, "utf8").split("\n").reverse()) {
    let entry: Entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.type === "assistant") {
      const content = entry.message?.content;
      for (const block of [...(Array.isArray(content) ? content : [])].reverse()) {
        if (block?.type === "text" && block.text?.trim()) texts.push(block.text.trim());
      }
      continue;
    }
    const text = userText(entry);
    if (text === null || WITHIN_TURN.some((opening) => text.startsWith(opening))) continue;
    if (entry.isMeta && fromNik(text)) continue;
    break;
  }
  return texts.reverse().join("\n\n");
}

// The model of the latest assistant entry, or null when the transcript holds none.
export function lastModel(path: string): string | null {
  for (const line of readFileSync(path, "utf8").split("\n").reverse()) {
    try {
      const entry: Entry = JSON.parse(line);
      if (entry.type === "assistant" && entry.message?.model) return entry.message.model;
    } catch {
      continue;
    }
  }
  return null;
}

type Entry = {
  type?: string;
  isMeta?: boolean;
  message?: {
    model?: string;
    content?: string | { type?: string; text?: string; name?: string; input?: any }[];
  };
};

// Walks back from the end: tool results, meta entries and injected prompts are skipped, and the
// first other user entry is Nik's prompt. Null when the transcript holds none.
export function lastTurn(path: string): { prompt: string; commands: string[] } | null {
  const commands: string[] = [];
  for (const line of readFileSync(path, "utf8").split("\n").reverse()) {
    let entry: Entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    let content = entry.message?.content;
    if (entry.type === "assistant") {
      for (const block of Array.isArray(content) ? content : []) {
        if (block?.type === "tool_use" && block.name === "Bash")
          commands.push(block.input?.command ?? "");
      }
      continue;
    }
    if (entry.type !== "user") continue;
    if (Array.isArray(content)) {
      const texts = content.filter((b) => b?.type === "text").map((b) => b.text ?? "");
      if (!texts.length) continue;
      content = texts[0];
    }
    const prompt = (content ?? "").trim();
    if (entry.isMeta || !fromNik(prompt)) continue;
    return { prompt, commands };
  }
  return null;
}
