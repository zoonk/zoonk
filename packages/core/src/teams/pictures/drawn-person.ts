import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type TeamsSituation } from "@zoonk/db";
import { z } from "zod";

/** Who a practice is with, as its page says them: all a face is drawn from, so it's the same one on every screen. */
export const drawnPersonSchema = practicePageSchema.shape.person.omit({
  about: true,
  relation: true,
});

export type DrawnPerson = z.output<typeof drawnPersonSchema>;

const withPersonSchema = z.object({ person: drawnPersonSchema });

/** Null where there's no practice, or one whose page we can't read. */
export function readDrawnPerson(
  situation: Pick<TeamsSituation, "page"> | null | undefined,
): DrawnPerson | null {
  return withPersonSchema.safeParse(situation?.page).data?.person ?? null;
}
