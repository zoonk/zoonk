import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type TeamsSituation } from "@zoonk/db";
import { z } from "zod";

/** Whom a practice is with, as far as drawing them goes. Nothing of what they hide. */
export const practicePersonSchema = z.object({
  age: z.int().nullable(),
  gender: z.enum(["man", "woman"]),
  name: z.string(),
  /** Of one of our own practices, whose people always look the same. */
  readyId: z.string().nullable(),
});

export type PracticePerson = z.output<typeof practicePersonSchema>;

export function readPracticePerson({
  page,
  readyId,
}: Pick<TeamsSituation, "page" | "readyId">): PracticePerson | null {
  const { data } = practicePageSchema.pick({ person: true }).safeParse(page);
  return data ? practicePersonSchema.parse({ ...data.person, readyId }) : null;
}
