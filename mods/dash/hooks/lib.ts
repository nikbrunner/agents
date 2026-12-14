import type { Git, GitFile, Issue, Pr } from "../types";

export function parsePr(branch: string, out: string): Pr | null {
  const [number = "", title = "", url = "", issueNumber = "", issueUrl = ""] = (
    out.split("\n")[0] ?? ""
  ).split("\t");
  if (!/^\d+$/.test(number) || url === "") return null;
  const issue = issueUrl !== "" ? { label: `#${issueNumber}`, url: issueUrl } : undefined;
  return { branch, number: Number(number), title, url, issue };
}

// A Jira key counts only for a listed project and only with a base URL to link it to.
export function lastIssue(text: string, projects: string[], base: string): Issue | null {
  const hits: [number, Issue][] = [];
  for (const m of text.matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/(\d+)/g))
    hits.push([m.index, { label: `#${m[1]}`, url: m[0] }]);
  if (base !== "" && projects.length > 0) {
    const keys = projects.map((p) => p.replace(/[^A-Za-z0-9]/g, "")).join("|");
    const root = base.replace(/\/+$/, "");
    for (const m of text.matchAll(new RegExp(`(?<![A-Za-z0-9])(?:${keys})-\\d+(?!\\d)`, "gi"))) {
      const key = m[0].toUpperCase();
      hits.push([m.index, { label: key, url: `${root}/browse/${key}` }]);
    }
  }
  return hits.sort((a, b) => a[0] - b[0]).at(-1)?.[1] ?? null;
}

export function parseGit(repo: string, out: string): Git {
  const g: Git = {
    repo,
    isWorktree: false,
    ahead: 0,
    behind: 0,
    added: 0,
    modified: 0,
    deleted: 0,
    untracked: 0,
    files: [],
  };
  const numstat = new Map<string, [number, number]>();
  const file = (xy: string, path: string): GitFile => {
    const [x = ".", y = "."] = xy;
    return { path, status: x !== "." ? x : y, isStaged: x !== "." };
  };
  for (const line of out.split("\n")) {
    if (line.startsWith("# branch.head ")) {
      const head = line.slice(14);
      g.branch = head === "(detached)" ? undefined : head;
    } else if (line.startsWith("# branch.ab ")) {
      const [a, b] = line.slice(12).split(" ");
      g.ahead = Math.abs(Number(a));
      g.behind = Math.abs(Number(b));
    } else if (line.startsWith("# branch.upstream ")) {
      g.upstream = line.slice(18);
    } else if (line.startsWith("# last ")) {
      const [hash = "", age = "", subject = ""] = line.slice(7).split("\t");
      g.last = { hash, age, subject };
    } else if (line.startsWith("# num ")) {
      const [a, r, path] = line.slice(6).split("\t");
      if (path && a !== "-") numstat.set(path, [Number(a), Number(r)]);
    } else if (line.startsWith("# gitdir ")) {
      g.isWorktree = line.includes("/worktrees/");
    } else if (line.startsWith("? ")) {
      g.untracked++;
      g.files.push({ path: line.slice(2), status: "?", isStaged: false });
    } else if (line.startsWith("1 ") || line.startsWith("2 ")) {
      const parts = line.split(" ");
      const xy = parts[1] ?? "";
      const path =
        (line.startsWith("2 ") ? parts.slice(9) : parts.slice(8)).join(" ").split("\t")[0] ?? "";
      g.files.push(file(xy, path));
      if (xy.includes("D")) g.deleted++;
      else if (xy.startsWith("A")) g.added++;
      else g.modified++;
    }
  }
  for (const f of g.files) {
    const n = numstat.get(f.path);
    if (n) [f.added, f.removed] = n;
  }
  return g;
}

export function prettyModel(id: string): string {
  const m = id.match(/^claude-([a-z]+)-(\d+)-(\d+)/);
  if (!m) return id;
  const name = `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}.${m[3]}`;
  return id.includes("[1m]") ? `${name} (1M context)` : name;
}

export function bar(percent: number, width = 10): string {
  const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * width);
  return "▰".repeat(filled) + "▱".repeat(width - filled);
}

export function heat(percent: number): string | undefined {
  if (percent >= 85) return "error";
  if (percent >= 60) return "warning";
  return undefined;
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}`;
  return `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
}

export function until(iso: string | number | undefined, now: number): string {
  if (iso === undefined) return "";
  const left = (typeof iso === "number" ? iso : Date.parse(iso)) - now;
  if (!(left > 0)) return "";
  if (left >= 86_400_000) return `↓${Math.floor(left / 86_400_000)}d`;
  return `↓${duration(left)}`;
}

export function clock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function keepwarmDeadline(store: string, sid: string): number | undefined {
  try {
    const v = JSON.parse(store)[`deadline:${sid}`];
    return typeof v === "number" ? v : undefined;
  } catch {
    return undefined;
  }
}

const countLines = (v: unknown) => (typeof v === "string" && v !== "" ? v.split("\n").length : 0);

export function editDelta(e: Record<string, unknown>): { added: number; removed: number } {
  if (e.tool === "Write") return { added: countLines(e.content), removed: 0 };
  const edits = Array.isArray(e.edits) ? (e.edits as Record<string, unknown>[]) : [e];
  let added = 0;
  let removed = 0;
  for (const one of edits) {
    added += countLines(one.new_string);
    removed += countLines(one.old_string);
  }
  return { added, removed };
}

export function describeCall(e: Record<string, unknown>): string {
  const arg =
    [e.file_path, e.path, e.notebook_path]
      .find((v) => typeof v === "string")
      ?.toString()
      .split("/")
      .pop() ??
    [e.description, e.pattern, e.query, e.subject, e.command, e.url, e.skill].find(
      (v) => typeof v === "string",
    );
  return `${e.tool}${arg ? ` ${String(arg).split("\n")[0]}` : ""}`.slice(0, 80);
}

export function oneLine(text: string): string {
  return (text.split("\n").find((l) => l.trim() !== "") ?? "").trim().replace(/[.。]$/, "");
}

const PROVISIONAL_SYSTEM =
  "You name a coding session from its first developer prompt. The developer finds the session again weeks later in a fuzzy picker, so name the area of work, not the current step: broad, plain and durable. If the prompt gives no clear task, name its most likely subject. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

const SETTLE_SYSTEM =
  "You give a coding session its lasting name from its first developer prompts. The developer finds the session again weeks later in a fuzzy picker, so name the area of work the prompts share, not the latest step: broad, plain and durable. Keep the current name word for word if it already fits. Reply with 2 to 4 words in sentence case, no quotes, no trailing punctuation.";

export type NameStage = "provisional" | "settle";

export function stage(promptCount: number, hasOwnName: boolean): NameStage | null {
  if (hasOwnName) return null;
  if (promptCount === 1) return "provisional";
  if (promptCount === 3) return "settle";
  return null;
}

export function namingRequest(
  nameStage: NameStage,
  current: string,
  prompts: string[],
): { system: string; prompt: string } {
  return {
    system: nameStage === "provisional" ? PROVISIONAL_SYSTEM : SETTLE_SYSTEM,
    prompt: [
      `Current name: ${current || "(none)"}`,
      `Developer prompts, oldest first:\n${prompts
        .slice(0, 3)
        .map((p) => `- ${p.slice(0, 300)}`)
        .join("\n")}`,
    ].join("\n\n"),
  };
}

const QUOTES = [
  ['"', '"'],
  ["'", "'"],
  ["“", "”"],
  ["‘", "’"],
] as const;

export function cleanName(text: string): string {
  const line = (text.split("\n").find((l) => l.trim() !== "") ?? "").trim();
  const quotes = QUOTES.find(
    ([open, close]) => line.length >= 2 && line.startsWith(open) && line.endsWith(close),
  );
  const unquoted = quotes ? line.slice(1, -1) : line;
  return unquoted
    .replace(/[.。]+$/, "")
    .slice(0, 60)
    .trim();
}

const TYPED_ORIGINS = new Set(["composer", "bridge", "sdk"]);

export function typedPrompt(e: {
  text: string;
  isMeta?: boolean;
  command?: unknown;
  origin?: { kind: string };
}): string | undefined {
  if (e.isMeta || e.command || !e.origin || !TYPED_ORIGINS.has(e.origin.kind)) return undefined;
  const text = e.text.replace(/\r\n?/g, "\n").trim();
  return text === "" || text.startsWith("/") ? undefined : text;
}

export function splitName(name: string): { topic: string; persona: string } | undefined {
  const at = name.lastIndexOf(" · ");
  return at > 0 ? { topic: name.slice(0, at), persona: name.slice(at + 3) } : undefined;
}

export function clip(text: string, width: number, fromStart = false): string {
  if (text.length <= width) return text;
  if (width <= 0) return "";
  return fromStart ? `…${text.slice(text.length - width + 1)}` : `${text.slice(0, width - 1)}…`;
}

export function planName(tier: unknown): string | undefined {
  if (typeof tier !== "string" || tier === "") return undefined;
  return tier
    .replace(/^default_/, "")
    .replace(/^claude_/, "")
    .split("_")
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
}

export function byNumericName(a: { name: string }, b: { name: string }): number {
  return parseInt(a.name) - parseInt(b.name);
}

export type TreeRow = { depth: number; name: string; file?: GitFile };

export function fileTree(files: GitFile[]): TreeRow[] {
  type Dir = { dirs: Map<string, Dir>; files: GitFile[] };
  const root: Dir = { dirs: new Map(), files: [] };
  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    let d = root;
    for (const part of f.path.split("/").slice(0, -1)) {
      if (!d.dirs.has(part)) d.dirs.set(part, { dirs: new Map(), files: [] });
      d = d.dirs.get(part)!;
    }
    d.files.push(f);
  }
  const rows: TreeRow[] = [];
  const walk = (d: Dir, depth: number) => {
    for (let [name, child] of d.dirs) {
      name += "/";
      while (child.files.length === 0 && child.dirs.size === 1) {
        const [only, next] = [...child.dirs][0]!;
        name += `${only}/`;
        child = next;
      }
      rows.push({ depth, name });
      walk(child, depth + 1);
    }
    for (const f of d.files)
      rows.push({ depth, name: f.path.slice(f.path.lastIndexOf("/") + 1), file: f });
  };
  walk(root, 0);
  return rows;
}
