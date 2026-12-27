import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type SchoolArea } from "../access/areas";
import { type SchoolFacts } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { type AiStop } from "./ai-stop";

/** Where a page offers something AI does. */
const OFFERS_AI = [
  "learning",
  "marks",
  "messages",
  "teaching",
  "work",
] as const satisfies readonly SchoolArea[];

/** From here on no page of a trial or a teacher alone offers AI, until the day it ends. */
export async function stopAi({
  now,
  school: { id: schoolId, plan },
  until,
}: {
  now: Date;
  school: Pick<SchoolFacts, "id" | "plan">;
  until: Date;
}): Promise<void> {
  const aiStop: AiStop = { at: now, trialId: plan.subscriptionId, until };

  await workInSchool(schoolId, async ({ db }) =>
    foundRow(
      await db
        .update(tables.schools)
        .set({ aiStop })
        .where(eq(tables.schools.id, schoolId))
        .returning({ id: tables.schools.id }),
    ),
  );

  revalidateCacheTags(OFFERS_AI.map((area) => getSchoolTag({ area, schoolId })));
}
