// A shell command line as the single commands it runs.
//
// Heredoc bodies are dropped first, and quoted strings stay single words, so a commit message
// that mentions a command never shows up as one. The line splits on `&&`, `||`, `;`, `|`, `&`,
// parentheses and newlines. A line that does not tokenize whole is read line by line, with `#`
// comments dropped. Each command loses its env, sudo, xargs and similar prefixes, and the command
// after a `find -exec` counts as one more.
import { homedir, userInfo } from "node:os";
import { splitLines } from "./text.ts";

const HEREDOC =
  /(?<!<)<<-?(?!<)\s*(['"]?)([^\s'"<>|;&()]+)\1([^\n]*)\n.*?\n[ \t]*\2[ \t]*(?=\n|$)/gs;
const PREFIX = new Set(["env", "sudo", "time", "command", "nohup", "exec", "xargs"]);
const PREFIX_ARGS = new Set(["-I", "-n", "-L", "-P", "-d", "-E", "-s", "-u"]);
const PUNCTUATION = ";&|()<>\n";
const WHITESPACE = " \t\r";
const QUOTES = `'"`;

class QuoteError extends Error {}

export const basename = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

// A leading ~ or ~user as the home folder; another user's ~ stays as it is.
export function expandUser(path: string): string {
  if (!path.startsWith("~")) return path;
  let end = path.indexOf("/", 1);
  if (end < 0) end = path.length;
  const name = path.slice(1, end);
  let home: string;
  if (!name) home = process.env.HOME ?? homedir();
  else if (name === userInfo().username) home = homedir();
  else return path;
  return home.replace(/\/+$/, "") + path.slice(end) || "/";
}

// POSIX shell words, with each run of punctuation as its own token. An empty quoted string is a
// word.
function* words(text: string, comments: boolean): Generator<string> {
  const chars = Array.from(text);
  let pos = 0;
  let pushback: string | null = null;
  let state: string | null = " ";
  const read = (): string => {
    if (pushback !== null) {
      const char = pushback;
      pushback = null;
      return char;
    }
    return pos < chars.length ? chars[pos++] : "";
  };
  const skipLine = () => {
    while (pos < chars.length) if (chars[pos++] === "\n") break;
  };
  while (true) {
    let token = "";
    let quoted = false;
    let escaped = " ";
    while (true) {
      const char = read();
      if (state === null) {
        token = "";
        break;
      }
      if (state === " ") {
        if (!char) {
          state = null;
          break;
        } else if (WHITESPACE.includes(char)) {
          if (token || quoted) break;
        } else if (comments && char === "#") {
          skipLine();
        } else if (char === "\\") {
          escaped = "a";
          state = char;
        } else if (PUNCTUATION.includes(char)) {
          token = char;
          state = "c";
        } else if (QUOTES.includes(char)) {
          state = char;
        } else {
          token = char;
          state = "a";
        }
      } else if (QUOTES.includes(state)) {
        quoted = true;
        if (!char) throw new QuoteError("No closing quotation");
        if (char === state) state = "a";
        else if (char === "\\" && state === '"') {
          escaped = state;
          state = char;
        } else token += char;
      } else if (state === "\\") {
        if (!char) throw new QuoteError("No escaped character");
        if (QUOTES.includes(escaped) && char !== state && char !== escaped) token += state;
        token += char;
        state = escaped;
      } else {
        if (!char) {
          state = null;
          break;
        } else if (WHITESPACE.includes(char)) {
          state = " ";
          if (token || quoted) break;
        } else if (comments && char === "#") {
          skipLine();
          state = " ";
          if (token || quoted) break;
        } else if (state === "c") {
          if (PUNCTUATION.includes(char)) token += char;
          else {
            if (!WHITESPACE.includes(char)) pushback = char;
            state = " ";
            break;
          }
        } else if (QUOTES.includes(char)) {
          state = char;
        } else if (char === "\\") {
          escaped = "a";
          state = char;
        } else if (!PUNCTUATION.includes(char)) {
          token += char;
        } else {
          pushback = char;
          state = " ";
          if (token || quoted) break;
        }
      }
    }
    if (!quoted && token === "") return;
    yield token;
  }
}

function* segments(line: string, comments = false): Generator<string[]> {
  let current: string[] = [];
  for (const token of words(line, comments)) {
    if (token && Array.from(token).every((c) => PUNCTUATION.includes(c)) && !/[<>]/.test(token)) {
      if (current.length) yield current;
      current = [];
    } else current.push(token);
  }
  if (current.length) yield current;
}

function allSegments(line: string): string[][] {
  line = line
    .replace(HEREDOC, (_match, _quote, _word, rest: string) => rest)
    .replaceAll("\\\n", " ");
  try {
    return [...segments(line)];
  } catch (error) {
    if (!(error instanceof QuoteError)) throw error;
    const found: string[][] = [];
    for (const part of splitLines(line)) {
      try {
        for (const segment of segments(part, true)) found.push(segment);
      } catch (partError) {
        if (!(partError instanceof QuoteError)) throw partError;
      }
    }
    return found;
  }
}

function strip(words: string[]): string[] {
  let inPrefix = false;
  let skip = false;
  while (words.length) {
    const word = words[0];
    if (skip) skip = false;
    else if (PREFIX.has(word)) inPrefix = true;
    else if (/^[\p{L}\p{N}_]+=/u.test(word)) {
      // an environment assignment
    } else if (inPrefix && word.startsWith("-")) skip = PREFIX_ARGS.has(word);
    else break;
    words = words.slice(1);
  }
  return words;
}

export function commands(line: string): string[][] {
  const found: string[][] = [];
  for (const segment of allSegments(line)) {
    found.push(strip(segment));
    for (const [i, word] of segment.entries()) {
      if (word === "-exec" || word === "-execdir") found.push(strip(segment.slice(i + 1)));
    }
  }
  return found;
}
