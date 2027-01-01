export type DuolingoReport = { language?: string; names: readonly string[]; room: string };

/** One class's report as Duolingo for Schools exports it, with nobody real in it. */
export function writeDuolingoReport({ language = "Spanish", names, room }: DuolingoReport): string {
  return [
    "Full name,Classroom,Username,Language,Time Spent Learning,Total XP,Email",
    ...names.map(
      (name) => `${name},${room},discardme ${name},${language},1h 00m,5352,discardme@example.test`,
    ),
  ].join("\n");
}
