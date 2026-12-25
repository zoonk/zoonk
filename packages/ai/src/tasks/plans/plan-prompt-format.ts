const WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" });

/** With its weekday, so the model resolves "next Monday" from it. */
export function formatToday(today: string): string {
  return `${today} (${WEEKDAY.format(new Date(`${today}T00:00:00Z`))})`;
}
