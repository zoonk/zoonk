import { db, foundRow, matching, tables } from "@zoonk/db";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { keepOurTrainings } from "../required/keep-our-trainings";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

export async function writeOurTrainings(...cardIds: readonly string[]): Promise<void> {
  const cards = cardIds.map((id) => findRequirement(id)).filter((card) => card !== null);
  await keepOurTrainings({ cards });

  const { id } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: ZOONK_TEAMS_SLUG } }),
  );

  const trainings = await systemDb(db, id).teamsTraining.findMany({
    include: { editions: true },
    where: { cardId: { in: [...cardIds] } },
  });

  const courseIds = trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId));

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(matching.lessons({ homeChapter: { homeCourseId: { in: [...courseIds] } } }));

  await keepOurTrainings({ cards });
}

export async function moveOurVersion(cardId: string): Promise<void> {
  const { id } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: ZOONK_TEAMS_SLUG } }),
  );

  await systemDb(db, id).teamsTraining.updateMany({
    data: { version: { increment: 1 } },
    where: { cardId },
  });
}
