import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type TeamsSituation } from "@zoonk/db";

/** Who a practice is with, as its page says them: all a face is drawn from. */
export const drawnPersonSchema = practicePageSchema.shape.person
  .omit({ about: true, relation: true })
  .nullable();

/** Null where there's no practice, or one whose page we can't read. */
export function readDrawnPerson(situation: Pick<TeamsSituation, "page"> | null | undefined) {
  return practicePageSchema.safeParse(situation?.page).data?.person ?? null;
}
