import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { type SkillLessonOrders } from "../path/topic-lessons";

/** The lessons of each skill whose courses hold more than plans ask for, the ones it needs most first. */
export async function loadSkillLessonOrders(
  skillIds: readonly string[],
  client: TransactionClient = db,
): Promise<SkillLessonOrders> {
  const rows = await client.query.skills.findMany({
    columns: { id: true, lessonOrder: true },
    where: { NOT: { lessonOrder: { eq: [] } }, id: { in: [...skillIds] } },
  });

  return new Map(rows.map((row) => [row.id, row.lessonOrder]));
}
