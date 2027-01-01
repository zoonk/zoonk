import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { keepOurTrainings } from "../required/keep-our-trainings";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

/** A law with dates of its own for a smaller company. */
export const SHOPS = "us-shop-violence-new-york";

export async function writeOurTrainings(...cardIds: readonly string[]): Promise<void> {
  const cards = cardIds.map((id) => findRequirement(id)).filter((card) => card !== null);
  await keepOurTrainings({ cards });

  const { id } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: ZOONK_TEAMS_SLUG } }),
  );

  const trainings = await systemDb(db, id).query.teamsTrainings.findMany({
    where: { cardId: { in: [...cardIds] } },
    with: { editions: true },
  });

  const courseIds = trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId));

  const { id: iconId } = foundRow(await lessonIconFixture());

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed", iconId })
    .where(matching.lessons({ homeChapter: { homeCourseId: { in: [...courseIds] } } }));

  await keepOurTrainings({ cards });
}

export async function moveOurVersion(cardId: string): Promise<void> {
  const { id } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: ZOONK_TEAMS_SLUG } }),
  );

  await systemDb(db, id)
    .update(tables.teamsTrainings)
    .set({ version: sql`${tables.teamsTrainings.version} + ${1}` })
    .where(eq(tables.teamsTrainings.cardId, cardId));
}
