import "server-only";
import { z } from "zod";
import { unseal } from "../access/seal";
import { type StoryStep } from "./absence-story";

/** The day of one child nobody has heard from, a line for each thing somebody did, for whoever looks for them. */
export const happenedSchema = z.object({
  /** Whom a call was to, or who said it on the phone. */
  adult: z.string().nullable(),
  at: z.iso.datetime(),
  /** Whoever did it. Null for a class's attendance. */
  by: z.string().nullable(),
  /** Whose face stands beside it. Null for a class's attendance. */
  byId: z.string().nullable(),
  choice: z.enum(["later", "other", "sick", "unknown"]).nullable(),
  step: z.enum([
    "alarm",
    "announced",
    "answered",
    "away",
    "calling",
    "explained",
    "found",
    "here",
    "noAnswer",
    "outdated",
    "reached",
  ]),
  words: z.string().nullable(),
});
export type Happened = z.output<typeof happenedSchema>;

export function listHappened({
  nameOf,
  story,
}: {
  nameOf: ReadonlyMap<string, string>;
  story: readonly StoryStep[];
}): Happened[] {
  return story.flatMap(({ adultId, at, choice, personId, step, words }) =>
    // Whom our own messages told is a list of everyone at school, and says nothing about the child.
    step === "told"
      ? []
      : [
          {
            adult: nameOf.get(adultId ?? "") ?? null,
            at: at.toISOString(),
            by: nameOf.get(personId ?? "") ?? null,
            byId: personId,
            choice: choice ?? null,
            step,
            words: words ? unseal(words) : null,
          },
        ],
  );
}
