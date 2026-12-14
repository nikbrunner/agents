export type Task = { subject: string; status: "pending" | "in_progress" | "completed" };

export type GitFile = {
  path: string;
  status: string;
  isStaged: boolean;
  added?: number;
  removed?: number;
};

export type Git = {
  repo: string;
  upstream?: string;
  last?: { hash: string; age: string; subject: string };
  files: GitFile[];
  isWorktree: boolean;
  branch?: string;
  ahead: number;
  behind: number;
  added: number;
  modified: number;
  deleted: number;
  untracked: number;
};

export type Issue = { label: string; url: string };

export type Pr = { branch: string; number: number; title: string; url: string; issue?: Issue };

export type Limit = { kind: string; percent: number; resetsAt?: string };

export type Usage = {
  context?: number;
  tokens?: number;
  window?: number;
  startedAt?: number;
  limits: Limit[];
  cost?: number;
};

export type Agent = {
  account?: string;
  plan?: string;
  isExtraUsage?: boolean;
  badge?: string;
  model: string;
  effort?: string;
  style?: string;
};

export type Naming = { count: number; first: string[]; isFixed: boolean };

export type Work = { cwd: string; turns: number };

export type Cache = { hit?: number; lastAt?: number; misses: number; keptUntil?: number };

declare module "claude-code" {
  interface PluginState {
    dash: {
      git: Git | null;
      pr: Pr | null;
      mentioned: Issue | null;
      agent: Agent;
      title: string;
      work: Work;
      tasks: Task[];
      usage: Usage;
      cache: Cache;
      lines: { added: number; removed: number };
      tick: number;
      autoName: string;
      naming: Naming | null;
      now: string;
      tool: string;
      isHidden: boolean;
      isPaneClosed: boolean;
    };
  }
}
