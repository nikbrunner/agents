// Splits at \n and \r\n. A trailing break adds no empty line; keepEnds keeps each line's break.
export function splitLines(text: string, keepEnds = false): string[] {
  const lines = text.split(keepEnds ? /(?<=\n)/ : /\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

// The words between runs of whitespace, without empty ones.
export const splitWords = (text: string): string[] => text.split(/\s+/).filter(Boolean);
