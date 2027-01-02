import { type LawCard, type OfficialText } from "../requirement-contract";

type Unsaid = Exclude<LawCard["cost"][number], { kind: "says" }>;

/** We don't know, so no screen lets it pass for a law that asks for nothing. */
export const NOT_READ = { kind: "notRead" } as const satisfies Unsaid;

/** We read all of these, and none says a word of it. */
export function silent(...texts: readonly OfficialText[]) {
  return { kind: "silent" as const, read: texts.map(({ id }) => id) } satisfies Unsaid;
}
