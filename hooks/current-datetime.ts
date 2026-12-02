// Prints the current date and time, so the agent stays grounded.
//
//   current-datetime.ts
//
// Prints `Current date/time: 2026-11-27 18:38 CET (Friday)` and exits 0. The en-GB locale gives
// zone abbreviations such as CET and CEST; zones outside Europe come out as GMT-4.
import { run } from "./lib/cli.ts";

export function currentDatetime(now = new Date(), timeZone?: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      weekday: "long",
      timeZoneName: "short",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const { year, month, day, hour, minute, timeZoneName, weekday } = parts;
  return `Current date/time: ${year}-${month}-${day} ${hour}:${minute} ${timeZoneName} (${weekday})`;
}

if (import.meta.main) {
  run(() => {
    console.log(currentDatetime());
    return 0;
  });
}
