const WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" });

/** With its weekday, so the model resolves "next Monday" from it. */
export function formatToday(today: string): string {
  return `${today} (${WEEKDAY.format(new Date(`${today}T00:00:00Z`))})`;
}

export function formatMemory(memory: readonly string[] | undefined): string {
  return memory && memory.length > 0 ? memory.map((fact) => `- ${fact}`).join("\n") : "none";
}
