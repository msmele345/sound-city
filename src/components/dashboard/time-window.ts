import { chicagoDayKey, shiftDayKey } from "./chicago-day";

export const timeWindowOptions = [
  { value: "all", label: "All" },
  { value: "tonight", label: "Tonight" },
  { value: "weekend", label: "Weekend" },
  { value: "week", label: "Next 7 days" },
] as const;

export type TimeWindow = (typeof timeWindowOptions)[number]["value"];

/** The window a `?when=` value names; anything unknown means all. */
export function parseTimeWindow(value: string | null): TimeWindow {
  return (
    timeWindowOptions.find((option) => option.value === value)?.value ?? "all"
  );
}

/** The first and last Chicago day keys a window covers, or null for all. */
function windowDays(window: TimeWindow, today: string) {
  switch (window) {
    case "all":
      return null;
    case "tonight":
      return { first: today, last: today };
    case "weekend": {
      // Sunday is 0: it belongs to the weekend that started two days back.
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
      const friday = shiftDayKey(today, weekday === 0 ? -2 : 5 - weekday);
      return { first: friday, last: shiftDayKey(friday, 2) };
    }
    case "week":
      return { first: today, last: shiftDayKey(today, 6) };
  }
}

/** Whether a start falls inside the window, by Chicago calendar day. */
export function timeWindowFilter(window: TimeWindow, now: Date) {
  const days = windowDays(window, chicagoDayKey(now));
  return (startsAt: string) => {
    if (!days) return true;
    const dayKey = chicagoDayKey(new Date(startsAt));
    return days.first <= dayKey && dayKey <= days.last;
  };
}
