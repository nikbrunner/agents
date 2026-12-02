// Time and the check-in flags: meetings that start or ended around a run, and the block flags
// drawn from the ledger and the working sessions.

export const INTERVAL_MS = 30 * 60_000;
export const COVER_SLACK_MS = 2 * 60_000;

export type Event = Record<string, unknown> & { start_date: string; end_date: string };
export type Span = [Date, Date, string];
export type Pane = { name: string; state: string; cwd: string };
export type Flag = [string, string];

// An ISO time; one without an offset is local time. V8 also reads the +hhmm offsets of ical.
export function parseTime(value: string): Date {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`Invalid time: '${value}'`);
  return new Date(ms);
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

export const hhmm = (date: Date): string => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
export const today = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// Local time with its offset, microseconds included when there are any.
export function isoLocal(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset < 0 ? "-" : "+";
  const fraction = date.getMilliseconds() ? `.${pad(date.getMilliseconds(), 3)}000` : "";
  const zone = `${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  return `${today(date)}T${hhmm(date)}:${pad(date.getSeconds())}${fraction}${zone}`;
}

const time = (value: unknown) => parseTime(value as string).getTime();

// Events that are no Bob block and no AFK time.
export const meetings = (events: Event[]): Event[] =>
  events.filter(
    (e) =>
      !(
        ((e.notes || "") as string).startsWith("bob") ||
        (("title" in e ? e.title : "") as string).startsWith("AFK")
      ),
  );

export const meetingSoon = (t: Date, events: Event[]): Event[] =>
  meetings(events).filter(
    (e) => t.getTime() < time(e.start_date) && time(e.start_date) <= t.getTime() + INTERVAL_MS,
  );

export const meetingEnded = (t: Date, lastRun: Date, events: Event[]): Event[] =>
  meetings(events).filter(
    (e) => lastRun.getTime() < time(e.end_date) && time(e.end_date) <= t.getTime(),
  );

export function eventLine(event: Event): string {
  const status = event.self_status;
  const start = hhmm(parseTime(event.start_date));
  const end = hhmm(parseTime(event.end_date));
  return `${start}-${end} ${event.title}${status === "accepted" ? "" : ` [${status}]`}`;
}

// The raised block flags and the sessions no block covers now.
export function blockFlags(
  t: Date,
  lastRun: Date,
  spans: Span[] | null,
  panes: Map<string, Pane> | null,
  roots: string[],
  uncoveredBefore: string[],
): [Flag[], string[]] {
  if (panes === null || spans === null) return [[], uncoveredBefore];
  const now = t.getTime();
  const working = [...panes.values()]
    .filter(
      (p) => p.state === "working" && roots.some((r) => p.cwd === r || p.cwd.startsWith(r + "/")),
    )
    .map((p) => p.name)
    .sort();
  if (
    !working.length ||
    spans.some(([start, end]) => start.getTime() <= now && end.getTime() > now + COVER_SLACK_MS)
  ) {
    return [[], []];
  }
  const ended = spans.filter(
    ([, end]) => lastRun.getTime() < end.getTime() && end.getTime() <= now + COVER_SLACK_MS,
  );
  if (ended.length) {
    const [, end, title] = ended.reduce((latest, span) =>
      span[1].getTime() > latest[1].getTime() ? span : latest,
    );
    return [
      [["block-ended", `${title} ended ${hhmm(end)} while ${working.join(", ")} still works`]],
      working,
    ];
  }
  if (working.some((name) => !uncoveredBefore.includes(name))) {
    return [[["no-block", `no block covers now while ${working.join(", ")} works`]], working];
  }
  return [[], working];
}
