import { basename } from "./shell.ts";

// A git call's subcommand and its arguments, with the global options before it skipped.
export function gitCall(words: string[]): { sub: string; args: string[] } | null {
  if (!words.length || basename(words[0]) !== "git") return null;
  words = words.slice(1);
  while (words.length && words[0].startsWith("-")) {
    words = words.slice(["-C", "-c", "--git-dir", "--work-tree"].includes(words[0]) ? 2 : 1);
  }
  if (!words.length) return null;
  const [sub, ...args] = words;
  return { sub, args };
}

// A cluster of short flags such as -am that holds the letter.
export const short = (arg: string, letter: string): boolean =>
  /^-[a-zA-Z]+$/.test(arg) && arg.includes(letter);
