/** A name, or one whose account or language isn't what the others have. */
type Student = string | { account?: string; language?: string; name: string };

export type DuolingoReport = { language?: string; names: readonly Student[]; room: string };

/** One class's report as Duolingo for Schools exports it, with nobody real in it. */
export function writeDuolingoReport({
  language: most = "Spanish",
  names,
  room,
}: DuolingoReport): string {
  return [
    "Full name,Classroom,Username,Language,Time Spent Learning,Total XP,Email",
    ...names
      .map((student) => (typeof student === "string" ? { name: student } : student))
      .map(
        ({ account, language = most, name }) =>
          `${name},${room},discardme ${account ?? name},${language},1h 00m,5352,discardme@example.test`,
      ),
  ].join("\n");
}
